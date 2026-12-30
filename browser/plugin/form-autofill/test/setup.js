// Node 22+ 自带实验性 localStorage 全局对象（未传 --localstorage-file 时为 undefined），
// 会遮蔽 happy-dom 的 window.localStorage，导致测试里 localStorage.clear() 报错。
// 统一给测试环境补一个 happy-dom Storage 实现。
if (typeof window !== 'undefined' && !window.localStorage) {
  const storage = typeof window.Storage === 'function' ? new window.Storage() : {
    _map: new Map(),
    getItem(k) { return this._map.has(String(k)) ? this._map.get(String(k)) : null; },
    setItem(k, v) { this._map.set(String(k), String(v)); },
    removeItem(k) { this._map.delete(String(k)); },
    clear() { this._map.clear(); },
    key(i) { return Array.from(this._map.keys())[i] ?? null; },
    get length() { return this._map.size; },
  };
  Object.defineProperty(window, 'localStorage', {
    value: storage,
    configurable: true,
  });
}
if (typeof window !== 'undefined' && window.localStorage) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: window.localStorage,
    configurable: true,
    writable: true,
  });
}
