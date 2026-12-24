/**
 * desktop-shim.js (Tauri v2 Native Rust Edition)
 * Platform Adapter Chrome Extension MV3 -> Windows Native App (Rust + WebView2).
 * Dimuat sinkron SEBELUM viewport-init.js, background.js, dan popup.js.
 */
(function () {
  if (window.__ENCO_DESKTOP_SHIM_INSTALLED__) return;
  window.__ENCO_DESKTOP_SHIM_INSTALLED__ = true;
  window.__ENCO_DESKTOP__ = true;
  // Aktifkan jalur Pure API 0-tab yang sudah tersedia di shared src/ tanpa menyentuh file ekstensi
  window.__ENCO_ANDROID__ = true;

  try {
    document.documentElement.classList.add("enco-desktop-app", "side-panel-mode");
    if (!window.location.search.includes("panel=true")) {
      const sep = window.location.search ? "&" : "?";
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${sep}panel=true${window.location.hash}`);
    }
  } catch (_) {}

  /* ── 0. Tauri v2 Native Bridge -> window.encoDesktop ─────────────────────── */
  function createTauriBridge() {
    const tauri = window.__TAURI__;
    if (!tauri?.core?.invoke) return window.encoDesktop || null;
    const invoke = tauri.core.invoke;
    const getWin = () => tauri.window?.getCurrentWindow?.() || null;

    return {
      httpRequest: (req) => invoke("enco_http_request", { req }),
      cookiesGetAll: (details) => invoke("enco_cookies_get_all", { details: details || null }),
      cookiesSet: (details) => invoke("enco_cookies_set", { details: details || {} }),
      cookiesRemove: (details) => invoke("enco_cookies_remove", { details: details || {} }),
      saveFile: (payload) => invoke("enco_save_file", { payload: payload || {} }),
      openExternal: (url) => invoke("enco_open_external", { url: String(url || "") }),
      getAppInfo: () => invoke("enco_app_info"),
      windowMinimize: async () => {
        const w = getWin();
        if (w?.minimize) await w.minimize();
        return true;
      },
      windowToggleMaximize: async () => {
        const w = getWin();
        if (!w) return { maximized: false };
        await w.toggleMaximize();
        const maximized = Boolean(await w.isMaximized());
        return { maximized };
      },
      windowClose: () => invoke("enco_window_close"),
      windowForceClose: () => invoke("enco_window_force_close"),
      windowHideToTray: () => invoke("enco_window_hide_to_tray"),
      windowIsMaximized: async () => {
        const w = getWin();
        if (!w?.isMaximized) return { maximized: false };
        return { maximized: Boolean(await w.isMaximized()) };
      },
      windowStartDrag: async () => {
        const w = getWin();
        if (w?.startDragging) await w.startDragging();
      },
      setRunningState: (running) => invoke("enco_set_running_state", { running: Boolean(running) }),
      showNotification: (payload) => invoke("enco_show_notification", { payload: payload || {} }),
      checkDesktopUpdate: () => invoke("enco_check_desktop_update"),
      downloadAndApplyUpdate: ({ exeUrl, expectedSha256 } = {}) =>
        invoke("enco_download_and_apply_update", {
          exeUrl: String(exeUrl || ""),
          expectedSha256: expectedSha256 ? String(expectedSha256) : null
        }),
      onUpdateProgress: (cb) => {
        if (typeof cb !== "function" || !tauri.event?.listen) return () => {};
        let unlisten = null;
        tauri.event.listen("enco://update-progress", (ev) => cb(ev?.payload || {})).then((fn) => {
          unlisten = fn;
        }).catch(() => {});
        return () => {
          if (typeof unlisten === "function") unlisten();
        };
      },
      onWindowMaximizedChange: (cb) => {
        if (typeof cb !== "function") return () => {};
        const w = getWin();
        if (!w?.onResized) return () => {};
        let unlisten = null;
        w.onResized(async () => {
          try {
            const max = await w.isMaximized();
            cb(Boolean(max));
          } catch (_) {}
        }).then((fn) => { unlisten = fn; }).catch(() => {});
        return () => {
          if (typeof unlisten === "function") unlisten();
        };
      }
    };
  }

  if (!window.encoDesktop) {
    window.encoDesktop = createTauriBridge();
  }
  const Bridge = () => window.encoDesktop || null;

  /* ── 1. IndexedDB-backed Storage Area (chrome.storage.local & session) ── */
  const IDB_NAME = "enco_desktop_kv_v1";
  const IDB_STORE = "kv";
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
    return dbPromise;
  }

  async function idbGetAll() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const store = tx.objectStore(IDB_STORE);
        const out = {};
        const req = store.openCursor();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            out[cursor.key] = cursor.value;
            cursor.continue();
          } else {
            resolve(out);
          }
        };
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return {};
    }
  }

  async function idbPutMany(entries) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        const store = tx.objectStore(IDB_STORE);
        for (const [k, v] of entries) store.put(v, k);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn("[ENCO Desktop] idbPutMany warning:", err);
    }
  }

  async function idbDeleteMany(keys) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        const store = tx.objectStore(IDB_STORE);
        for (const k of keys) store.delete(k);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}
  }

  async function idbClearAll() {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}
  }

  const storageChangedListeners = new Set();
  function emitStorageChanged(changes, areaName) {
    if (!changes || !Object.keys(changes).length) return;
    for (const fn of storageChangedListeners) {
      try { fn(changes, areaName); } catch (e) { console.warn("[ENCO Desktop] onChanged listener error:", e); }
    }
  }

  function createStorageArea(areaName, persistent) {
    const cache = new Map();
    const areaListeners = new Set();
    let hydrated = !persistent;
    let hydratePromise = null;

    storageChangedListeners.add((changes, changedArea) => {
      if (changedArea !== areaName) return;
      for (const fn of areaListeners) {
        try { fn(changes); } catch (_) {}
      }
    });

    async function ensureHydrated() {
      if (hydrated) return;
      if (!hydratePromise) {
        hydratePromise = idbGetAll().then((all) => {
          for (const [k, v] of Object.entries(all)) {
            if (!cache.has(k)) cache.set(k, v);
          }
          hydrated = true;
        });
      }
      await hydratePromise;
    }

    const wrapCb = (promise, cb) => {
      if (typeof cb === "function") {
        promise.then((res) => cb(res), () => cb(undefined));
      }
      return promise;
    };

    return {
      get(keys, cb) {
        const p = (async () => {
          await ensureHydrated();
          const result = {};
          if (keys === null || keys === undefined) {
            for (const [k, v] of cache.entries()) result[k] = v;
            return result;
          }
          if (typeof keys === "string") {
            if (cache.has(keys)) result[keys] = cache.get(keys);
            return result;
          }
          if (Array.isArray(keys)) {
            for (const k of keys) {
              if (cache.has(k)) result[k] = cache.get(k);
            }
            return result;
          }
          if (typeof keys === "object") {
            for (const [k, defVal] of Object.entries(keys)) {
              result[k] = cache.has(k) ? cache.get(k) : defVal;
            }
            return result;
          }
          return result;
        })();
        return wrapCb(p, cb);
      },
      set(items, cb) {
        const p = (async () => {
          await ensureHydrated();
          const changes = {};
          const entries = [];
          for (const [k, v] of Object.entries(items || {})) {
            const oldValue = cache.get(k);
            cache.set(k, v);
            entries.push([k, v]);
            changes[k] = { oldValue, newValue: v };
          }
          if (persistent && entries.length) await idbPutMany(entries);
          emitStorageChanged(changes, areaName);
        })();
        return wrapCb(p, cb);
      },
      remove(keys, cb) {
        const p = (async () => {
          await ensureHydrated();
          const list = Array.isArray(keys) ? keys : [keys];
          const changes = {};
          for (const k of list) {
            if (cache.has(k)) {
              changes[k] = { oldValue: cache.get(k), newValue: undefined };
              cache.delete(k);
            }
          }
          if (persistent && list.length) await idbDeleteMany(list);
          emitStorageChanged(changes, areaName);
        })();
        return wrapCb(p, cb);
      },
      clear(cb) {
        const p = (async () => {
          await ensureHydrated();
          const changes = {};
          for (const [k, v] of cache.entries()) {
            changes[k] = { oldValue: v, newValue: undefined };
          }
          cache.clear();
          if (persistent) await idbClearAll();
          emitStorageChanged(changes, areaName);
        })();
        return wrapCb(p, cb);
      },
      setAccessLevel: async () => {},
      onChanged: {
        addListener(fn) { if (typeof fn === "function") areaListeners.add(fn); },
        removeListener(fn) { areaListeners.delete(fn); },
        hasListener(fn) { return areaListeners.has(fn); }
      }
    };
  }

  /* ── 2. In-Process Message Bus (chrome.runtime) ────────────────────────── */
  const messageListeners = new Set();
  const manifestObj = {
    manifest_version: 3,
    name: "ENCO",
    version: "2.0.0",
    description: "ENCO - Entry CKG Otomatis (Native Rust Desktop)"
  };
  Bridge()?.getAppInfo?.().then((info) => {
    if (info?.version) manifestObj.version = String(info.version);
  }).catch(() => {});

  const RUNNING_STORAGE_KEYS = [
    "pendaftaranRunning",
    "pelayananRunning",
    "otomasiRunning",
    "daftarLayaniRunning",
    "tatalaksanaRunning",
    "asikLiveRunning",
    "scanHasilRunning"
  ];
  const runningStateMap = Object.create(null);
  let lastReportedRunning = false;

  storageChangedListeners.add((changes) => {
    let touched = false;
    for (const k of RUNNING_STORAGE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(changes, k)) {
        runningStateMap[k] = Boolean(changes[k]?.newValue);
        touched = true;
      }
    }
    if (touched) {
      const anyRunning = RUNNING_STORAGE_KEYS.some((k) => Boolean(runningStateMap[k]));
      if (anyRunning !== lastReportedRunning) {
        lastReportedRunning = anyRunning;
        Bridge()?.setRunningState?.(anyRunning)?.catch?.(() => {});
      }
    }
  });

  function makeEvent(set) {
    return {
      addListener(fn) { if (typeof fn === "function") set.add(fn); },
      removeListener(fn) { set.delete(fn); },
      hasListener(fn) { return set.has(fn); }
    };
  }

  function dispatchRuntimeMessage(message, cb) {
    const p = new Promise((resolve) => {
      let settled = false;
      let pendingAsync = 0;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      const sender = { id: "enco-desktop-app", url: window.location.href };
      const listeners = [...messageListeners];
      if (!listeners.length) {
        done(undefined);
        return;
      }

      for (const fn of listeners) {
        if (settled) break;
        let responded = false;
        const sendResponse = (resp) => {
          if (responded) return;
          responded = true;
          done(resp);
        };
        try {
          const ret = fn(message, sender, sendResponse);
          if (ret === true) {
            pendingAsync++;
          } else if (ret && typeof ret.then === "function") {
            pendingAsync++;
            ret.then(
              (val) => { if (val !== undefined) sendResponse(val); },
              (err) => console.warn("[ENCO Desktop] async message handler error:", err)
            ).finally(() => {
              pendingAsync--;
              if (pendingAsync <= 0 && !settled) done(undefined);
            });
          }
        } catch (err) {
          console.warn("[ENCO Desktop] message listener error:", err);
        }
      }

      if (pendingAsync === 0 && !settled) {
        done(undefined);
      } else if (!settled) {
        setTimeout(() => { if (!settled) done(undefined); }, 60000);
      }
    });

    if (typeof cb === "function") {
      p.then((res) => cb(res), () => cb(undefined));
    }
    return p;
  }

  /* ── 3. Native Rust Cookie Jar Bridge (chrome.cookies) ─────────────────── */
  const cookiesApi = {
    async get(details = {}) {
      const list = await cookiesApi.getAll(details);
      return list[0] || null;
    },
    async getAll(details = {}) {
      const b = Bridge();
      if (!b?.cookiesGetAll) return [];
      try {
        return (await b.cookiesGetAll(details)) || [];
      } catch (err) {
        console.warn("[ENCO Desktop] cookiesGetAll error:", err);
        return [];
      }
    },
    async set(details = {}) {
      const b = Bridge();
      if (!b?.cookiesSet) return null;
      try {
        return await b.cookiesSet(details);
      } catch (err) {
        console.warn("[ENCO Desktop] cookiesSet error:", err);
        return null;
      }
    },
    async remove(details = {}) {
      const b = Bridge();
      if (!b?.cookiesRemove) return null;
      try {
        return await b.cookiesRemove(details);
      } catch (err) {
        console.warn("[ENCO Desktop] cookiesRemove error:", err);
        return null;
      }
    }
  };

  /* ── 4. Alarms (chrome.alarms) ─────────────────────────────────────────── */
  const alarmListeners = new Set();
  const alarmTimers = new Map();
  const alarmsApi = {
    onAlarm: makeEvent(alarmListeners),
    async create(name, info = {}) {
      alarmsApi.clear(name);
      const periodMs = info?.periodInMinutes ? Math.max(15000, info.periodInMinutes * 60000) : 0;
      const delayMs = info?.delayInMinutes ? Math.max(1000, info.delayInMinutes * 60000) : periodMs;
      const fire = () => {
        for (const fn of alarmListeners) {
          try { fn({ name, scheduledTime: Date.now() }); } catch (_) {}
        }
      };
      if (periodMs > 0) {
        const id = setInterval(fire, periodMs);
        alarmTimers.set(name, { type: "interval", id });
      } else if (delayMs > 0) {
        const id = setTimeout(() => { alarmTimers.delete(name); fire(); }, delayMs);
        alarmTimers.set(name, { type: "timeout", id });
      }
    },
    async clear(name) {
      const entry = alarmTimers.get(name);
      if (!entry) return false;
      if (entry.type === "interval") clearInterval(entry.id);
      else clearTimeout(entry.id);
      alarmTimers.delete(name);
      return true;
    },
    async get(name) {
      return alarmTimers.has(name) ? { name } : undefined;
    },
    async getAll() {
      return [...alarmTimers.keys()].map((name) => ({ name }));
    }
  };

  /* ── 5. Assemble window.chrome ─────────────────────────────────────────── */
  const noopEvent = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });
  const localStore = createStorageArea("local", true);
  const sessionStore = createStorageArea("session", false);

  const existingChrome = (typeof window.chrome === "object" && window.chrome) ? window.chrome : {};
  window.chrome = {
    ...existingChrome,
    storage: {
      local: localStore,
      session: sessionStore,
      sync: localStore,
      onChanged: makeEvent(storageChangedListeners)
    },
    runtime: {
      id: "enco-desktop-app",
      lastError: null,
      getManifest: () => manifestObj,
      getURL: (p) => `./${String(p || "").replace(/^\/+/, "")}`,
      sendMessage: dispatchRuntimeMessage,
      onMessage: makeEvent(messageListeners),
      onInstalled: noopEvent(),
      onStartup: noopEvent(),
      getContexts: async () => []
    },
    cookies: cookiesApi,
    alarms: alarmsApi,
    tabs: {
      query: async () => [],
      get: async () => null,
      create: async ({ url } = {}) => {
        if (url && /^https?:\/\//i.test(url) && !url.includes("sehatindonesiaku.kemkes.go.id")) {
          Bridge()?.openExternal?.(url);
        }
        return { id: -1, url: url || "" };
      },
      update: async () => null,
      remove: async () => {},
      sendMessage: async () => undefined,
      onRemoved: noopEvent(),
      onUpdated: noopEvent(),
      onActivated: noopEvent()
    },
    windows: {
      update: async () => null,
      getCurrent: async () => ({ id: 1 })
    },
    scripting: {
      executeScript: async () => []
    },
    debugger: {
      attach: async () => { throw new Error("Mode DOM tidak diperlukan di ENCO Desktop — gunakan jalur Pure API."); },
      detach: async () => {},
      sendCommand: async () => ({}),
      onEvent: noopEvent(),
      onDetach: noopEvent()
    },
    proxy: {
      settings: {
        set: async () => {},
        clear: async () => {},
        get: async () => ({ value: { mode: "direct" } })
      }
    },
    sidePanel: {
      setPanelBehavior: async () => {},
      open: async () => {}
    },
    offscreen: {
      createDocument: async () => {},
      closeDocument: async () => {}
    },
    declarativeNetRequest: {
      updateDynamicRules: async () => {}
    },
    action: {
      setBadgeText: async () => {},
      setBadgeBackgroundColor: async () => {}
    }
  };

  /* ── 6. Native Rust HTTP Fetch Bridge (Zero CORS, Full Chrome Headers) ─── */
  function base64ToUint8Array(b64) {
    if (!b64) return new Uint8Array(0);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    let bin = "";
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  const baseFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const urlStr = typeof input === "string" ? input : (input && input.url) || "";
      const b = Bridge();
      if (/^https?:\/\//i.test(urlStr) && b?.httpRequest) {
        const signal = (init && init.signal) || (typeof input !== "string" && input?.signal) || null;
        if (signal && signal.aborted) {
          return Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
        }

        const method = String((init && init.method) || (typeof input !== "string" && input?.method) || "GET").toUpperCase();
        const plainHeaders = {};
        const srcHeaders = (init && init.headers) || (typeof input !== "string" && input?.headers) || null;
        if (srcHeaders instanceof Headers) {
          srcHeaders.forEach((v, k) => { plainHeaders[k] = v; });
        } else if (Array.isArray(srcHeaders)) {
          for (const [k, v] of srcHeaders) plainHeaders[k] = String(v);
        } else if (srcHeaders && typeof srcHeaders === "object") {
          for (const [k, v] of Object.entries(srcHeaders)) {
            if (v !== undefined && v !== null) plainHeaders[k] = String(v);
          }
        }

        const req = {
          url: urlStr,
          method,
          headers: plainHeaders,
          includeCredentials: (init && init.credentials) !== "omit",
          redirect: (init && init.redirect) || "follow",
          timeoutMs: 30000
        };

        const rawBody = init && init.body;
        if (rawBody !== undefined && rawBody !== null && method !== "GET" && method !== "HEAD") {
          if (typeof rawBody === "string") {
            req.body = rawBody;
          } else if (rawBody instanceof URLSearchParams) {
            req.body = rawBody.toString();
          } else if (rawBody instanceof ArrayBuffer) {
            req.bodyBase64 = arrayBufferToBase64(rawBody);
          } else if (ArrayBuffer.isView(rawBody)) {
            req.bodyBase64 = arrayBufferToBase64(rawBody.buffer.slice(rawBody.byteOffset, rawBody.byteOffset + rawBody.byteLength));
          } else {
            req.body = JSON.stringify(rawBody);
          }
        }

        const run = b.httpRequest(req).then((nativeRes) => {
          const status = Number(nativeRes?.status) || 200;
          const headers = nativeRes?.headers || {};
          const noBodyStatus = status === 204 || status === 205 || status === 304;
          const bytes = noBodyStatus ? null : base64ToUint8Array(nativeRes?.bodyBase64 || "");
          const resp = new Response(bytes, {
            status,
            statusText: nativeRes?.statusText || "",
            headers
          });
          try { Object.defineProperty(resp, "url", { value: nativeRes?.url || urlStr }); } catch (_) {}
          return resp;
        });

        if (signal && typeof signal.addEventListener === "function") {
          return new Promise((resolve, reject) => {
            const onAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
            signal.addEventListener("abort", onAbort, { once: true });
            run.then(
              (r) => { signal.removeEventListener("abort", onAbort); resolve(r); },
              (e) => { signal.removeEventListener("abort", onAbort); reject(e); }
            );
          });
        }
        return run;
      }
    } catch (_) {}
    return baseFetch(input, init);
  };

  /* ── 7. Native Windows File Save Dialog Interceptor (<a download>) ─────── */
  async function saveFileOnDesktop(href, fileName) {
    const b = Bridge();
    if (!b?.saveFile) return false;
    try {
      const res = await baseFetch(href);
      const buf = await res.arrayBuffer();
      const base64Data = arrayBufferToBase64(buf);
      await b.saveFile({ fileName: fileName || "ENCO_Export.xlsx", base64Data });
      return true;
    } catch (err) {
      console.error("[ENCO Desktop] saveFileOnDesktop error:", err);
      return false;
    }
  }

  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const isDownload = this.hasAttribute("download") && this.getAttribute("href");
    if (isDownload && Bridge()?.saveFile) {
      const href = this.href;
      const fname = this.getAttribute("download") || "ENCO_File.xlsx";
      saveFileOnDesktop(href, fname).then((handled) => {
        if (!handled) origAnchorClick.call(this);
      });
      return;
    }
    return origAnchorClick.call(this);
  };
})();
