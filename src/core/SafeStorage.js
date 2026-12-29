// SafeStorage: Crash-proof persistence wrapper for sandboxed portal iframes
// (Poki, CrazyGames, itch.io), private browsing, and quota-exceeded environments.
// Falls back cleanly to an in-memory Map when localStorage is unavailable or throws.

const _memoryFallback = new Map();
let _cachedStorage = undefined;

function detectLocalStorage() {
  if (_cachedStorage !== undefined) return _cachedStorage;
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) {
      _cachedStorage = null;
      return null;
    }
    const store = globalThis.localStorage;
    const probeKey = '__wildpark_storage_probe__';
    store.setItem(probeKey, '1');
    store.removeItem(probeKey);
    _cachedStorage = store;
    return store;
  } catch {
    _cachedStorage = null;
    return null;
  }
}

export const SafeStorage = {
  isPersistent() {
    return detectLocalStorage() !== null;
  },

  getItem(key) {
    const store = detectLocalStorage();
    if (store) {
      try {
        const val = store.getItem(key);
        if (val !== null) return val;
      } catch {
        // Fall through to memory store
      }
    }
    return _memoryFallback.has(key) ? _memoryFallback.get(key) : null;
  },

  setItem(key, value) {
    const str = String(value);
    _memoryFallback.set(key, str);
    const store = detectLocalStorage();
    if (!store) return false;
    try {
      store.setItem(key, str);
      return true;
    } catch {
      // QuotaExceededError or SecurityError inside strict iframe — keep in memory safely
      return false;
    }
  },

  removeItem(key) {
    _memoryFallback.delete(key);
    const store = detectLocalStorage();
    if (!store) return false;
    try {
      store.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },

  resetProbeForTest() {
    _cachedStorage = undefined;
    _memoryFallback.clear();
  }
};
