/**
 * asikLoginService.js
 * Login otomatis ke Sehat Indonesiaku (ASIK / Kemkes) langsung dari ekstensi,
 * tanpa membuka tab web ASIK.
 *
 * Alur utama (mode "direct"):
 * 1. Ambil captcha lewat fetch dari ekstensi (host permission, cookie ikut).
 * 2. Captcha diisi otomatis lewat AI (bisa dikoreksi manual di popup).
 * 3. Kirim kredensial dari ekstensi; cookie sesi ASIK tersimpan di profil.
 *
 * Mode "tab" dipakai sebagai cadangan: bila browser memblokir cookie
 * (SameSite=Strict) atau injeksi diperlukan, permintaan dijalankan di tab ASIK.
 */

import { solveAsikCaptcha } from "./aiService.js";

const ASIK_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";
const SESSION_COOKIE = "asik_web_stk";
const CRED_KEY = "asik_login_credentials";
const AUTO_KEY = "asik_auto_login";
const MODE_KEY = "asik_login_mode";
const isAndroidApp = () => typeof window !== "undefined" && Boolean(window.__ENCO_ANDROID__);

export async function getSavedAsikCredentials() {
  try {
    const data = await chrome.storage.local.get([CRED_KEY]);
    const saved = data[CRED_KEY];
    if (!saved || !saved.email) return null;
    return { email: saved.email, password: saved.password || "", remember: saved.remember !== false };
  } catch (_) {
    return null;
  }
}

export async function saveAsikCredentials({ email, password, remember = true }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  try {
    if (!cleanEmail) {
      await chrome.storage.local.remove([CRED_KEY]);
      return;
    }
    await chrome.storage.local.set({
      [CRED_KEY]: { email: cleanEmail, password: remember ? String(password || "") : "", remember: Boolean(remember) }
    });
  } catch (_) {}
}

export async function clearAsikCredentials() {
  try {
    await chrome.storage.local.remove([CRED_KEY]);
  } catch (_) {}
}

function loggedOutStatus() {
  return {
    ok: false,
    state: "logged_out",
    message: "Sudah keluar dari ASIK",
    user: null,
    faskes: null,
    status: 0,
    lastPing: Date.now()
  };
}

/**
 * Keluar dari sesi ASIK: panggil logout server lalu hapus cookie sesi.
 * Bila ada tab ASIK, logout dikirim dari tab agar cookie situs ikut terkirim.
 */
