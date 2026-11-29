// expo-file-system: an in-memory stand-in (only what the crash guard and file helpers use).
const files = new Map();
class File {
  constructor(...parts) { this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/'); }
  get exists() { return files.has(this.uri); }
  create() { files.set(this.uri, ''); }
  writeSync(t) { files.set(this.uri, String(t)); }
  textSync() { return files.get(this.uri) ?? ''; }
  delete() { files.delete(this.uri); }
}
class Directory extends File {}
module.exports = { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } } };
