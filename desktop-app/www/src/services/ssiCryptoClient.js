/**
 * Klien kripto SSI tanpa tab — berjalan langsung di Service Worker.
 *
 * Memakai modul HPKE situs yang di-vendor (`src/vendor`) dengan WebCrypto
 * bawaan Service Worker + `chrome.cookies` langsung, tanpa IPC offscreen
 * sehingga kebal terhadap tabrakan `sendMessage` dari popup/sidepanel.
 * Dokumen offscreen hanya dipakai opsional sebagai keep-alive MV3 ringan.
 */

import { setCookies, setRuntimeConfig, setCookieRefresher, detectCpid, $fetch as ssiRawFetch } from "../vendor/ssiShim.js";
import { u as useFetchSsi } from "../vendor/ssiFetchCore.js";
import { mirrorSessionCookies } from "./asikLoginService.js";

const SSI_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";
const OFFSCREEN_URL = "offscreen.html";
const READY_TIMEOUT_MS = 10000;
const FETCH_TIMEOUT_MS = 25000;
const ASIK_HEADER_RULE_ID = 9101;
const DIRECT_403_COOLDOWN_MS = 10 * 60 * 1000;
const SILENT_TAB_IDLE_CLOSE_MS = 20000;

let headerRulesPromise = null;
let directBlockedBy403Until = 0;
let cryptoRefreshInflight = null;
let defaultSsiUser = null;
let defaultSsiUserInflight = null;
let silentTabId = null;

export function setDefaultSsiUser(userObj) {
  if (userObj && typeof userObj === "object" && String(userObj.faskes_code || "").trim()) {
    defaultSsiUser = {
      user_id: String(userObj.user_id ?? ""),
      nik: String(userObj.nik ?? ""),
      fullname: String(userObj.fullname ?? ""),
      faskes_code: String(userObj.faskes_code ?? "").trim(),
      partner_code: String(userObj.partner_code ?? ""),
      partner_category_code: String(userObj.partner_category_code ?? "")
    };
  }
}

export function clearDefaultSsiUser() {
  defaultSsiUser = null;
  defaultSsiUserInflight = null;
}

globalThis.__encoClearSsiUser = clearDefaultSsiUser;

async function ensureDefaultSsiUser() {
  if (defaultSsiUser?.faskes_code) return defaultSsiUser;
  if (!defaultSsiUserInflight) {
    defaultSsiUserInflight = (async () => {
      try {
        const res = await ssiRawFetch("/api/user-management/me", { method: "GET", timeout: 15000 });
        const d = res?.data;
        const rawFaskes = d?.organitazion_ihs ?? d?.faskes_code ?? "";
        const faskesCode = String(rawFaskes).split(" ")[0].trim();
        if (d && faskesCode) {
          const userType = String(d.user_type ?? "").toUpperCase();
          const partnerCat = d.partner_category_code ?? (userType === "MITRA" ? "mitra" : userType === "FKTP" ? "klinik" : "");
          setDefaultSsiUser({
            user_id: String(d.id ?? d.user_id ?? ""),
            nik: String(d.nik ?? ""),
            fullname: d.name ?? d.fullname ?? "",
            faskes_code: faskesCode,
            partner_code: d.partner_code ?? "",
            partner_category_code: partnerCat
          });
        }
      } catch (_) {}
      return defaultSsiUser;
    })().finally(() => {
      defaultSsiUserInflight = null;
    });
  }
  return await defaultSsiUserInflight;
}
let silentTabCreating = null;
let silentTabQueueActive = false;
let silentTabIdleTimer = null;

try {
  chrome.tabs?.onRemoved?.addListener(tid => {
    if (tid === silentTabId) {
      silentTabId = null;
      if (silentTabIdleTimer) {
        clearTimeout(silentTabIdleTimer);
        silentTabIdleTimer = null;
      }
    }
  });
} catch (_) {}

export function isDirectSsiBlocked() {
  if (typeof window !== "undefined" && window.__ENCO_ANDROID__) return false;
  return Date.now() < directBlockedBy403Until;
}

