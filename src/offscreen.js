/**
 * Dokumen offscreen: menjalankan enkripsi/dekripsi HPKE milik situs ASIK
 * tanpa perlu membuka tab ASIK.
 *
 * Modul kripto situs sudah di-vendor (src/vendor) dan dijalankan dengan shim
 * kecil, bukan runtime Nuxt. Dokumen ini hanya menerima satu jenis pesan.
 */

import { setCookies, setRuntimeConfig, setCookieRefresher } from "./vendor/ssiShim.js";
import { u as useFetchSsi } from "./vendor/ssiFetchCore.js";

const SSI_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";

/**
 * Baca ulang cookie situs lewat service worker background.
 * Dokumen offscreen MV3 tidak memiliki akses langsung ke `chrome.cookies`.
 */
async function readSiteCookies() {
  try {
    const reply = await chrome.runtime.sendMessage({
      target: "background",
      type: "SSI_READ_COOKIES"
    });
    return Array.isArray(reply?.cookies) ? reply.cookies : [];
  } catch (_) {
    return [];
  }
}

setCookieRefresher(readSiteCookies);

async function handleFetch(msg) {
  const cookieList = Array.isArray(msg.cookies) ? msg.cookies : [];
  setCookies(cookieList);

  // Prefiks nama cookie kunci (`<cpid>_ctk`). Hanya perbarui bila tersedia
  // agar worker paralel tidak menimpa `cpid` yang sudah valid menjadi kosong.
  const ctk = cookieList.find(c => String(c?.name || "").endsWith("_ctk"));
  const cpid = ctk ? String(ctk.name).slice(0, -4) : "";
  if (cpid) setRuntimeConfig({ cpid });

  try {
    if (msg.user) localStorage.setItem("user_eksternal", JSON.stringify(msg.user));
  } catch (_) {}

  const api = useFetchSsi();
  if (typeof api?.postFetch !== "function") {
    return { ok: false, status: 0, error: "Modul kripto SSI (postFetch) tidak tersedia di offscreen" };
  }

  try {
    const data = await api.postFetch(msg.path, msg.payload ?? {}, { timeout: 25000 });
    const status = Number(data?.statusCode ?? 200);
    return { ok: status >= 200 && status < 300, status, body: data };
  } catch (err) {
    const errData = err?.data ?? err?.response?._data ?? null;
    const status = Number(
      errData?.statusCode ?? err?.statusCode ?? err?.status ?? err?.response?.status ?? 0
    );
    const rawMsg = errData?.message || errData?.data?.message || String(err?.message ?? err);
    const clearError =
      status === 503 && /menyiapkan data|kunci hpke/i.test(rawMsg)
        ? "Kunci enkripsi SSI (HPKE / cookie _ctk) tidak tersedia dari server ASIK. Coba login ulang ASIK."
        : rawMsg || `Gagal memanggil ${msg.path} (HTTP ${status})`;
    return {
      ok: false,
      status,
      body: errData,
      error: clearError
    };
  }
}

let keepAliveTimer = null;

function setKeepAlive(enabled) {
  if (enabled) {
    if (keepAliveTimer) return;
    keepAliveTimer = setInterval(() => {
      chrome.runtime.sendMessage({ target: "background", type: "KEEP_ALIVE_PING" }).catch(() => {});
    }, 20000);
  } else if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen") return;
  if (msg?.type === "SSI_OFFSCREEN_PING") {
    sendResponse({ ok: true, ready: true });
    return;
  }
  if (msg?.type === "SSI_KEEP_ALIVE") {
    setKeepAlive(Boolean(msg.enabled));
    sendResponse({ ok: true, active: Boolean(keepAliveTimer) });
    return;
  }
  if (msg?.type !== "SSI_OFFSCREEN_FETCH") return;
  handleFetch(msg).then(sendResponse, err =>
    sendResponse({ ok: false, status: 0, error: String(err?.message ?? err) })
  );
  return true;
});

// Tandai siap agar pemanggil tidak berlomba dengan pemuatan modul.
chrome.runtime.sendMessage({ target: "background", type: "SSI_OFFSCREEN_READY" }).catch(() => {});
