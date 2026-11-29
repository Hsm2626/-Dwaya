import * as SQLite from 'expo-sqlite';

import { ALLERGIES } from '../data/allergies';
import { MIGRATIONS, SCHEMA_VERSION } from './schema';

export type SqlValue = string | number | null;

/** The small part of SQLite the app uses. Wrapping it keeps the rest of the code independent of the driver. */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number; lastId: number }>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Runs fn in one transaction: everything is saved, or nothing is. */
  tx(fn: () => Promise<void>): Promise<void>;
}

export const DB_NAME = 'dwaya.db';

function wrap(raw: SQLite.SQLiteDatabase): Db {
  return {
    exec: (sql) => raw.execAsync(sql),
    run: async (sql, params = []) => {
      const r = await raw.runAsync(sql, params);
      return { changes: r.changes, lastId: r.lastInsertRowId };
    },
    all: <T>(sql: string, params: SqlValue[] = []) => raw.getAllAsync<T>(sql, params),
    first: <T>(sql: string, params: SqlValue[] = []) => raw.getFirstAsync<T>(sql, params),
    tx: (fn) => raw.withTransactionAsync(fn),
  };
}

/** Brings the database to SCHEMA_VERSION, one migration per transaction. */
export async function migrate(db: Db): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version > SCHEMA_VERSION) throw new Error(`Database version ${version} is newer than this app (${SCHEMA_VERSION}).`);
  while (version < SCHEMA_VERSION) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    await db.tx(async () => {
      await db.exec(sql);
      await db.exec(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  // Reference data, safe to run on every start.
  for (const a of ALLERGIES) await db.run('INSERT OR IGNORE INTO allergy (allergy_code) VALUES (?)', [a.id]);
}

/** Opens (and creates or upgrades) a database. Tests open ':memory:' databases with this. */
export async function openDatabase(name: string = DB_NAME): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync(name);
  await raw.execAsync('PRAGMA foreign_keys = ON;');
  try {
    // Write-ahead logging: readers do not wait for writers. Not available everywhere (web), so optional.
    await raw.execAsync('PRAGMA journal_mode = WAL;');
  } catch {}
  const db = wrap(raw);
  await migrate(db);
  return db;
}

let opening: Promise<Db> | null = null;

/** The app's single database connection, opened on first use. */
export function getDb(): Promise<Db> {
  if (!opening) {
    opening = openDatabase().catch((e) => {
      opening = null;
      throw e;
    });
  }
  return opening;
}

/**
 * Writes go through one queue, in order. Two quick taps (save, then log a dose) can never
 * interleave inside each other's transaction.
 */
let queue: Promise<unknown> = Promise.resolve();
export function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}