export function markDirectSsiBlocked() {
  if (typeof window !== "undefined" && window.__ENCO_ANDROID__) return;
  directBlockedBy403Until = Date.now() + DIRECT_403_COOLDOWN_MS;
}

export function clearDirectSsiBlocked() {
  directBlockedBy403Until = 0;
}

function scheduleSilentTabIdleClose() {
  if (silentTabIdleTimer) {
    clearTimeout(silentTabIdleTimer);
    silentTabIdleTimer = null;
  }
  if (silentTabQueueActive || typeof silentTabId !== "number") return;
  silentTabIdleTimer = setTimeout(() => {
    silentTabIdleTimer = null;
    if (!silentTabQueueActive) {
      releaseSilentAsikTab().catch(() => {});
    }
  }, SILENT_TAB_IDLE_CLOSE_MS);
}

/**
 * Tutup tab background yang dibuat otomatis oleh ekstensi (tidak pernah menutup
 * tab ASIK yang dibuka manual oleh pengguna).
 */
export async function releaseSilentAsikTab() {
  if (silentTabIdleTimer) {
    clearTimeout(silentTabIdleTimer);
    silentTabIdleTimer = null;
  }
  const idToClose = silentTabId;
  silentTabId = null;
  if (typeof idToClose === "number" && idToClose >= 0) {
    await chrome.tabs.remove(idToClose).catch(() => {});
  }
  if (typeof window !== "undefined" && window.__ENCO_ANDROID__ && typeof window.__encoReleaseAsikWebView === "function") {
    await window.__encoReleaseAsikWebView().catch(() => {});
  }
}

/**
 * Beri tahu manajer tab senyap apakah ada antrean backend aktif.
 * Saat antrean selesai/dihentikan (`active = false`), tab background otomatis ditutup.
 */
export function setSilentTabQueueActive(active) {
  silentTabQueueActive = Boolean(active);
  if (silentTabQueueActive) {
    if (silentTabIdleTimer) {
      clearTimeout(silentTabIdleTimer);
      silentTabIdleTimer = null;
    }
  } else if (typeof silentTabId === "number") {
    releaseSilentAsikTab().catch(() => {});
  }
}

function waitTabComplete(tabId, timeoutMs = 15000) {
  return new Promise(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { chrome.tabs.onUpdated.removeListener(listener); } catch (_) {}
      resolve();
    };
    const listener = (tid, info) => {
      if (tid === tabId && info.status === "complete") finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    try { chrome.tabs.onUpdated.addListener(listener); } catch (_) { finish(); return; }
    chrome.tabs.get(tabId).then(t => {
      if (t?.status === "complete") finish();
    }).catch(finish);
  });
}

/**
 * Siapkan 1 tab ASIK senyap di background (`active: false`) sebagai proxy fetch
 * same-origin (`Sec-Fetch-Site: same-origin`) bila jalur Service Worker ditolak 403.
 * - Jika pengguna sudah punya tab ASIK aktif (bukan /login), tab itu dipakai ulang tanpa pernah ditutup.
 * - Jika belum ada, ekstensi membuat 1 tab background (single-flight) dan menutupnya otomatis setelah selesai.
 */
