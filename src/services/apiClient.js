/**
 * Lapisan transport tunggal untuk API Sehat Indonesiaku.
 *
 * Urutan: jalur langsung (tanpa tab) lebih dulu, lalu tab sebagai cadangan.
 * Mode bisa diubah lewat `setApiMode`:
 *  - "auto"   : langsung dulu, tab hanya bila jalur langsung gagal
 *  - "shadow" : tab tetap dipakai, jalur langsung dijalankan untuk pembanding
 *  - "tab"    : hanya jalur tab (perilaku lama)
 */

import { offscreenSsiFetch, SSI_ORIGIN } from "./ssiCryptoClient.js";

const SSI_PREFIX = "/api/pkg/ssi/";
const MODE_KEY = "asik_api_mode";
const REQUEST_TIMEOUT_MS = 35000;

let cachedMode = null;

// Popup dan service worker adalah dua konteks: tanpa ini, perubahan mode dari
// popup tidak terbaca oleh alur yang sedang berjalan di latar.
try {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes?.[MODE_KEY]) {
      cachedMode = changes[MODE_KEY].newValue || "auto";
    }
  });
} catch (_) {}

export async function getApiMode() {
  if (cachedMode) return cachedMode;
  try {
    const stored = await chrome.storage.local.get(MODE_KEY);
    cachedMode = stored?.[MODE_KEY] || "auto";
  } catch (_) {
    cachedMode = "auto";
  }
  return cachedMode;
}

export async function setApiMode(mode) {
  const value = ["auto", "shadow", "tab"].includes(mode) ? mode : "auto";
  cachedMode = value;
  await chrome.storage.local.set({ [MODE_KEY]: value }).catch(() => {});
  return value;
}

export function isSsiEndpoint(endpoint) {
  return String(endpoint || "").startsWith(SSI_PREFIX);
}

function withTimeout(promise, ms = REQUEST_TIMEOUT_MS, label = "") {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`Timeout permintaan API${label ? ` (${label})` : ""} > ${Math.round(ms / 1000)} detik`)),
        ms
      )
    )
  ]);
}

/**
 * Request jalur langsung dari service worker (tanpa tab).
 * @returns {Promise<{ok:boolean,status:number,body:any,error?:string}>}
 */
export async function directRequest(endpoint, { method = "GET", payload, user = null } = {}) {
  if (isSsiEndpoint(endpoint)) {
    const reply = await offscreenSsiFetch(endpoint, payload ?? {}, user);
    return reply;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${SSI_ORIGIN}${endpoint}`, {
      method,
      credentials: "include",
      headers: {
        accept: "application/json, text/plain, */*",
        ...(payload ? { "content-type": "application/json" } : {})
      },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal
    });
    let body = null;
    try {
      body = await res.json();
    } catch (_) {}
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, body: null, error: String(err?.message ?? err) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Jalankan jalur langsung bila diizinkan oleh mode.
 * - Jika `forceDirect === false`: mengembalikan `null` bila gagal agar pemanggil dapat memakai jalur tab.
 * - Jika `forceDirect === true` (mode full backend tanpa tab): tidak pernah diblokir oleh `mode === "tab"`
 *   dan mengembalikan objek error asli (tidak mengembalikan `null` yang menutupi penyebab error).
 */
export async function tryDirect(endpoint, options = {}) {
  const { forceDirect = false, ...reqOpts } = options || {};
  const mode = await getApiMode();
  if (mode === "tab" && !forceDirect) return null;
  try {
    const res = await withTimeout(directRequest(endpoint, reqOpts), REQUEST_TIMEOUT_MS, endpoint);
    if (!res) {
      return forceDirect ? { ok: false, status: 0, body: null, error: "Respons backend kosong" } : null;
    }
    if (res.status === 0) {
      console.warn(`[apiClient] jalur langsung gagal ${endpoint}: ${res.error || "tanpa status"}`);
      return forceDirect ? res : null;
    }
    return res;
  } catch (err) {
    const errMsg = String(err?.message ?? err);
    console.warn(`[apiClient] jalur langsung error ${endpoint}: ${errMsg}`);
    return forceDirect ? { ok: false, status: 0, body: null, error: errMsg } : null;
  }
}

export { SSI_ORIGIN };
