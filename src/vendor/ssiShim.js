/**
 * Shim untuk modul kripto milik web ASIK yang di-vendor.
 *
 * Modul aslinya mengandalkan 4 hal dari runtime Nuxt: `useRuntimeConfig`,
 * `useCookie`, `$fetch`, dan `createError`, plus isValidasi zod. Semua
 * digantikan implementasi kecil di sini supaya bisa jalan di dokumen
 * offscreen ekstensi (tanpa halaman ASIK dan tanpa injeksi tab).
 */

export const SSI_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";

/** Map nama cookie -> nilai (diisi oleh halaman offscreen sebelum request). */
const cookieStore = new Map();
/** Config runtime minimal; cpid dipakai sebagai prefiks nama cookie kunci. */
let runtimeConfig = { public: { clientEncryptDecrypt: "true", cpid: "" } };
/**
 * Pengambil cookie segar. Server menaruh kunci HPKE lewat `Set-Cookie` pada
 * `/api/crypto-key`, sedangkan dokumen offscreen tidak bisa membaca
 * `document.cookie` milik situs — jadi map harus disegarkan dari luar.
 */
let cookieRefresher = null;

export function setCookieRefresher(fn) {
  cookieRefresher = typeof fn === "function" ? fn : null;
}

/**
 * Merge cookie ke map tanpa menghapus cookie kunci (`*_ctk`) yang sudah valid,
 * sehingga beberapa worker paralel di dokumen offscreen tidak saling menghapus
 * kunci HPKE saat berjalan bersamaan.
 */
export function setCookies(list, { replace = false } = {}) {
  if (replace) cookieStore.clear();
  for (const cookie of list || []) {
    if (!cookie || !cookie.name) continue;
    let value = cookie.value ?? "";
    try {
      value = decodeURIComponent(value);
    } catch (_) {}
    if (value !== "" || !cookieStore.has(cookie.name)) {
      cookieStore.set(cookie.name, value);
    }
  }
}

export function setRuntimeConfig(config) {
  // Mutasi in-place agar referensi `const r = Wt()` yang sudah disimpan
  // oleh modul ssiCryptoCore langsung melihat `cpid` terbaru.
  runtimeConfig.public.clientEncryptDecrypt = "true";
  const nextCpid = String(config?.cpid ?? "").trim();
  if (nextCpid) {
    runtimeConfig.public.cpid = nextCpid;
  }
}

/** Prefiks cookie kunci diambil dari nama cookie `*_ctk`. */
export function detectCpid(list) {
  for (const cookie of list || []) {
    const name = String(cookie?.name || "");
    if (name.endsWith("_ctk") && name.length > 4) return name.slice(0, -4);
  }
  return "";
}

/* ── Shim API Nuxt ──────────────────────────────────────────────────────── */

/** `useRuntimeConfig()` */
export function Wt() {
  return runtimeConfig;
}

/** `useCookie(name)` — sinkron, membaca dari map yang sudah disiapkan. */
export function mr(name) {
  return { value: cookieStore.get(String(name)) };
}

/** Parser JSON respons (dipakai setelah dekripsi). */
export function mt(value) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return value;
  }
}

/** Validator bentuk `{csk, spk}` pengganti zod. */
export function Pr(shape) {
  const keys = Object.keys(shape || {});
  return {
    isValid(value) {
      if (!value || typeof value !== "object") return false;
      for (const key of keys) {
        if (typeof value[key] !== "string" || value[key].length === 0) return false;
      }
      return true;
    }
  };
}

export function Pt() {
  return {
    required() {
      return this;
    }
  };
}

/** Helper impor dinamis (Vite). Di browser cukup jalankan thunk-nya. */
export function Vt(thunk) {
  return thunk();
}

export function createError(options = {}) {
  const err = new Error(options.message || options.statusMessage || "Request gagal");
  err.statusCode = options.statusCode;
  err.data = { data: { code: options.statusCode } };
  return err;
}

/** Single-flight lock untuk `/api/crypto-key` agar worker paralel tidak saling menimpa kunci. */
let inflightCryptoKey = null;

/** `$fetch` minimal dengan origin absolut, credentials, dan AbortController timeout. */
export async function $fetch(path, options = {}) {
  const url = String(path).startsWith("http") ? String(path) : `${SSI_ORIGIN}${path}`;
  const isCryptoKey = url.includes("/api/crypto-key");

  if (isCryptoKey && inflightCryptoKey) {
    return await inflightCryptoKey;
  }

  const runFetch = async () => {
    const rawBody = options.body;
    const body =
      rawBody && typeof rawBody === "object" && !(rawBody instanceof URLSearchParams)
        ? JSON.stringify(rawBody)
        : rawBody;
    const timeoutMs = Math.max(5000, Number(options.timeout) || 25000);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    let res;
    try {
      res = await fetch(url, {
        method: options.method || "GET",
        headers: {
          Accept: "application/json, text/plain, */*",
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(options.headers || {})
        },
        body,
        credentials: "include",
        cache: "no-store",
        signal: ctrl.signal
      });
    } catch (fetchErr) {
      if (fetchErr?.name === "AbortError") {
        const err = createError({
          message: `Timeout koneksi ke server ASIK (${Math.round(timeoutMs / 1000)} dtk) pada ${path}`,
          statusCode: 408
        });
        err.status = 408;
        throw err;
      }
      const err = createError({
        message: `Gagal terhubung ke server ASIK (${path}): ${fetchErr?.message || String(fetchErr)}`,
        statusCode: 0
      });
      err.status = 0;
      throw err;
    } finally {
      clearTimeout(timer);
    }

    let data = null;
    try {
      data = await res.json();
    } catch (_) {}

    // Kunci baru dikirim server sebagai `Set-Cookie`; salin ulang ke map
    // dan perbarui `cpid` bila sebelumnya kosong (kasus 0-tab cold start).
    if (cookieRefresher && isCryptoKey) {
      try {
        const fresh = await cookieRefresher();
        if (Array.isArray(fresh) && fresh.length) {
          setCookies(fresh);
          const detected = detectCpid(fresh);
          if (detected) setRuntimeConfig({ cpid: detected });
        }
      } catch (_) {}
    }

    if (!res.ok) {
      const serverMsg = data?.message || data?.data?.message || data?.error || res.statusText || `HTTP ${res.status}`;
      const err = createError({ message: serverMsg, statusCode: res.status });
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  if (isCryptoKey) {
    inflightCryptoKey = runFetch().finally(() => {
      inflightCryptoKey = null;
    });
    return await inflightCryptoKey;
  }

  return await runFetch();
}

/* Modul milik situs memanggil `$fetch` sebagai global (Nuxt). */
if (typeof globalThis.$fetch !== "function") globalThis.$fetch = $fetch;

/* Alias nama ekspor agar jalur modul situs bisa ditukar tanpa mengubah kode. */
export const a = Wt;
export const bw = Vt;
export const bx = mt;
export { mr as u };
export const aS = createError;

/* `useCrypto()` dari modul inti. Re-export agar siklus impor tertunda. */
export { u as useCrypto } from "./ssiCryptoCore.js";