export async function ensureSilentAsikTab({ forceNew = false } = {}) {
  // 1. Cek tab ASIK yang sudah terbuka & tidak di halaman login
  if (!forceNew) {
    try {
      const existingTabs = await chrome.tabs.query({ url: `${SSI_ORIGIN}/*` }).catch(() => []);
      const readyTab = (existingTabs || []).find(
        t =>
          typeof t?.id === "number" &&
          t.id >= 0 &&
          typeof t.url === "string" &&
          !t.url.includes("/login") &&
          t.status === "complete"
      );
      if (readyTab) {
        if (readyTab.id === silentTabId) scheduleSilentTabIdleClose();
        return readyTab.id;
      }
    } catch (_) {}

    if (typeof silentTabId === "number" && silentTabId >= 0) {
      const alive = await chrome.tabs.get(silentTabId).catch(() => null);
      if (alive && typeof alive.url === "string" && alive.url.startsWith(SSI_ORIGIN) && !alive.url.includes("/login")) {
        if (alive.status !== "complete") await waitTabComplete(silentTabId, 12000);
        scheduleSilentTabIdleClose();
        return silentTabId;
      }
      silentTabId = null;
    }
  }

  // 2. Single-flight creation: 5 worker paralel cukup memicu 1 tab background saja
  if (silentTabCreating) {
    const id = await silentTabCreating;
    scheduleSilentTabIdleClose();
    return id;
  }

  silentTabCreating = (async () => {
    // Pastikan cookie sesi hasil login ekstensi sudah tersalin ke cookie biasa sebelum tab dibuka.
    await mirrorSessionCookies().catch(() => {});

    const targetUrl = `${SSI_ORIGIN}/ckg-pelayanan`;
    const created = await chrome.tabs.create({ url: targetUrl, active: false });
    if (!created || typeof created.id !== "number" || created.id < 0) {
      throw new Error("Gagal membuat tab background ASIK.");
    }
    silentTabId = created.id;

    await waitTabComplete(silentTabId, 15000);
    // Beri jeda singkat agar chunk Nuxt (`/_nuxt/*.js`) selesai diunduh untuk `postFetch`.
    await new Promise(r => setTimeout(r, 1400));

    let fresh = await chrome.tabs.get(silentTabId).catch(() => null);
    if (fresh?.url && fresh.url.includes("/login")) {
      // Coba mirror ulang cookie sekali lalu arahkan ulang ke /ckg-pelayanan.
      await mirrorSessionCookies().catch(() => {});
      await chrome.tabs.update(silentTabId, { url: targetUrl }).catch(() => {});
      await waitTabComplete(silentTabId, 12000);
      await new Promise(r => setTimeout(r, 1200));
      fresh = await chrome.tabs.get(silentTabId).catch(() => null);
      if (fresh?.url && fresh.url.includes("/login")) {
        await releaseSilentAsikTab();
        throw new Error("Sesi ASIK belum aktif di browser. Silakan login ulang ASIK di ekstensi.");
      }
    }

    scheduleSilentTabIdleClose();
    return silentTabId;
  })().finally(() => {
    silentTabCreating = null;
  });

  return await silentTabCreating;
}

/**
 * Setel aturan declarativeNetRequest agar request dari ekstensi ke API ASIK
 * mengirim header Origin & Referer situs asli (mencegah HTTP 403 CSRF/WAF
 * akibat `Origin: chrome-extension://...`).
 */
export async function ensureAsikHeaderRules() {
  if (!chrome?.declarativeNetRequest?.updateDynamicRules) return false;
  if (headerRulesPromise) return await headerRulesPromise;
  headerRulesPromise = (async () => {
    try {
      const extId = chrome.runtime?.id;
      if (!extId) return false;
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [ASIK_HEADER_RULE_ID],
        addRules: [
          {
            id: ASIK_HEADER_RULE_ID,
            priority: 1,
            action: {
              type: "modifyHeaders",
              requestHeaders: [
                { header: "Origin", operation: "set", value: SSI_ORIGIN },
                { header: "Referer", operation: "set", value: `${SSI_ORIGIN}/ckg-pelayanan` }
              ]
            },
            condition: {
              urlFilter: "||sehatindonesiaku.kemkes.go.id/api/",
              initiatorDomains: [extId],
              resourceTypes: ["xmlhttprequest", "other"]
            }
          }
        ]
      });
      return true;
    } catch (err) {
      console.warn("[ssiCryptoClient] Gagal memasang aturan header ASIK:", err?.message || err);
      headerRulesPromise = null;
      return false;
    }
  })();
  return await headerRulesPromise;
}

let creating = null;
let ensuring = null;
let offscreenReady = false;
const readyWaiters = new Set();

chrome.runtime.onMessage.addListener(msg => {
  if (msg?.type !== "SSI_OFFSCREEN_READY") return;
  offscreenReady = true;
  for (const fn of readyWaiters) fn();
  readyWaiters.clear();
});

