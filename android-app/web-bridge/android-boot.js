/**
 * android-boot.js
 * Memastikan seluruh listener background ENCO terdaftar terlebih dahulu
 * sebelum UI popup.js berjalan di dalam WebView Android, sambil menampilkan
 * splash screen loading awal yang halus.
 */
const SPLASH_MIN_MS = 1200;
const bootStartMs = Date.now();

function hideAndroidSplash() {
  const el = document.getElementById("enco-android-splash");
  if (!el) return;
  const elapsed = Date.now() - bootStartMs;
  const wait = Math.max(0, SPLASH_MIN_MS - elapsed);
  setTimeout(() => {
    el.classList.add("enco-splash--hide");
    setTimeout(() => el.remove(), 420);
  }, wait);
}

async function bootEncoAndroid() {
  try {
    // Pastikan mode API selalu direct-first di Android (tidak ada tab browser)
    await chrome.storage.local.set({
      asik_api_mode: "auto",
      asik_login_no_tab: true
    }).catch(() => {});

    // 1. Muat background worker logic di konteks yang sama
    await import("./src/background.js");
  } catch (err) {
    console.error("[ENCO Android Boot] background.js warning:", err);
  }

  try {
    // 2. Muat UI utama ENCO
    await import("./src/popup.js");
    // 3. Pasang Adapter Material Design 3 APK
    await import("./android-m3.js");
    if (typeof window.__initEncoAndroidM3 === "function") {
      await window.__initEncoAndroidM3();
    }
  } catch (err) {
    console.error("[ENCO Android Boot] popup.js error:", err);
  } finally {
    hideAndroidSplash();
  }
}

bootEncoAndroid();