export async function logoutAsik() {
  try { globalThis.__encoClearSsiUser?.(); } catch (_) {}
  try { globalThis.__encoClearCkgUserCache?.(); } catch (_) {}
  let serverError = "";

  const logoutDirect = async () => {
    const res = await directApi("/api/user-management/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    return res.status;
  };

  const logoutViaTab = async () => {
    const tabs = await chrome.tabs.query({ url: `${ASIK_ORIGIN}/*` }).catch(() => []);
    const tab = (tabs || []).find(t => typeof t?.id === "number" && t.id >= 0);
    if (!tab) return 0;
    const exec = await withTimeout(
      runInAsikTab(async () => {
        try {
          const res = await fetch("/api/user-management/logout", {
            method: "POST",
            credentials: "include",
            headers: { Accept: "application/json, text/plain, */*", "Content-Type": "application/json" },
            body: "{}"
          });
          return res.status;
        } catch (_) {
          return 0;
        }
      }),
      8000,
      "logout-tab"
    );
    return exec.result || 0;
  };

  try {
    let status = isAndroidApp() ? 0 : await logoutViaTab().catch(() => 0);
    if (!status || status === 401 || status === 403) {
      const directStatus = await logoutDirect().catch(() => 0);
      if (directStatus) status = directStatus;
    }
    if (status !== 200 && status !== 401 && status !== 403) {
      serverError = status ? `Server menolak logout (${status}).` : "Server logout tidak merespons.";
    }
  } catch (err) {
    serverError = err?.message || String(err);
  }

  // Hapus cookie sesi di semua partisi, termasuk salinan versi situs.
  try {
    if (isAndroidApp() && typeof window.__encoClearAsikCookies === "function") {
      await window.__encoClearAsikCookies().catch(() => null);
    } else if (isAndroidApp() && window.Capacitor?.Plugins?.CapacitorCookies?.clearCookies) {
      await window.Capacitor.Plugins.CapacitorCookies.clearCookies({ url: `${ASIK_ORIGIN}/` }).catch(() => null);
    }
    const list = await readSessionCookies();
    for (const cookie of list) {
      const path = cookie.path && cookie.path.startsWith("/") ? cookie.path : "/";
      const base = { url: `${ASIK_ORIGIN}${path}`, name: cookie.name };
      if (cookie.storeId) base.storeId = cookie.storeId;
      if (cookie.partitionKey) {
        await chrome.cookies.remove({ ...base, partitionKey: cookie.partitionKey }).catch(async () => {
          await chrome.cookies.remove(base).catch(() => null);
        });
      } else {
        await chrome.cookies.remove(base).catch(() => null);
      }
    }
  } catch (_) {}

  try {
    const statusObj = loggedOutStatus();
    await chrome.storage.local.set({
      asik_logged_out: true,
      ckg_heartbeat_status: statusObj
    });
    chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_STATUS", payload: statusObj }).catch(() => {});
  } catch (_) {}

  // Tab ASIK yang masih terbuka dimuat ulang agar kembali ke halaman login.
  try {
    const tabs = await chrome.tabs.query({ url: `${ASIK_ORIGIN}/*` });
    for (const tab of tabs || []) {
      if (typeof tab.id === "number") chrome.tabs.reload(tab.id, {}).catch(() => {});
    }
  } catch (_) {}

  return { ok: !serverError, error: serverError };
}

export async function getAsikAutoLogin() {
  try {
    const data = await chrome.storage.local.get([AUTO_KEY]);
    return data[AUTO_KEY] === true;
  } catch (_) {
    return false;
  }
}

export async function setAsikAutoLogin(enabled) {
  try {
    await chrome.storage.local.set({ [AUTO_KEY]: Boolean(enabled) });
  } catch (_) {}
}

/** "direct" = tanpa tab (default), "tab" = lewat tab ASIK (cadangan). */
export async function getAsikLoginMode() {
  if (isAndroidApp()) return "direct";
  try {
    const data = await chrome.storage.local.get([MODE_KEY]);
    return data[MODE_KEY] === "tab" ? "tab" : "direct";
  } catch (_) {
    return "direct";
  }
}

export async function setAsikLoginMode(mode) {
  try {
    await chrome.storage.local.set({ [MODE_KEY]: mode === "tab" ? "tab" : "direct" });
  } catch (_) {}
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/* ── Jalur langsung (tanpa tab) ─────────────────────────────────────────── */

/**
 * Panggil API ASIK langsung dari ekstensi. Host permission membuat permintaan
 * bebas CORS dan cookie situs tetap ikut terkirim.
 */
async function directApi(path, options = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${ASIK_ORIGIN}${path}`, {
      method: options.method || "GET",
      credentials: "include",
      cache: "no-store",
      body: options.body,
      signal: ctrl.signal,
      headers: {
        Accept: "application/json, text/plain, */*",
        "Cache-Control": "no-cache",
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ambil semua cookie sesi ASIK dari semua partisi. Chrome mempartisi cookie
 * untuk permintaan dari ekstensi, jadi daftar gabungan perlu dibaca.
 */
async function readSessionCookies() {
  try {
    if (!chrome.cookies?.getAll) return [];
    let list = await chrome.cookies
      .getAll({ url: `${ASIK_ORIGIN}/`, partitionKey: {} })
      .catch(() => null);
    if (!Array.isArray(list)) {
      list = await chrome.cookies.getAll({ url: `${ASIK_ORIGIN}/` }).catch(() => []);
    }
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

/**
 * Cek apakah cookie sesi ASIK ada (di partisi mana pun).
 * @returns {Promise<boolean|null>} null bila tidak bisa dipastikan.
 */
async function hasSessionCookie() {
  try {
    if (!chrome.cookies?.getAll) return null;
    const list = await readSessionCookies();
    return list.some(c => c.name === SESSION_COOKIE && c.value);
  } catch (_) {
    return null;
  }
}

/**
 * Salin cookie sesi hasil login ke penyimpanan cookie biasa (unpartitioned)
 * agar sesi juga terpakai saat situs ASIK dibuka di tab.
 */
export async function mirrorSessionCookies() {
  try {
    if (!chrome.cookies?.set) return;
    const list = await readSessionCookies();
    if (!list.length) return;

    const plain = await chrome.cookies.getAll({ url: `${ASIK_ORIGIN}/` }).catch(() => []);
    const existing = new Set((plain || []).map(c => `${c.name}=${c.value}`));

    for (const cookie of list) {
      if (!cookie.partitionKey) continue;
      if (existing.has(`${cookie.name}=${cookie.value}`)) continue;
      const path = cookie.path && cookie.path.startsWith("/") ? cookie.path : "/";
      await chrome.cookies
        .set({
          url: `${ASIK_ORIGIN}${path}`,
          name: cookie.name,
          value: cookie.value,
          ...(cookie.domain ? { domain: cookie.domain } : {}),
          path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite,
          ...(cookie.expirationDate ? { expirationDate: cookie.expirationDate } : {}),
          ...(cookie.storeId ? { storeId: cookie.storeId } : {})
        })
        .catch(() => null);
    }
  } catch (_) {}
}

/**
 * Cookie sesi versi biasa (unpartitioned) — yang dipakai tab situs ASIK.
 * @returns {Promise<boolean|null>} null bila tidak bisa dipastikan.
 */
async function sharedSessionCookie() {
  try {
    if (!chrome.cookies?.get) return null;
    const cookie = await chrome.cookies.get({ url: `${ASIK_ORIGIN}/`, name: SESSION_COOKIE });
    return Boolean(cookie?.value);
  } catch (_) {
    return null;
  }
}

/* ── Jalur tab (cadangan) ───────────────────────────────────────────────── */

function isExactAsikUrl(urlStr) {
  try {
    return typeof urlStr === "string" && new URL(urlStr).origin === ASIK_ORIGIN;
  } catch (_) {
    return false;
  }
}

async function waitForTabReady(tabId, timeout = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab && tab.status === "complete" && isExactAsikUrl(tab.url)) {
      return tab;
    }
    await sleep(250);
  }
  return await chrome.tabs.get(tabId).catch(() => null);
}

async function ensureAsikTab() {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: `${ASIK_ORIGIN}/*` });
  } catch (_) {
    tabs = [];
  }
  tabs = (tabs || []).filter(t => typeof t?.id === "number" && t.id >= 0);

  const readyTab = tabs.find(t => typeof t.url === "string" && !t.url.includes("/login") && t.status === "complete");
  const target = readyTab || tabs.find(t => typeof t.url === "string" && t.url.includes("/login")) || tabs[0];

  if (target) {
    if (target.status !== "complete") await waitForTabReady(target.id, 6000).catch(() => null);
    const fresh = await chrome.tabs.get(target.id).catch(() => null);
    return fresh?.url ? fresh : target;
  }

  const created = await chrome.tabs.create({ url: `${ASIK_ORIGIN}/auth/login`, active: false });
  const ready = await waitForTabReady(created.id, 8000);
  return ready?.url ? ready : created;
}

async function runInAsikTab(func, args) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const tab = await ensureAsikTab();
      if (!tab || typeof tab.id !== "number" || tab.id < 0) {
        throw new Error("Tab ASIK belum siap.");
      }
      if (typeof tab.url === "string" && !isExactAsikUrl(tab.url)) {
        throw new Error("Tab bukan halaman ASIK.");
      }
      const [execResult] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: "MAIN",
        args: args || [],
        func
      });
      return { result: execResult?.result, tabId: tab.id };
    } catch (err) {
      lastError = err;
      await sleep(400);
    }
  }
  throw lastError || new Error("Tab ASIK tidak dapat diakses.");
}

/* ── Captcha ────────────────────────────────────────────────────────────── */

async function fetchCaptchaDirect() {
  try {
    const res = await directApi("/api/user-management/captcha");
    const data = res.data;
    if (res.ok && data?.captcha_id && data?.captcha_image) {
      const cookieOk = isAndroidApp() ? true : await hasSessionCookie();
      return {
        ok: true,
        via: "direct",
        captchaId: data.captcha_id,
        image: data.captcha_image,
        cookieBlocked: isAndroidApp() ? false : cookieOk === false
      };
    }
    return { ok: false, error: data?.message || `Captcha ASIK gagal dimuat (${res.status}).` };
  } catch (err) {
    return { ok: false, error: err?.message || "Gagal memuat captcha ASIK." };
  }
}

async function fetchCaptchaViaTab() {
  try {
    const exec = await withTimeout(
      runInAsikTab(async () => {
        try {
          const res = await fetch("/api/user-management/captcha", {
            method: "GET",
            credentials: "include",
            headers: { Accept: "application/json, text/plain, */*", "Cache-Control": "no-cache" }
          });
          const data = await res.json().catch(() => null);
          return {
            ok: res.ok,
            status: res.status,
            captchaId: data?.captcha_id || "",
            image: data?.captcha_image || "",
            message: data?.message || ""
          };
        } catch (err) {
          return { ok: false, status: 0, message: err?.message || "Gagal memuat captcha." };
        }
      }),
      8000,
      "captcha-tab"
    );

    const result = exec.result;
    if (result?.ok && result.captchaId && result.image) {
      return { ok: true, via: "tab", tabId: exec.tabId, captchaId: result.captchaId, image: result.image, cookieBlocked: false };
    }
    return { ok: false, error: result?.message || "Captcha ASIK tidak tersedia." };
  } catch (err) {
    return { ok: false, error: err?.message || "Tab ASIK tidak dapat diakses." };
  }
}

/**
 * Ambil captcha baru. Mode "direct" mencoba tanpa tab lebih dulu; tab hanya
 * dipakai bila diminta (allowTab) atau bila cookie diblokir browser.
 * @returns {Promise<{ok:boolean, captchaId?:string, image?:string, via?:string, cookieBlocked?:boolean, error?:string}>}
 */
export async function fetchAsikCaptcha({ allowTab = false } = {}) {
  if (isAndroidApp()) {
    return await fetchCaptchaDirect();
  }
  const mode = await getAsikLoginMode();

  if (mode === "tab") {
    const viaTab = await fetchCaptchaViaTab();
    if (viaTab.ok) return viaTab;
    return await fetchCaptchaDirect();
  }

  const direct = await fetchCaptchaDirect();
  if (!direct.ok || direct.cookieBlocked === false) return direct;

  // Cookie tidak tersimpan -> jalur langsung tak akan bisa dipakai.
  if (direct.cookieBlocked || allowTab) {
    const viaTab = await fetchCaptchaViaTab();
    if (viaTab.ok) return viaTab;
  }
  return direct;
}

/**
 * Isi captcha otomatis dengan AI. Mengembalikan 4 digit atau string kosong.
 */
export async function autoFillAsikCaptcha(imageDataUrl) {
  try {
    return await solveAsikCaptcha(imageDataUrl);
  } catch (_) {
    return "";
  }
}

/* ── Login ──────────────────────────────────────────────────────────────── */

function normalizeLoginResult(raw) {
  const data = raw?.data;
  const envelope = data?.data;
  const fields = envelope && typeof envelope === "object" ? envelope.data : null;
  const meta = envelope && typeof envelope === "object" ? envelope.meta : null;
  return {
    ok: Boolean(raw?.ok),
    status: Number(raw?.status || 0),
    message: raw?.message || data?.message || meta?.message || "",
    detail: typeof envelope === "string" ? envelope : "",
    fieldErrors: fields && typeof fields === "object" ? fields : null
  };
}

function classifyLoginFailure(result) {
  const status = Number(result?.status || 0);
  const message = String(result?.message || "");
  const detail = String(result?.detail || "");
  const haystack = `${message} ${detail}`;
  const fieldErrors = result?.fieldErrors || null;
  const captchaInvalid = status === 400 && /captcha/i.test(haystack);
  const validation =
    !captchaInvalid &&
    status === 400 &&
    (Boolean(fieldErrors && Object.keys(fieldErrors).length) || /tidak valid/i.test(haystack));
  const invalidCredentials =
    !captchaInvalid &&
    !validation &&
    (status === 401 || /invalid password|kata sandi|password salah/i.test(haystack) || (status === 400 && /email/i.test(message)));
  const rateLimited = status === 501 || status === 429 || /batas percobaan/i.test(haystack);

  return {
    ok: false,
    status,
    validation,
    fieldErrors,
    captchaInvalid,
    invalidCredentials,
    rateLimited,
    error: message || `Login ASIK gagal${status ? ` (${status})` : ""}.`
  };
}

async function sendLoginDirect(payload) {
  try {
    const raw = await directApi("/api/user-management/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return normalizeLoginResult(raw);
  } catch (err) {
    return { ok: false, status: 0, message: err?.message || "Gagal menghubungi web ASIK." };
  }
}

async function sendLoginViaTab(payload) {
  try {
    const exec = await withTimeout(
      runInAsikTab(
        async body => {
          try {
            const res = await fetch("/api/user-management/login", {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json, text/plain, */*"
              },
              body: JSON.stringify(body)
            });
            const data = await res.json().catch(() => null);
            return { ok: res.ok, status: res.status, data, message: data?.message || "" };
          } catch (err) {
            return { ok: false, status: 0, message: err?.message || "Gagal menghubungi server ASIK." };
          }
        },
        [payload]
      ),
      12000,
      "login-tab"
    );
    return normalizeLoginResult(exec.result);
  } catch (err) {
    return { ok: false, status: 0, message: err?.message || "Tab ASIK tidak dapat diakses." };
  }
}

/**
 * Kirim login ke ASIK tanpa membuka tab. `preferTab` dipakai bila captcha
 * sebelumnya harus diambil lewat tab (cookie diblokir browser).
 * @returns {Promise<{ok:boolean, cookieBlocked?:boolean, captchaInvalid?:boolean, invalidCredentials?:boolean, rateLimited?:boolean, validation?:boolean, fieldErrors?:object|null, error?:string, status?:number}>}
 */
export async function submitAsikLogin({ email, password, captchaId, captchaCode, preferTab = false }) {
  const payload = {
    email: String(email || "").trim().toLowerCase(),
    password: String(password || ""),
    captcha_id: String(captchaId || ""),
    captcha_code: String(captchaCode || "").trim()
  };

  const mode = await getAsikLoginMode();
  let result;

  if (isAndroidApp()) {
    result = await sendLoginDirect(payload);
  } else if (mode === "tab" || preferTab) {
    result = await sendLoginViaTab(payload);
    if (!result.status) result = await sendLoginDirect(payload);
  } else {
    result = await sendLoginDirect(payload);
    if (result.status >= 500) {
      const viaTab = await sendLoginViaTab(payload);
      if (viaTab.status && viaTab.status < 500) result = viaTab;
    }
  }

  if (result?.ok) {
    try { globalThis.__encoClearCkgUserCache?.(); } catch (_) {}
    if (isAndroidApp()) {
      // Di Android APK tidak ada tab browser terpisah; verifikasi sesi cukup lewat /me.
      let alive = await isAsikSessionAlive();
      if (alive !== true) {
        await sleep(450);
        alive = await isAsikSessionAlive();
      }
      if (alive === false) {
        return {
          ok: false,
          status: result.status,
          error: "Server menerima login, tetapi sesi belum terbentuk. Coba tekan Masuk lagi."
        };
      }
    } else {
      // Cookie hasil login dari ekstensi tersimpan di partisi ekstensi, sehingga
      // tidak terbaca oleh tab situs. Salin ke cookie biasa agar sesi ikut aktif
      // di web ASIK.
      await mirrorSessionCookies();
      let shared = await sharedSessionCookie();
      if (shared !== true) {
        await sleep(500);
        await mirrorSessionCookies();
        shared = await sharedSessionCookie();
      }

      // Pastikan sesi benar-benar terbentuk. Beri satu kesempatan ulang karena
      // cookie kadang belum siap tepat setelah respons.
      let alive = await isAsikSessionAlive();
      if (alive !== true) {
        await sleep(700);
        alive = await isAsikSessionAlive();
      }
      if (alive === false || shared === false) {
        try {
          await chrome.storage.local.remove(["ckg_heartbeat_status"]);
        } catch (_) {}
        return {
          ok: false,
          status: result.status,
          cookieBlocked: true,
          error: "Server menerima login, tetapi cookie sesi ditolak browser. Coba lewat tab."
        };
      }
    }
    // Identitas akun untuk HUD (nama & faskes). Tidak fatal bila gagal.
    const info = await probeAsikSessionDirect().catch(() => null);

    try {
      await chrome.storage.local.set({
        ckg_heartbeat_status: {
          ok: true,
          state: "active",
          message: "Sesi Aktif",
          user: info?.user || null,
          faskes: info?.faskes || null,
          faskesCode: info?.faskesCode || "",
          status: 200,
          lastPing: Date.now()
        },
        asik_last_auto_login: Date.now(),
        asik_logged_out: false
      });
    } catch (_) {}

    // Tab ASIK yang masih di halaman login dimuat ulang agar ikut masuk.
    try {
      const tabs = await chrome.tabs.query({ url: `${ASIK_ORIGIN}/*` });
      for (const tab of tabs || []) {
        if (typeof tab.id === "number" && String(tab.url || "").includes("/login")) {
          chrome.tabs.reload(tab.id, {}).catch(() => {});
        }
      }
    } catch (_) {}

    return { ok: true };
  }

  return classifyLoginFailure(result);
}

/**
 * Perbarui token sesi ASIK lewat jalur langsung (dipakai saat 401).
 * @returns {Promise<boolean>} true bila server menerima refresh.
 */
export async function refreshAsikSession() {
  try {
    const res = await directApi("/api/user-management/refresh-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    if (res.ok) {
      await mirrorSessionCookies().catch(() => {});
    }
    return res.ok;
  } catch (_) {
    return false;
  }
}

/* ── Cek sesi ───────────────────────────────────────────────────────────── */

/**
 * Cek sesi langsung dari ekstensi (tanpa tab) untuk heartbeat.
 * Melakukan refresh-token bila perlu, seperti alur di tab.
 * @returns {Promise<{state:"active"|"expired"|"unknown", status:number, user?:string, faskes?:string, faskesCode?:string}>}
 */
export async function probeAsikSessionDirect() {
  try {
    // Di ekstensi PC, bila cookie versi situs tidak ada, tab situs dianggap belum login.
    if (!isAndroidApp() && (await sharedSessionCookie()) === false) {
      return { state: "expired", status: 401 };
    }
    let res = await directApi("/api/user-management/me");
    if (res.status === 401) {
      await directApi("/api/user-management/refresh-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      }).catch(() => null);
      res = await directApi("/api/user-management/me");
    }
    if (res.status === 200) {
      // Nama akun & faskes dipakai HUD, sama seperti jalur tab.
      const uData = res.data?.data || {};
      const user = uData.name || uData.fullname || "User ASIK";
      const faskes =
        uData.health_centre_name || uData.faskes_name || uData.instance || "Faskes Terhubung";
      const faskesCode = uData.organitazion_ihs || uData.faskes_code || "";
      return { state: "active", status: 200, user, faskes, faskesCode };
    }
    if (res.status === 401) return { state: "expired", status: 401 };
    return { state: "unknown", status: res.status };
  } catch (_) {
    return { state: "unknown", status: 0 };
  }
}

/**
 * Cek sesi ASIK lewat /me. `true`/`false` bila pasti, `null` bila tak pasti.
 */
export async function isAsikSessionAlive() {
  if (!isAndroidApp() && (await sharedSessionCookie()) === false) return false;

  const checkDirect = async () => {
    try {
      const res = await directApi("/api/user-management/me");
      if (res.status === 200) return true;
      if (res.status === 401 || res.status === 403) return false;
      return null;
    } catch (_) {
      return null;
    }
  };

  if (isAndroidApp()) {
    return await checkDirect();
  }

  const checkViaTab = async () => {
    try {
      const exec = await withTimeout(
        runInAsikTab(async () => {
          try {
            const res = await fetch("/api/user-management/me", {
              method: "GET",
              credentials: "include",
              headers: { Accept: "application/json, text/plain, */*", "Cache-Control": "no-cache" }
            });
            return res.status;
          } catch (_) {
            return 0;
          }
        }),
        8000,
        "me-tab"
      );
      if (exec.result === 200) return true;
      if (exec.result === 401 || exec.result === 403) return false;
      return null;
    } catch (_) {
      return null;
    }
  };

  const result = (await getAsikLoginMode()) === "tab" ? await checkViaTab() : await checkDirect();
  return result === null ? null : result;
}

/* ── Login senyap (dipakai heartbeat) ───────────────────────────────────── */

/**
 * Login senyap memakai akun tersimpan. Punya cooldown + kunci agar tidak
 * menabrak percobaan lain.
 */
export async function silentAsikLogin() {
  try {
    const creds = await getSavedAsikCredentials();
    if (!creds?.password) return { ok: false, skipped: true, reason: "no_credentials" };
    if (!(await getAsikAutoLogin())) return { ok: false, skipped: true, reason: "auto_off" };
    if ((await chrome.storage.local.get(["asik_logged_out"])).asik_logged_out) {
      return { ok: false, skipped: true, reason: "logged_out" };
    }

    const now = Date.now();
    const lockData = await chrome.storage.local.get(["asik_last_auto_login", "asik_login_lock"]);
    if (now - Number(lockData.asik_last_auto_login || 0) < 180000) {
      return { ok: false, skipped: true, reason: "cooldown" };
    }
    if (now - Number(lockData.asik_login_lock || 0) < 60000) {
      return { ok: false, skipped: true, reason: "busy" };
    }
    await chrome.storage.local.set({ asik_login_lock: now });

    if ((await isAsikSessionAlive()) === true) return { ok: false, skipped: true, reason: "alive" };

    // Catat tiap percobaan (bukan hanya yang berhasil) agar percobaan gagal
    // juga kena jeda 3 menit dan tidak menabrak batas percobaan Kemkes.
    const rememberAttempt = async res => {
      try {
        await chrome.storage.local.set({ asik_last_auto_login: Date.now() });
      } catch (_) {}
      return res;
    };

    let allowTab = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      const captcha = await fetchAsikCaptcha({ allowTab });
      if (!captcha.ok) {
        if (attempt === 1) return await rememberAttempt({ ok: false, error: captcha.error });
        await sleep(800);
        continue;
      }
      const code = await autoFillAsikCaptcha(captcha.image);
      if (!/^\d{4}$/.test(code)) {
        if (attempt === 1) return await rememberAttempt({ ok: false, error: "captcha_tidak_terbaca" });
        continue;
      }
      const res = await submitAsikLogin({
        email: creds.email,
        password: creds.password,
        captchaId: captcha.captchaId,
        captchaCode: code,
        preferTab: captcha.via === "tab"
      });
      if (res.ok) return await rememberAttempt(res);
      if (res.invalidCredentials || res.rateLimited) return await rememberAttempt(res);
      if (!res.captchaInvalid && !res.cookieBlocked) return await rememberAttempt(res);
      if (res.cookieBlocked) allowTab = true;
    }
    return await rememberAttempt({ ok: false, error: "Login otomatis gagal." });
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    try {
      await chrome.storage.local.remove(["asik_login_lock"]);
    } catch (_) {}
  }
}