function waitReady(timeoutMs = READY_TIMEOUT_MS) {
  if (offscreenReady) return Promise.resolve(true);
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      readyWaiters.delete(done);
      resolve(true);
    };
    const timer = setTimeout(() => {
      readyWaiters.delete(done);
      resolve(false);
    }, timeoutMs);
    readyWaiters.add(done);
  });
}

async function pingOffscreen(timeoutMs = 2000) {
  try {
    const res = await Promise.race([
      chrome.runtime.sendMessage({ target: "offscreen", type: "SSI_OFFSCREEN_PING" }),
      new Promise(resolve => setTimeout(() => resolve(null), timeoutMs))
    ]);
    if (res?.ready === true) {
      offscreenReady = true;
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

async function hasOffscreen() {
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
    });
    return (contexts || []).length > 0;
  } catch (_) {
    return false;
  }
}

async function ensureOffscreenInner() {
  if (creating) {
    await creating.catch(() => {});
  }

  if (await hasOffscreen()) {
    if (offscreenReady) return true;
    if (await pingOffscreen(1500)) return true;
    const waited = await waitReady(READY_TIMEOUT_MS);
    return waited || (await pingOffscreen(1500));
  }

  offscreenReady = false;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ["DOM_SCRAPING"],
        justification: "Enkripsi dan dekripsi payload API Sehat Indonesiaku"
      })
      .catch(err => {
        if (!/single offscreen/i.test(String(err?.message ?? err))) throw err;
      })
      .finally(() => {
        creating = null;
      });
  }
  await creating;
  if (offscreenReady) return true;
  if (await pingOffscreen(1000)) return true;
  const waited = await waitReady(READY_TIMEOUT_MS);
  return waited || (await pingOffscreen(1500));
}

export async function ensureOffscreen() {
  if (offscreenReady && (await hasOffscreen())) return true;
  if (!ensuring) {
    ensuring = ensureOffscreenInner().finally(() => {
      ensuring = null;
    });
  }
  return await ensuring;
}

/**
 * Semua cookie ASIK dari semua partisi, satu nilai per nama.
 * Utamakan cookie yang paling baru (`expirationDate` terbesar) agar cookie
 * kunci `*_ctk` tidak tertimpa versi lama dari partisi lain.
 */
export async function readSsiCookies() {
  try {
    let list = await chrome.cookies
      .getAll({ url: `${SSI_ORIGIN}/`, partitionKey: {} })
      .catch(() => null);
    if (!Array.isArray(list)) {
      list = await chrome.cookies.getAll({ url: `${SSI_ORIGIN}/` }).catch(() => []);
    }
    const byName = new Map();
    for (const cookie of list || []) {
      if (!cookie?.name) continue;
      const existing = byName.get(cookie.name);
      if (!existing) {
        byName.set(cookie.name, cookie);
        continue;
      }
      const nextExp = Number(cookie.expirationDate || 0);
      const prevExp = Number(existing.expirationDate || 0);
      if (nextExp > prevExp) {
        byName.set(cookie.name, cookie);
      } else if (nextExp === prevExp && !cookie.partitionKey && existing.partitionKey) {
        // Jika sama-sama baru/session cookie, utamakan cookie unpartitioned (yang dikirim Service Worker).
        byName.set(cookie.name, cookie);
      }
    }
    return [...byName.entries()].map(([name, cookie]) => ({ name, value: cookie.value ?? "" }));
  } catch (_) {
    return [];
  }
}

setCookieRefresher(readSsiCookies);

/**
 * POST terenkripsi ke endpoint SSI langsung dari Service Worker (tanpa tab & tanpa IPC offscreen).
 */
