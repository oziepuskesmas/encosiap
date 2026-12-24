/**
 * android-m3.js
 * Platform UI Adapter untuk ENCO Android APK:
 * - Splash/Loading screen: sesuai desain terkunci
 * - Login screen (#enco-portal-screen): Soft Elevated Minimalist + Dual Theme toggle
 * - Menu Utama & seluruh layar proses (#main-screen): mengikuti penempatan & alur asli Chrome Extension,
 *   dengan dukungan Dual Theme (Terang Teal & Gelap Ekstensi) dan pembersihan inline style gelap pada mode terang.
 */
(function () {
  const THEME_STORAGE_KEY = "enco_apk_theme";
  const CHECKMARK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const MOON_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>';
  const SUN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>';
  const GEAR_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  const BELL_SVG = '<svg class="m3-bell-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';

  function normalizeTheme(val) {
    return String(val || "").toLowerCase() === "light" ? "light" : "dark";
  }

  function applyTheme(themeInput, persist = true) {
    const theme = normalizeTheme(themeInput);
    const m3Attr = theme === "dark" ? "Dark" : "Light";
    document.documentElement.setAttribute("data-m3-theme", m3Attr);
    document.documentElement.dataset.theme = theme;

    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.name = "theme-color";
      document.head.appendChild(metaTheme);
    }
    metaTheme.content = theme === "dark" ? "#090D16" : "#F5FBF8";

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch (_) {}
      try {
        window.chrome?.storage?.local?.set({ [THEME_STORAGE_KEY]: theme }).catch(() => {});
      } catch (_) {}
    }

    syncThemeSegmentedButtons(theme);
    syncLoginThemeButton(theme);
    syncHeaderThemeButton(theme);
    return theme;
  }

  function syncThemeSegmentedButtons(activeTheme) {
    const lightBtn = document.getElementById("m3-theme-btn-light");
    const darkBtn = document.getElementById("m3-theme-btn-dark");
    if (!lightBtn || !darkBtn) return;

    const isDark = activeTheme === "dark";
    lightBtn.classList.toggle("is-active", !isDark);
    darkBtn.classList.toggle("is-active", isDark);
    lightBtn.setAttribute("aria-pressed", String(!isDark));
    darkBtn.setAttribute("aria-pressed", String(isDark));

    lightBtn.innerHTML = `${!isDark ? CHECKMARK_SVG : ""}<span>Terang</span>`;
    darkBtn.innerHTML = `${isDark ? CHECKMARK_SVG : ""}<span>Gelap (Ekstensi)</span>`;
  }

  function syncLoginThemeButton(activeTheme) {
    const btn = document.getElementById("m3-login-theme-btn");
    if (!btn) return;
    const isDark = activeTheme === "dark";
    btn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    btn.title = isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap";
  }

  function syncHeaderThemeButton(activeTheme) {
    const btn = document.getElementById("m3-header-theme-btn");
    if (!btn) return;
    const isDark = activeTheme === "dark";
    btn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
  }

  window.__encoGetApkTheme = function () {
    try {
      return normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY) || "dark");
    } catch (_) {
      return "dark";
    }
  };
  window.__encoSetApkTheme = applyTheme;

  /* ── 1. Soft Elevated Login Screen (Kept Unchanged as Requested) ────────── */
  function setupModernLogin() {
    const portal = document.getElementById("enco-portal-screen");
    if (!portal || portal.dataset.m3LoginBuilt === "1") return;
    portal.dataset.m3LoginBuilt = "1";

    const orbs = document.createElement("div");
    orbs.className = "m3-login-bg-shapes";
    orbs.setAttribute("aria-hidden", "true");
    orbs.innerHTML = `
      <span class="m3-login-orb m3-login-orb--tl"></span>
      <span class="m3-login-orb m3-login-orb--mr"></span>
      <span class="m3-login-orb m3-login-orb--bl"></span>
      <span class="m3-login-orb m3-login-orb--br"></span>
    `;
    portal.prepend(orbs);

    const themeBtn = document.createElement("button");
    themeBtn.id = "m3-login-theme-btn";
    themeBtn.className = "m3-login-theme-btn";
    themeBtn.type = "button";
    themeBtn.setAttribute("aria-label", "Ganti Tema Warna");
    themeBtn.addEventListener("click", () => {
      const next = window.__encoGetApkTheme() === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });
    portal.appendChild(themeBtn);
    syncLoginThemeButton(window.__encoGetApkTheme());

    const container = portal.querySelector(".enco-login-container");
    const brandHeader = container?.firstElementChild;
    if (brandHeader) {
      brandHeader.classList.add("m3-login-hero");
      brandHeader.innerHTML = `
        <div class="m3-login-hero__squircle">
          <img src="icons/icon128.png" alt="ENCO" class="m3-login-hero__icon" />
        </div>
        <h1 class="m3-login-hero__title">Masuk ke ENCO</h1>
        <p class="m3-login-hero__subtitle">Entry CKG &amp; ASIK Otomatis</p>
      `;
    }

    const submitBtn = document.getElementById("btn-enco-web-submit");
    const form = document.getElementById("enco-web-login-form");
    const rememberWrap = document.getElementById("enco-web-remember-wrap");
    const registerBlock = form?.lastElementChild;
    if (form && rememberWrap && registerBlock && submitBtn) {
      const row = document.createElement("div");
      row.className = "m3-login-options-row";
      row.appendChild(rememberWrap);
      const regLink = registerBlock.querySelector("a");
      if (regLink) {
        regLink.className = "m3-login-register-link";
        regLink.textContent = "Daftar Akun?";
        row.appendChild(regLink);
        registerBlock.style.display = "none";
      }
      form.insertBefore(row, submitBtn);
    }
  }

  /* ── 2. Compact Gear (Pengaturan) + Theme Toggle in Extension Header ─────── */
  function setupExtensionHeaderThemeToggle() {
    const actions = document.querySelector(".popup__header .header-actions");
    if (!actions || document.getElementById("m3-header-theme-btn")) return;

    const themeBtn = document.createElement("button");
    themeBtn.id = "m3-header-theme-btn";
    themeBtn.className = "m3-header-theme-btn";
    themeBtn.type = "button";
    themeBtn.title = "Ganti Mode Terang / Gelap";
    themeBtn.setAttribute("aria-label", "Ganti Tema Warna");
    themeBtn.addEventListener("click", () => {
      const next = window.__encoGetApkTheme() === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });

    const gearBtn = document.createElement("button");
    gearBtn.id = "m3-header-settings-btn";
    gearBtn.className = "m3-header-settings-btn";
    gearBtn.type = "button";
    gearBtn.title = "Pengaturan";
    gearBtn.setAttribute("aria-label", "Pengaturan");
    gearBtn.innerHTML = GEAR_SVG;
    gearBtn.addEventListener("click", () => {
      document.querySelector('.metro-tile[data-tab="pengaturan"]')?.click();
    });

    const notifBtn = document.createElement("button");
    notifBtn.id = "m3-header-notif-btn";
    notifBtn.className = "m3-header-notif-btn";
    notifBtn.type = "button";
    notifBtn.title = "Notifikasi & Pengumuman";
    notifBtn.setAttribute("aria-label", "Notifikasi dan Pengumuman");
    notifBtn.innerHTML = `${BELL_SVG}<span id="m3-notif-badge" class="m3-notif-badge" hidden>0</span>`;
    notifBtn.addEventListener("click", () => {
      window.__encoOpenNotificationsModal?.();
    });

    // Order in header-actions on Menu Utama: [Gear Pengaturan] [Dark/Light Toggle] [Lonceng Notifikasi]
    actions.prepend(notifBtn);
    actions.prepend(themeBtn);
    actions.prepend(gearBtn);
    syncHeaderThemeButton(window.__encoGetApkTheme());
    window.__encoSyncNotifBell?.();

    // Pindahkan tombol Laporan Status & Log Riwayat ke bar subpage agar tidak tampil di Menu Utama,
    // tetapi tampil di semua menu lain.
    const subpageBar = document.getElementById("subpage-bar");
    const reportBtn = document.getElementById("btn-toggle-report");
    const historyBtn = document.getElementById("btn-toggle-history");
    if (subpageBar && reportBtn && historyBtn && !document.getElementById("m3-subpage-actions")) {
      const subActions = document.createElement("div");
      subActions.id = "m3-subpage-actions";
      subActions.className = "m3-subpage-actions";
      subActions.appendChild(reportBtn);
      subActions.appendChild(historyBtn);
      subpageBar.appendChild(subActions);
    }
  }

  /* ── 3. Dual Theme Segmented Control inside Pengaturan ───────────────────── */
  function setupPengaturanThemeCard() {
    const tabPengaturan = document.getElementById("tab-pengaturan");
    if (!tabPengaturan || document.getElementById("m3-theme-card")) return;

    const card = document.createElement("div");
    card.id = "m3-theme-card";
    card.className = "m3-theme-card";
    card.innerHTML = `
      <div class="m3-theme-card__head">
        <span class="m3-theme-card__title">Tampilan Aplikasi</span>
        <span class="m3-theme-card__desc">Pilih tema terang klinis atau gelap ekstensi</span>
      </div>
      <div class="m3-segmented" role="group" aria-label="Pilih Tema Aplikasi">
        <button type="button" id="m3-theme-btn-light" class="m3-segmented__btn"></button>
        <button type="button" id="m3-theme-btn-dark" class="m3-segmented__btn"></button>
      </div>
    `;
    tabPengaturan.prepend(card);

    document.getElementById("m3-theme-btn-light")?.addEventListener("click", () => applyTheme("light", true));
    document.getElementById("m3-theme-btn-dark")?.addEventListener("click", () => applyTheme("dark", true));

    syncThemeSegmentedButtons(window.__encoGetApkTheme());
  }

  /* ── 4. Subpage Observer ─────────────────────────────────────────────────── */
  function setupSubpageObserver() {
    const subpageBar = document.getElementById("subpage-bar");
    const syncSubpageClass = () => {
      const inSubpage = Boolean(subpageBar && !subpageBar.hidden);
      document.documentElement.classList.toggle("m3-in-subpage", inSubpage);
      document.documentElement.classList.toggle("m3-on-home", !inSubpage);
    };
    syncSubpageClass();
    if (subpageBar) {
      new MutationObserver(syncSubpageClass).observe(subpageBar, {
        attributes: true,
        attributeFilter: ["hidden"]
      });
    }
  }

  /* ── 5. Clean Inline !important Overrides Inside Dynamic Tabs ───────────── */
  function setupInlineImportantCleaner() {
    const TARGET_IDS = [
      "#dl-btn-pick-excel",
      "#dl-btn-fetch-bankot",
      "#dl-btn-toggle-setup",
      "#dl-btn-download-template",
      "#tl-btn-upload-excel",
      "#tl-btn-download-template",
      "#tl-btn-scan",
      "#btn-refresh-config",
      "#dl-btn-start",
      "#tl-btn-start",
      "#rd-btn-process"
    ];
    const clean = () => {
      TARGET_IDS.forEach((sel) => {
        const el = document.querySelector(sel);
        if (!el || el.dataset.m3Clean === "1") return;
        el.dataset.m3Clean = "1";
        el.style.removeProperty("color");
        el.style.removeProperty("background");
        el.style.removeProperty("background-color");
        el.style.removeProperty("border-color");
      });
    };
    clean();
    const body = document.querySelector(".popup__body");
    if (body) {
      new MutationObserver(clean).observe(body, { childList: true, subtree: true });
    }
  }

  /* ── 5b. Hide Desktop/Extension-only controls in Login ASIK modal ───────── */
  function setupAndroidAsikModalCleanup() {
    const noTabInput = document.getElementById("asik-login-no-tab");
    const noTabLabel = noTabInput?.closest("label");
    if (noTabLabel) noTabLabel.style.display = "none";

    const apiModeSelect = document.getElementById("asik-api-mode");
    const apiModeLabel = apiModeSelect?.closest("label");
    if (apiModeLabel) apiModeLabel.style.display = "none";

    const manualLink = document.getElementById("asik-login-manual-link");
    if (manualLink) {
      manualLink.style.display = "none";
      if (manualLink.parentElement) {
        manualLink.parentElement.style.justifyContent = "flex-end";
      }
    }

    const selfTestBtn = document.getElementById("asik-api-selftest");
    if (selfTestBtn) selfTestBtn.style.display = "none";

    const asikLogoutBtn = document.getElementById("asik-login-logout");
    if (asikLogoutBtn) asikLogoutBtn.style.display = "none";
  }

  /* ── 6. Initialize Adapter ───────────────────────────────────────────────── */
  async function initM3Adapter() {
    let savedTheme = window.__encoGetApkTheme();
    try {
      const stored = await window.chrome?.storage?.local?.get?.([THEME_STORAGE_KEY]);
      if (stored && stored[THEME_STORAGE_KEY]) {
        savedTheme = normalizeTheme(stored[THEME_STORAGE_KEY]);
      }
    } catch (_) {}

    applyTheme(savedTheme, false);
    setupModernLogin();
    setupAndroidAsikModalCleanup();
    setupExtensionHeaderThemeToggle();
    setupPengaturanThemeCard();
    setupSubpageObserver();
    setupInlineImportantCleaner();
  }

  window.__initEncoAndroidM3 = initM3Adapter;
})();
