/**
 * android-shim.js
 * Platform Adapter Chrome Extension MV3 -> Android Native (Capacitor 6)
 * Dimuat sinkron SEBELUM viewport-init.js, background.js, dan popup.js.
 */
(function () {
  if (window.__ENCO_ANDROID_SHIM_INSTALLED__) return;
  window.__ENCO_ANDROID_SHIM_INSTALLED__ = true;
  window.__ENCO_ANDROID__ = true;

  // Tandai halaman agar layout langsung masuk full-screen mobile mode & theme Dark Extension default tanpa flicker
  try {
    const savedTheme = (localStorage.getItem("enco_apk_theme") || "dark").toLowerCase() === "light" ? "light" : "dark";
    document.documentElement.classList.add("enco-android-app", "side-panel-mode");
    document.documentElement.setAttribute("data-m3-theme", savedTheme === "dark" ? "Dark" : "Light");
    document.documentElement.dataset.theme = savedTheme;
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.name = "theme-color";
      document.head?.appendChild(metaTheme);
    }
    metaTheme.content = savedTheme === "dark" ? "#090D16" : "#F5FBF8";
    if (!window.location.search.includes("panel=true")) {
      const sep = window.location.search ? "&" : "?";
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${sep}panel=true${window.location.hash}`);
    }
  } catch (_) {}

  const Cap = () => window.Capacitor || null;
  const CapPlugin = (name) => Cap()?.Plugins?.[name] || null;

  /* ── 1. IndexedDB-backed Storage Area (chrome.storage.local & session) ── */
  const IDB_NAME = "enco_android_kv_v1";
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
        for (const [k, v] of entries) {
          store.put(v, k);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn("[ENCO Android] idbPutMany warning:", err);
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
      try { fn(changes, areaName); } catch (e) { console.warn("[ENCO Android] onChanged listener error:", e); }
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
    version: "1.1.0",
    description: "ENCO - Entry CKG Otomatis (Android)"
  };

  function makeEvent(set) {
    return {
      addListener(fn) { if (typeof fn === "function") set.add(fn); },
      removeListener(fn) { set.delete(fn); },
      hasListener(fn) { return set.has(fn); }
    };
  }

  let activeWakeLock = null;
  async function syncWakeLock(active) {
    try {
      if (active && !activeWakeLock && navigator.wakeLock?.request) {
        activeWakeLock = await navigator.wakeLock.request("screen");
        activeWakeLock.addEventListener?.("release", () => { activeWakeLock = null; });
      } else if (!active && activeWakeLock) {
        await activeWakeLock.release();
        activeWakeLock = null;
      }
    } catch (_) {}
  }

  function dispatchRuntimeMessage(message, cb) {
    // Otomatis aktifkan WakeLock saat antrean otomasi berjalan
    const msgType = message?.type || "";
    if (/^START_/.test(msgType)) syncWakeLock(true);
    else if (/(STOP_|_DONE$)/.test(msgType)) syncWakeLock(false);

    const p = new Promise((resolve) => {
      let settled = false;
      let pendingAsync = 0;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      const sender = { id: "enco-android-app", url: window.location.href };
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
              (err) => console.warn("[ENCO Android] async message handler error:", err)
            ).finally(() => {
              pendingAsync--;
              if (pendingAsync <= 0 && !settled) done(undefined);
            });
          }
        } catch (err) {
          console.warn("[ENCO Android] message listener error:", err);
        }
      }

      if (pendingAsync === 0 && !settled) {
        done(undefined);
      } else if (!settled) {
        // Safety fallback bila listener return true tapi tidak memanggil sendResponse
        setTimeout(() => { if (!settled) done(undefined); }, 60000);
      }
    });

    if (typeof cb === "function") {
      p.then((res) => cb(res), () => cb(undefined));
    }
    return p;
  }

  /* ── 3. Native Android Cookie Bridge (chrome.cookies -> EncoNative / CookieManager) ─ */
  const ASIK_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";
  const FORM_ORIGIN = "https://form.kemkes.go.id";
  const COOKIE_JAR_LS_KEY = "enco_android_cookie_jar_v1";
  const fallbackCookieMap = new Map();
  const COOKIE_ATTR_NAMES = new Set(["path", "domain", "expires", "max-age", "samesite", "secure", "httponly", "priority", "partitioned"]);

  function loadPersistedCookieJar() {
    try {
      const raw = localStorage.getItem(COOKIE_JAR_LS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const now = Date.now();
      for (const [k, entry] of Object.entries(parsed || {})) {
        if (!k || !entry || !entry.value) continue;
        if (entry.expiresAt && Number(entry.expiresAt) > 0 && Number(entry.expiresAt) <= now) continue;
        fallbackCookieMap.set(k, String(entry.value));
      }
    } catch (_) {}
  }

  function persistCookieJarEntry(name, value, maxAgeSec = 0, expiresStr = "") {
    try {
      const raw = localStorage.getItem(COOKIE_JAR_LS_KEY);
      const jar = raw ? JSON.parse(raw) : {};
      if (value === null) {
        delete jar[name];
      } else {
        let expiresAt = 0;
        if (maxAgeSec > 0) expiresAt = Date.now() + maxAgeSec * 1000;
        else if (expiresStr) {
          const ts = Date.parse(expiresStr);
          if (Number.isFinite(ts) && ts > 0) expiresAt = ts;
        }
        jar[name] = { value: String(value), expiresAt };
      }
      localStorage.setItem(COOKIE_JAR_LS_KEY, JSON.stringify(jar));
    } catch (_) {}
  }

  loadPersistedCookieJar();

  function captureSetCookiesFromHeaders(resHeaders, url) {
    if (!resHeaders || typeof resHeaders !== "object") return;
    const rawSetCookie = resHeaders["Set-Cookie"] || resHeaders["set-cookie"] || "";
    if (!rawSetCookie) return;
    const isAsik = String(url || "").startsWith(ASIK_ORIGIN);
    if (!isAsik) return;
    // CapacitorCookieManager.put() di Java sudah menyimpan Set-Cookie mentah lengkap
    // (HttpOnly, Secure, SameSite, Expires) secara sinkron ke android.webkit.CookieManager.
    // Jangan menimpanya lewat CapacitorCookies.setCookie({ expires: "" }) agar tidak menghapus Expires/HttpOnly.
    const list = Array.isArray(rawSetCookie)
      ? rawSetCookie
      : String(rawSetCookie).split(/,(?=\s*[^;=,\s]+=[^;]*)/);
    for (const entry of list) {
      const segments = String(entry || "").split(";");
      const firstPart = String(segments[0] || "").trim();
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (!name || COOKIE_ATTR_NAMES.has(name.toLowerCase())) continue;

      let maxAgeSec = 0;
      let expiresStr = "";
      for (let i = 1; i < segments.length; i++) {
        const attr = String(segments[i] || "").trim();
        const aEq = attr.indexOf("=");
        if (aEq > 0) {
          const aKey = attr.slice(0, aEq).trim().toLowerCase();
          const aVal = attr.slice(aEq + 1).trim();
          if (aKey === "max-age") maxAgeSec = Number(aVal) || 0;
          else if (aKey === "expires") expiresStr = aVal;
        }
      }

      const expTs = expiresStr ? Date.parse(expiresStr) : NaN;
      const isExpired = /max-age\s*=\s*0/i.test(entry) || (Number.isFinite(expTs) && expTs <= Date.now()) || value === "";
      if (isExpired) {
        fallbackCookieMap.delete(name);
        persistCookieJarEntry(name, null);
      } else {
        fallbackCookieMap.set(name, value);
        persistCookieJarEntry(name, value, maxAgeSec, expiresStr);
      }
    }
  }

  function parseCookiesResult(raw, url) {
    const out = [];
    let host = "sehatindonesiaku.kemkes.go.id";
    try { host = new URL(url).hostname; } catch (_) {}

    const mapObj = raw && typeof raw === "object" && raw.cookies && typeof raw.cookies === "object"
      ? raw.cookies
      : (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null);

    if (mapObj) {
      for (const [name, value] of Object.entries(mapObj)) {
        if (!name || name === "cookies" || name === "raw") continue;
        out.push({ name, value: String(value ?? ""), domain: host, path: "/", secure: true });
      }
    }
    return out;
  }

  window.__encoClearAsikCookies = async function () {
    fallbackCookieMap.clear();
    try { localStorage.removeItem(COOKIE_JAR_LS_KEY); } catch (_) {}
    try { localStorage.removeItem("user_eksternal"); } catch (_) {}
    const encoNative = CapPlugin("EncoNative");
    if (encoNative?.clearCookies) {
      await encoNative.clearCookies({ url: `${ASIK_ORIGIN}/` }).catch(() => {});
    }
    const capCookies = CapPlugin("CapacitorCookies");
    if (capCookies?.clearCookies) {
      await capCookies.clearCookies({ url: `${ASIK_ORIGIN}/` }).catch(() => {});
    }
  };

  const cookiesApi = {
    async get(details = {}) {
      const list = await cookiesApi.getAll(details);
      return list[0] || null;
    },
    async getAll(details = {}) {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const encoNative = CapPlugin("EncoNative");
      const capCookies = CapPlugin("CapacitorCookies");
      let list = [];
      if (encoNative?.getCookies) {
        try {
          const res = await encoNative.getCookies({ url });
          list = parseCookiesResult(res, url);
        } catch (err) {
          console.warn("[ENCO Android] EncoNative.getCookies error:", err);
        }
      } else if (capCookies?.getCookies) {
        try {
          const res = await capCookies.getCookies({ url });
          list = parseCookiesResult(res, url);
        } catch (err) {
          console.warn("[ENCO Android] CapacitorCookies.getCookies error:", err);
        }
      }
      // Gabungkan cookie dari native CookieManager + cache Set-Cookie terbaru
      const byName = new Map();
      for (const c of list) {
        if (c?.name) byName.set(c.name, c);
      }
      // Utamakan cookie aktual dari native android.webkit.CookieManager (selalu sinkron dengan
      // CapacitorHttp & WebView); gunakan fallbackCookieMap hanya bila belum ada di native.
      if (String(url).startsWith(ASIK_ORIGIN)) {
        for (const [k, v] of fallbackCookieMap.entries()) {
          if (v && !byName.has(k)) {
            byName.set(k, { name: k, value: v, domain: "sehatindonesiaku.kemkes.go.id", path: "/", secure: true });
          }
        }
      }
      list = [...byName.values()];
      if (details?.name) {
        return list.filter((c) => c.name === details.name);
      }
      return list;
    },
    async set(details = {}) {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const key = String(details?.name || "");
      const value = String(details?.value ?? "");
      if (!key) return null;
      if (String(url).startsWith(ASIK_ORIGIN)) {
        fallbackCookieMap.set(key, value);
        persistCookieJarEntry(key, value);
      }
      const encoNative = CapPlugin("EncoNative");
      if (encoNative?.setCookie) {
        await encoNative.setCookie({ url, key, value, path: details?.path || "/" }).catch(() => {});
      } else {
        const capCookies = CapPlugin("CapacitorCookies");
        if (capCookies?.setCookie) {
          await capCookies.setCookie({ url, key, value, path: details?.path || "/" }).catch(() => {});
        }
      }
      return { name: key, value, path: details?.path || "/" };
    },
    async remove(details = {}) {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const key = String(details?.name || "");
      if (!key) return null;
      fallbackCookieMap.delete(key);
      persistCookieJarEntry(key, null);
      const encoNative = CapPlugin("EncoNative");
      if (encoNative?.setCookie) {
        await encoNative.setCookie({
          url,
          cookieString: `${key}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=${details?.path || "/"}`
        }).catch(() => {});
      } else {
        const capCookies = CapPlugin("CapacitorCookies");
        if (capCookies?.deleteCookie) {
          await capCookies.deleteCookie({ url, key }).catch(() => {});
        }
      }
      return { url, name: key };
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

  window.chrome = {
    storage: {
      local: localStore,
      session: sessionStore,
      sync: localStore,
      onChanged: makeEvent(storageChangedListeners)
    },
    runtime: {
      id: "enco-android-app",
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
        // Jangan pernah lempar pengguna keluar ke Chrome untuk situs ASIK di Android APK
        if (url && /^https?:\/\//i.test(url) && !url.includes("sehatindonesiaku.kemkes.go.id")) {
          window.open(url, "_blank");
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
      attach: async () => { throw new Error("Mode DOM tidak tersedia di Android — gunakan One-Stop CKG (Pure API)."); },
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

  /* ── 6. Chrome-Matched Fetch + Same-Origin WebView 403 Fallback ─────────── */
  const CHROME_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const baseFetch = window.fetch.bind(window);
  let asikWebViewFallbackUntil = 0;

  function sanitizeResponseHeaders(rawHeaders) {
    const out = {};
    if (!rawHeaders || typeof rawHeaders !== "object") return out;
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (!k || k === "null" || v === undefined || v === null) continue;
      out[k] = String(v);
    }
    return out;
  }

  function resolveAsikReferer(urlStr) {
    if (/\/api\/user-management\/(login|captcha)/i.test(urlStr)) {
      return `${ASIK_ORIGIN}/auth/login`;
    }
    if (/\/(register-ckg|register-pre|check-nik|teritorial-service|list-job)/i.test(urlStr)) {
      return `${ASIK_ORIGIN}/ckg-pendaftaran-individu`;
    }
    if (/sekolah|kelas/i.test(urlStr)) {
      return `${ASIK_ORIGIN}/ckg-pelayanan-sekolah`;
    }
    return `${ASIK_ORIGIN}/ckg-pelayanan`;
  }

  function syncUserEksternalFromResponse(urlStr, method, status, bodyText) {
    try {
      if (urlStr.includes("/api/user-management/logout")) {
        localStorage.removeItem("user_eksternal");
        return;
      }
      if (urlStr.includes("/api/user-management/me") && status === 200 && bodyText) {
        const parsed = typeof bodyText === "string" ? JSON.parse(bodyText) : bodyText;
        const userObj = parsed?.data;
        if (userObj && typeof userObj === "object" && (userObj.id || userObj.organitazion_ihs || userObj.faskes_code)) {
          localStorage.setItem("user_eksternal", JSON.stringify(userObj));
        }
      }
    } catch (_) {}
  }

  async function executeAsikWebFetch(urlStr, method, plainHeaders, rawBody, timeoutMs = 25000) {
    const encoNative = CapPlugin("EncoNative");
    if (!encoNative?.asikWebFetch) return null;
    const bodyStr =
      rawBody !== undefined && rawBody !== null && method !== "GET" && method !== "HEAD"
        ? (typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody))
        : undefined;
    const wvRes = await encoNative.asikWebFetch({
      url: urlStr,
      method,
      headers: plainHeaders,
      ...(bodyStr !== undefined ? { body: bodyStr } : {}),
      timeoutMs
    });
    if (!wvRes || (!wvRes.status && wvRes.error)) {
      throw new Error(wvRes?.error || "Gagal memanggil ASIK melalui WebView same-origin");
    }
    const cleanHdrs = sanitizeResponseHeaders(wvRes.headers);
    const bodyOut = Number(wvRes.status) === 204 ? null : (wvRes.body ?? "");
    syncUserEksternalFromResponse(urlStr, method, Number(wvRes.status), bodyOut);
    const resp = new Response(bodyOut, {
      status: Number(wvRes.status) || 200,
      headers: cleanHdrs
    });
    try { Object.defineProperty(resp, "url", { value: wvRes.url || urlStr }); } catch (_) {}
    return resp;
  }

  window.__encoAsikWebFetch = function (urlStr, options = {}) {
    const absUrl = String(urlStr || "").startsWith("http") ? String(urlStr) : `${ASIK_ORIGIN}${urlStr}`;
    const method = String(options.method || "GET").toUpperCase();
    return executeAsikWebFetch(absUrl, method, options.headers || {}, options.body, options.timeoutMs || 25000);
  };

  window.__encoReleaseAsikWebView = function () {
    const encoNative = CapPlugin("EncoNative");
    return encoNative?.releaseAsikWebView ? encoNative.releaseAsikWebView().catch(() => {}) : Promise.resolve();
  };

  window.fetch = function (input, init) {
    try {
      const urlStr = typeof input === "string" ? input : (input && input.url) || "";
      const capHttp = CapPlugin("CapacitorHttp");
      const encoNative = CapPlugin("EncoNative");
      const isAsik = urlStr.startsWith(`${ASIK_ORIGIN}/`) || urlStr === ASIK_ORIGIN;
      const isForm = urlStr.startsWith(`${FORM_ORIGIN}/`) || urlStr === FORM_ORIGIN;
      if (!isAsik && !isForm && urlStr.startsWith("https://") && typeof window.CapacitorWebFetch === "function") {
        // Jalankan endpoint non-ASIK (ckgbankot.web.id, relayrouter, ping) via Chromium HTTP/2 agar tidak menyumbat pool CapacitorHttp
        const hasSignal = Boolean(init && init.signal);
        const ctrl = !hasSignal && typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 25000) : null;
        const nextInit = ctrl ? { ...(init || {}), signal: ctrl.signal } : init;
        return window.CapacitorWebFetch(input, nextInit)
          .catch((webErr) => {
            if (ctrl?.signal?.aborted || init?.signal?.aborted || webErr?.name === "AbortError") {
              throw webErr;
            }
            return baseFetch(input, init);
          })
          .finally(() => {
            if (timer) clearTimeout(timer);
          });
      }
      if ((isAsik || isForm) && (capHttp?.request || encoNative?.asikWebFetch) && Cap()?.isNativePlatform?.()) {
        const method = String((init && init.method) || (typeof input !== "string" && input?.method) || "GET").toUpperCase();
        const isMutating = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
        const plainHeaders = {};
        const srcHeaders = (init && init.headers) || (typeof input !== "string" && input?.headers) || null;
        if (srcHeaders instanceof Headers) {
          srcHeaders.forEach((v, k) => { plainHeaders[k] = v; });
        } else if (Array.isArray(srcHeaders)) {
          for (const [k, v] of srcHeaders) plainHeaders[k] = v;
        } else if (srcHeaders && typeof srcHeaders === "object") {
          for (const [k, v] of Object.entries(srcHeaders)) {
            if (v !== undefined && v !== null) plainHeaders[k] = String(v);
          }
        }

        // Samakan fingerprint header dengan Chrome Desktop (hindari Origin pada GET & sertakan sec-ch-ua*)
        if (!plainHeaders["User-Agent"] && !plainHeaders["user-agent"]) plainHeaders["User-Agent"] = CHROME_UA;
        if (!plainHeaders["Accept-Language"] && !plainHeaders["accept-language"]) {
          plainHeaders["Accept-Language"] = "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7";
        }
        if (!plainHeaders["sec-ch-ua"] && !plainHeaders["Sec-Ch-Ua"]) {
          plainHeaders["sec-ch-ua"] = '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"';
          plainHeaders["sec-ch-ua-mobile"] = "?0";
          plainHeaders["sec-ch-ua-platform"] = '"Windows"';
        }
        if (isMutating && !plainHeaders.Origin && !plainHeaders.origin) {
          plainHeaders.Origin = ASIK_ORIGIN;
        }
        if (!plainHeaders.Referer && !plainHeaders.referer) {
          plainHeaders.Referer = isAsik ? resolveAsikReferer(urlStr) : `${ASIK_ORIGIN}/`;
        }
        if (!plainHeaders["Sec-Fetch-Site"] && !plainHeaders["sec-fetch-site"]) {
          plainHeaders["Sec-Fetch-Site"] = isAsik ? "same-origin" : "same-site";
        }
        if (!plainHeaders["Sec-Fetch-Mode"] && !plainHeaders["sec-fetch-mode"]) {
          plainHeaders["Sec-Fetch-Mode"] = "cors";
        }
        if (!plainHeaders["Sec-Fetch-Dest"] && !plainHeaders["sec-fetch-dest"]) {
          plainHeaders["Sec-Fetch-Dest"] = "empty";
        }

        const rawBody = init && init.body;
        const signal = init && init.signal;
        if (signal && signal.aborted) {
          return Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
        }

        // Jika jalur CapacitorHttp baru saja ditolak 403 oleh WAF/CSRF, pakai WebView same-origin langsung
        if (isAsik && Date.now() < asikWebViewFallbackUntil && encoNative?.asikWebFetch) {
          const wvPromise = executeAsikWebFetch(urlStr, method, plainHeaders, rawBody, 25000).catch(() => null);
          const wrapped = wvPromise.then((res) => {
            if (res) return res;
            asikWebViewFallbackUntil = 0;
            return runCapacitorHttp();
          });
          if (signal && typeof signal.addEventListener === "function") {
            return new Promise((resolve, reject) => {
              const onAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
              signal.addEventListener("abort", onAbort, { once: true });
              wrapped.then(
                (r) => { signal.removeEventListener("abort", onAbort); resolve(r); },
                (e) => { signal.removeEventListener("abort", onAbort); reject(e); }
              );
            });
          }
          return wrapped;
        }

        const runCapacitorHttp = async () => {
          const reqOpts = {
            url: urlStr,
            method,
            headers: plainHeaders,
            connectTimeout: 20000,
            readTimeout: 25000
          };
          if (rawBody !== undefined && rawBody !== null && method !== "GET" && method !== "HEAD") {
            reqOpts.data = typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody);
            const ct = plainHeaders["Content-Type"] || plainHeaders["content-type"] || "";
            if (ct.includes("application/json")) reqOpts.dataType = "json";
          }

          let nativeRes;
          try {
            nativeRes = await capHttp.request(reqOpts);
          } catch (capErr) {
            if (isAsik && encoNative?.asikWebFetch) {
              try {
                const wvFallback = await executeAsikWebFetch(urlStr, method, plainHeaders, rawBody, 25000);
                if (wvFallback) return wvFallback;
              } catch (_) {}
            }
            throw capErr;
          }
          const resHeaders = sanitizeResponseHeaders(nativeRes?.headers || {});
          captureSetCookiesFromHeaders(resHeaders, urlStr);
          const status = Number(nativeRes?.status) || 200;

          // Sama seperti ekstensi Chrome (postViaSilentTab saat 403):
          // Jika server ASIK menolak 403 ke jalur langsung, alihkan ke WebView same-origin.
          if (isAsik && status === 403 && encoNative?.asikWebFetch) {
            try {
              const wvResp = await executeAsikWebFetch(urlStr, method, plainHeaders, rawBody, 25000);
              if (wvResp) {
                if (wvResp.status !== 403) {
                  asikWebViewFallbackUntil = Date.now() + 10 * 60 * 1000;
                }
                return wvResp;
              }
            } catch (wvErr) {
              console.warn("[ENCO Android] 403 same-origin WebView fallback warning:", wvErr?.message || wvErr);
            }
          }

          const ct = resHeaders["Content-Type"] || resHeaders["content-type"] || "";
          let bodyOut = nativeRes?.data;
          if (status === 204) {
            bodyOut = null;
          } else if (typeof bodyOut === "object" && bodyOut !== null) {
            bodyOut = JSON.stringify(bodyOut);
          } else if (ct.startsWith("application/json") && typeof bodyOut !== "string" && bodyOut !== undefined) {
            bodyOut = JSON.stringify(bodyOut);
          }
          syncUserEksternalFromResponse(urlStr, method, status, bodyOut);
          let resp;
          try {
            resp = new Response(bodyOut ?? "", { status, headers: resHeaders });
          } catch (_) {
            resp = new Response(bodyOut ?? "", { status });
          }
          try { Object.defineProperty(resp, "url", { value: nativeRes?.url || urlStr }); } catch (_) {}
          return resp;
        };

        const nativePromise = runCapacitorHttp();

        if (signal && typeof signal.addEventListener === "function") {
          return new Promise((resolve, reject) => {
            const onAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
            signal.addEventListener("abort", onAbort, { once: true });
            nativePromise.then(
              (r) => { signal.removeEventListener("abort", onAbort); resolve(r); },
              (e) => { signal.removeEventListener("abort", onAbort); reject(e); }
            );
          });
        }
        return nativePromise;
      }
    } catch (_) {}
    return baseFetch(input, init);
  };

  /* ── 7. Native Android File Export / Download Interceptor ──────────────── */
  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    let bin = "";
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function saveAndShareFileOnAndroid(preloadedBufPromise, fileName) {
    const Filesystem = CapPlugin("Filesystem");
    const Share = CapPlugin("Share");
    if (!Filesystem?.writeFile) return false;

    try {
      const buf = await preloadedBufPromise;
      const base64Data = arrayBufferToBase64(buf);
      const safeName = (fileName || "ENCO_Export.xlsx").replace(/[\\/:*?"<>|]+/g, "_");
      const cachePath = `enco_exports/${safeName}`;

      const written = await Filesystem.writeFile({
        path: cachePath,
        data: base64Data,
        directory: "CACHE",
        recursive: true
      });

      // Juga coba simpan salinan permanen di folder Documents/ENCO
      try {
        await Filesystem.writeFile({
          path: `ENCO/${safeName}`,
          data: base64Data,
          directory: "DOCUMENTS",
          recursive: true
        });
      } catch (_) {}

      if (Share?.share && written?.uri) {
        await Share.share({
          title: safeName,
          text: `File hasil ENCO: ${safeName}`,
          url: written.uri,
          dialogTitle: "Simpan / Bagikan File"
        });
      }
      return true;
    } catch (err) {
      console.error("[ENCO Android] saveAndShareFileOnAndroid error:", err);
      return false;
    }
  }

  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const isDownload = this.hasAttribute("download") && this.getAttribute("href");
    if (isDownload && Cap()?.isNativePlatform?.()) {
      const href = this.href;
      const fname = this.getAttribute("download") || "ENCO_File.xlsx";
      const webFetch = typeof window.CapacitorWebFetch === "function" ? window.CapacitorWebFetch.bind(window) : baseFetch;
      // Baca blob/file langsung sebelum caller memanggil URL.revokeObjectURL
      const bufPromise = webFetch(href).then((r) => {
        if (!r.ok) throw new Error(`Download HTTP ${r.status}`);
        return r.arrayBuffer();
      });
      saveAndShareFileOnAndroid(bufPromise, fname).then((handled) => {
        if (!handled) origAnchorClick.call(this);
      });
      return;
    }
    return origAnchorClick.call(this);
  };
})();