export async function offscreenSsiFetch(path, payload, user = null) {
  await ensureAsikHeaderRules().catch(() => false);

  const syncCryptoCookies = async () => {
    const cookies = await readSsiCookies();
    setCookies(cookies);
    const cpid = detectCpid(cookies);
    if (cpid) setRuntimeConfig({ cpid });
  };

  await syncCryptoCookies();

  const api = useFetchSsi();
  if (typeof api?.postFetch !== "function") {
    return { ok: false, status: 0, body: null, error: "Modul kripto SSI (postFetch) tidak tersedia" };
  }

  let effectiveUser = null;
  if (user && typeof user === "object" && String(user.faskes_code || "").trim()) {
    setDefaultSsiUser(user);
    effectiveUser = user;
  } else if (payload?.user && typeof payload.user === "object" && String(payload.user.faskes_code || "").trim()) {
    setDefaultSsiUser(payload.user);
    effectiveUser = payload.user;
  } else {
    effectiveUser = await ensureDefaultSsiUser();
  }

  const reqPayload =
    effectiveUser && payload && typeof payload === "object" && !String(payload.user?.faskes_code || "").trim()
      ? { ...payload, user: effectiveUser }
      : (payload ?? {});

  const executeOnce = async () => {
    const data = await api.postFetch(path, reqPayload, { timeout: FETCH_TIMEOUT_MS });
    const status = Number(data?.statusCode ?? 200);
    return { ok: status >= 200 && status < 300, status, body: data };
  };

  try {
    return await executeOnce();
  } catch (err) {
    const errData = err?.data ?? err?.response?._data ?? null;
    const status = Number(
      errData?.statusCode ?? err?.statusCode ?? err?.status ?? err?.response?.status ?? 0
    );

    // HTTP 403 pada endpoint SSI bisa terjadi bila pasangan cookie `_ctk` & `asik_web_stk`
    // tidak sinkron atau race condition saat beberapa worker paralel; segarkan `/api/crypto-key`
    // secara single-flight lalu ulangi request dengan jeda singkat.
    if (status === 403) {
      try {
        if (!cryptoRefreshInflight) {
          cryptoRefreshInflight = (async () => {
            await ssiRawFetch("/api/crypto-key", { method: "GET", timeout: 15000 }).catch(() => null);
            await syncCryptoCookies();
          })().finally(() => {
            cryptoRefreshInflight = null;
          });
        }
        await cryptoRefreshInflight;
        await syncCryptoCookies();
        await new Promise(r => setTimeout(r, 700 + Math.floor(Math.random() * 450)));
        return await executeOnce();
      } catch (retryErr) {
        const retryData = retryErr?.data ?? retryErr?.response?._data ?? null;
        const retryStatus = Number(
          retryData?.statusCode ?? retryErr?.statusCode ?? retryErr?.status ?? retryErr?.response?.status ?? status
        );
        const retryRaw =
          retryData?.message ||
          retryData?.data?.message ||
          retryData?.statusMessage ||
          String(retryErr?.message ?? retryErr);
        return {
          ok: false,
          status: retryStatus,
          body: retryData,
          error: retryRaw || `Gagal memanggil ${path} (HTTP ${retryStatus})`
        };
      }
    }

    const rawMsg =
      errData?.message ||
      errData?.data?.message ||
      errData?.statusMessage ||
      String(err?.message ?? err);
    const clearError =
      status === 503 && /menyiapkan data|kunci hpke/i.test(rawMsg)
        ? "Kunci enkripsi SSI (HPKE / cookie _ctk) tidak tersedia dari server ASIK. Coba login ulang ASIK."
        : rawMsg || `Gagal memanggil ${path} (HTTP ${status})`;
    return {
      ok: false,
      status,
      body: errData,
      error: clearError
    };
  }
}

/**
 * Jaga service worker MV3 tetap hidup selama antrean otomasi backend aktif
 * meski tidak ada tab ASIK maupun popup/sidepanel terbuka.
 */
export async function setBackendKeepAlive(enabled) {
  try {
    if (enabled) {
      const ready = await ensureOffscreen().catch(() => false);
      if (!ready) return false;
    } else if (!(await hasOffscreen())) {
      return false;
    }
    await chrome.runtime
      .sendMessage({ target: "offscreen", type: "SSI_KEEP_ALIVE", enabled: Boolean(enabled) })
      .catch(() => null);
    return true;
  } catch (_) {
    return false;
  }
}

export { SSI_ORIGIN };
