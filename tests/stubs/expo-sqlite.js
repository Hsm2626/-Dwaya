// expo-sqlite, backed by Node's built-in SQLite (node:sqlite), so tests run the app's real
// schema and SQL queries. Only the methods the app uses are implemented.
const { DatabaseSync } = require('node:sqlite');

const flat = (params) => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);

async function openDatabaseAsync(name) {
  const db = new DatabaseSync(name === 'dwaya.db' ? ':memory:' : name);
  return {
    async execAsync(sql) {
      db.exec(sql);
    },
    async runAsync(sql, ...params) {
      const r = db.prepare(sql).run(...flat(params));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    async getAllAsync(sql, ...params) {
      return db.prepare(sql).all(...flat(params));
    },
    async getFirstAsync(sql, ...params) {
      return db.prepare(sql).get(...flat(params)) ?? null;
    },
    async withTransactionAsync(task) {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

module.exports = { openDatabaseAsync };
