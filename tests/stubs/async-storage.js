// AsyncStorage, in memory. __esModule makes `import AsyncStorage from ...` get the default export.
const store = new Map();
const AsyncStorage = { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, String(v)); }, removeItem: async (k) => { store.delete(k); } };
module.exports = { __esModule: true, default: AsyncStorage };
