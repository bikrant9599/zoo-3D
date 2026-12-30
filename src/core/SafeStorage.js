// SafeStorage: Crash-proof persistence wrapper.
// - On Playgama builds (VITE_PLATFORM === 'playgama'), reads/writes ONLY through
//   Playgama Bridge Storage (zero localStorage / IndexedDB / cookie access, per req 3.2.1!).
// - On other builds (web, poki, crazygames, itch, gamemonetize), persists via localStorage
//   with an in-memory Map fallback for private browsing / sandboxed iframes.

const _memoryFallback = new Map();
const _pendingSets = new Map();
const _pendingDeletes = new Set();
let _flushTimer = null;
let _bridge = null;
let _cachedStorage = undefined;

function detectLocalStorage() {
  if (import.meta.env.VITE_PLATFORM === 'playgama') return null;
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

function scheduleBridgeFlush() {
  if (!_bridge || _flushTimer !== null) return;
  _flushTimer = setTimeout(() => {
    _flushTimer = null;
    flushBridgeStorage();
  }, 150);
}

export function flushBridgeStorage() {
  const bridge = _bridge;
  if (!bridge || !bridge.storage) return;
  if (_pendingDeletes.size > 0) {
    const keys = Array.from(_pendingDeletes);
    _pendingDeletes.clear();
    try {
      Promise.resolve(bridge.storage.delete(keys)).catch(() => {});
    } catch {}
  }
  if (_pendingSets.size > 0) {
    const keys = Array.from(_pendingSets.keys());
    const values = keys.map((k) => _pendingSets.get(k));
    _pendingSets.clear();
    try {
      Promise.resolve(bridge.storage.set(keys, values)).catch(() => {});
    } catch {}
  }
}

export const SafeStorage = {
  // Called ONCE after bridge.initialize() before WorldState / UI reads any saved key.
  async preloadFromBridge(bridge, keys = []) {
    _bridge = bridge || null;
    if (!_bridge || !_bridge.storage || !keys.length) return false;
    try {
      const data = await _bridge.storage.get(keys);
      if (Array.isArray(data)) {
        for (let i = 0; i < keys.length; i++) {
          if (data[i] !== null && data[i] !== undefined) {
            _memoryFallback.set(keys[i], String(data[i]));
          }
        }
      } else if (data && typeof data === 'object') {
        for (const k of keys) {
          if (data[k] !== null && data[k] !== undefined) {
            _memoryFallback.set(k, String(data[k]));
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  },

  flush: flushBridgeStorage,

  isPersistent() {
    if (import.meta.env.VITE_PLATFORM === 'playgama') return _bridge !== null;
    return detectLocalStorage() !== null;
  },

  getItem(key) {
    if (import.meta.env.VITE_PLATFORM === 'playgama') {
      return _memoryFallback.has(key) ? _memoryFallback.get(key) : null;
    }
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
    if (import.meta.env.VITE_PLATFORM === 'playgama') {
      _pendingDeletes.delete(key);
      _pendingSets.set(key, str);
      scheduleBridgeFlush();
      return true;
    }
    const store = detectLocalStorage();
    if (!store) return false;
    try {
      store.setItem(key, str);
      return true;
    } catch {
      return false;
    }
  },

  removeItem(key) {
    _memoryFallback.delete(key);
    if (import.meta.env.VITE_PLATFORM === 'playgama') {
      _pendingSets.delete(key);
      _pendingDeletes.add(key);
      scheduleBridgeFlush();
      return true;
    }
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
    _pendingSets.clear();
    _pendingDeletes.clear();
  }
};
