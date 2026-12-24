/**
 * desktop-boot.js
 * Memuat background.js terlebih dahulu agar semua listener antrean siap,
 * lalu memuat UI popup.js di jendela aplikasi Windows ENCO Desktop.
 */
const SPLASH_MIN_MS = 900;
const bootStartMs = Date.now();

function hideDesktopSplash() {
  const el = document.getElementById("enco-desktop-splash");
  if (!el) return;
  const elapsed = Date.now() - bootStartMs;
  const wait = Math.max(0, SPLASH_MIN_MS - elapsed);
  setTimeout(() => {
    el.classList.add("enco-splash--hide");
    setTimeout(() => el.remove(), 380);
  }, wait);
}

async function bootEncoDesktop() {
  try {
    await chrome.storage.local.set({
      asik_api_mode: "auto",
      asik_login_no_tab: true
    }).catch(() => {});

    await import("./src/background.js");
  } catch (err) {
    console.error("[ENCO Desktop Boot] background.js warning:", err);
  }

  try {
    await import("./src/popup.js");
    if (typeof window.__initEncoDesktopShell === "function") {
      window.__initEncoDesktopShell();
    }
  } catch (err) {
    console.error("[ENCO Desktop Boot] popup.js error:", err);
  } finally {
    hideDesktopSplash();
  }
}

bootEncoDesktop();
