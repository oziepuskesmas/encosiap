/**
 * desktop-shell.js
 * Membangun shell antarmuka Desktop Windows (Landscape + Persistent Left Sidebar +
 * Frameless Custom Titlebar + 2-Column Split Login + Dark/Light Mode + Split Workspace)
 * di atas DOM ENCO yang ada, tanpa mengubah logika inti ekstensi atau Android APK.
 */
(function () {
  if (window.__ENCO_DESKTOP_SHELL_DEFINED__) return;
  window.__ENCO_DESKTOP_SHELL_DEFINED__ = true;

  const THEME_KEY = "enco_desktop_theme";
  const SIDEBAR_KEY = "enco_desktop_sidebar_collapsed";

  const NAV_GROUPS = [
    {
      label: "MENU UTAMA",
      items: [
        {
          id: "home",
          label: "Beranda",
          subtitle: "Ringkasan & akses cepat modul otomasi ENCO",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6.5h5V21"/></svg>`
        },
        {
          id: "daftar-layani",
          label: "One-Stop CKG",
          subtitle: "Daftar & selesaikan pelayanan CKG sekaligus",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="14 17 18 21 23 16"/></svg>`
        },
        {
          id: "scan-hasil",
          label: "Scan Hasil Valid",
          subtitle: "Tarik hasil valid ASIK & sinkron ke Portal ENCO",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><polyline points="8 12 11 15 16 9"/></svg>`
        },
        {
          id: "tatalaksana-lanjutan",
          label: "Tatalaksana",
          subtitle: "Otomasi pengisian Tatalaksana Lanjutan (BETA)",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`
        },
        {
          id: "pelayanan-instan",
          label: "Pasien",
          subtitle: "Pelayanan instan daftar pasien aktif ASIK",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`
        },
        {
          id: "pendaftaran",
          label: "Pendaftaran",
          subtitle: "Entry pendaftaran pasien CKG Umum & Sekolah",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
        },
        {
          id: "otomasi",
          label: "Pelayanan",
          subtitle: "Otomasi pengisian formulir skrining utama",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
        }
      ]
    },
    {
      label: "UTILITAS",
      items: [
        {
          id: "rapihkan-data",
          label: "Rapihkan Data",
          subtitle: "Susun, bersihkan & pisahkan data Excel per usia",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><polyline points="15 17 17 19 21 15"/></svg>`
        },
        {
          id: "pengaturan",
          label: "Pengaturan",
          subtitle: "Konfigurasi jeda, paralel, AI & info aplikasi",
          icon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
        }
      ]
    }
  ];

  const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);
  const NAV_BY_ID = Object.fromEntries(FLAT_NAV.map((item) => [item.id, item]));

  const ICON_SUN = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const ICON_MOON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const ICON_MAX = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`;
  const ICON_RESTORE = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/></svg>`;

  function getSavedTheme() {
    try {
      const t = localStorage.getItem(THEME_KEY);
      return t === "light" ? "light" : "dark";
    } catch (_) {
      return "dark";
    }
  }

  function applyTheme(theme) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = resolved;
    document.documentElement.setAttribute("data-m3-theme", resolved);
    try {
      localStorage.setItem(THEME_KEY, resolved);
    } catch (_) {}

    const btn = document.getElementById("dsk-btn-theme");
    if (btn) {
      btn.innerHTML = resolved === "dark" ? ICON_SUN : ICON_MOON;
      btn.title = resolved === "dark" ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap";
      btn.setAttribute("aria-label", btn.title);
    }
  }

  function toggleTheme() {
    const cur = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    applyTheme(cur === "dark" ? "light" : "dark");
  }

  function buildTitlebar() {
    if (document.getElementById("enco-win-titlebar")) return;
    const bridge = window.encoDesktop || null;

    const bar = document.createElement("header");
    bar.id = "enco-win-titlebar";
    bar.className = "dsk-titlebar";
    bar.innerHTML = `
      <div class="dsk-titlebar__left">
        <img src="icons/icon48.png" alt="ENCO" class="dsk-titlebar__logo" />
        <span class="dsk-titlebar__name">ENCO Desktop</span>
        <span id="dsk-titlebar-version" class="dsk-titlebar__ver">v1.2.0</span>
        <span id="dsk-titlebar-running" class="dsk-titlebar__running" hidden>
          <span class="dsk-live-dot"></span>
          <span>Otomasi Aktif</span>
        </span>
      </div>
      <div class="dsk-titlebar__drag-spacer" id="dsk-titlebar-drag"></div>
      <div class="dsk-titlebar__right">
        <button id="m3-header-notif-btn" type="button" class="dsk-tb-icon-btn dsk-notif-btn" title="Notifikasi &amp; Pengumuman" aria-label="Notifikasi &amp; Pengumuman">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          <span id="m3-notif-badge" class="dsk-notif-badge" hidden>0</span>
        </button>
        <button id="dsk-btn-theme" type="button" class="dsk-tb-icon-btn" title="Ganti ke Mode Terang" aria-label="Ganti Tema">${ICON_SUN}</button>
        <button id="dsk-btn-tray" type="button" class="dsk-tb-icon-btn" title="Sembunyikan ke System Tray (Jalan di Background)" aria-label="Sembunyikan ke System Tray">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"/>
            <line x1="5" y1="19" x2="19" y2="19"/>
          </svg>
        </button>
        <span class="dsk-tb-divider" aria-hidden="true"></span>
        <button id="dsk-btn-min" type="button" class="dsk-win-btn" title="Perkecil" aria-label="Perkecil">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
        <button id="dsk-btn-max" type="button" class="dsk-win-btn" title="Perbesar" aria-label="Perbesar">${ICON_MAX}</button>
        <button id="dsk-btn-close" type="button" class="dsk-win-btn dsk-win-btn--close" title="Tutup" aria-label="Tutup">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
        </button>
      </div>
    `;

    document.body.insertBefore(bar, document.body.firstChild);

    bar.querySelector("#m3-header-notif-btn")?.addEventListener("click", () => {
      if (typeof window.__encoOpenNotificationsModal === "function") {
        window.__encoOpenNotificationsModal();
      }
    });
    bar.querySelector("#dsk-btn-theme")?.addEventListener("click", toggleTheme);
    bar.querySelector("#dsk-btn-tray")?.addEventListener("click", () => bridge?.windowHideToTray?.());
    bar.querySelector("#dsk-btn-min")?.addEventListener("click", () => bridge?.windowMinimize?.());

    const maxBtn = bar.querySelector("#dsk-btn-max");
    const syncMaxIcon = (isMax) => {
      if (!maxBtn) return;
      maxBtn.innerHTML = isMax ? ICON_RESTORE : ICON_MAX;
      maxBtn.title = isMax ? "Kembalikan Ukuran" : "Perbesar";
    };
    maxBtn?.addEventListener("click", async () => {
      const res = await bridge?.windowToggleMaximize?.();
      if (res && typeof res.maximized === "boolean") syncMaxIcon(res.maximized);
    });
    bar.querySelector("#dsk-titlebar-drag")?.addEventListener("dblclick", async () => {
      const res = await bridge?.windowToggleMaximize?.();
      if (res && typeof res.maximized === "boolean") syncMaxIcon(res.maximized);
    });
    bar.querySelector("#dsk-btn-close")?.addEventListener("click", () => bridge?.windowClose?.());

    bridge?.windowIsMaximized?.().then((res) => {
      if (res && typeof res.maximized === "boolean") syncMaxIcon(res.maximized);
    }).catch(() => {});
    bridge?.onWindowMaximizedChange?.((isMax) => syncMaxIcon(Boolean(isMax)));

    bridge?.getAppInfo?.().then((info) => {
      const verEl = document.getElementById("dsk-titlebar-version");
      if (verEl && info?.version) verEl.textContent = `v${info.version}`;
      const devEl = document.getElementById("dsk-login-device-name");
      if (devEl && info?.deviceName) devEl.textContent = info.deviceName;
    }).catch(() => {});
  }

  function enhanceLoginSplit() {
    const portal = document.getElementById("enco-portal-screen");
    if (!portal || portal.querySelector(".dsk-login-shell")) return;
    const container = portal.querySelector(".enco-login-container");
    if (!container) return;

    const shell = document.createElement("div");
    shell.className = "dsk-login-shell";

    const showcase = document.createElement("aside");
    showcase.className = "dsk-login-showcase";
    showcase.innerHTML = `
      <div class="dsk-login-showcase__top">
        <div class="dsk-login-brand-pill">
          <img src="icons/icon128.png" alt="ENCO" class="dsk-login-brand-pill__img" />
          <div>
            <div class="dsk-login-brand-pill__name">ENCO Desktop</div>
            <div class="dsk-login-brand-pill__tag">Aplikasi Windows Standalone</div>
          </div>
        </div>
        <h2 class="dsk-login-showcase__title">Otomasi Entry CKG &amp; ASIK Lebih Cepat di Desktop</h2>
        <p class="dsk-login-showcase__desc">
          Jalankan pendaftaran, pelayanan, scan hasil valid, dan tatalaksana langsung dari komputer Anda tanpa membuka tab browser berulang kali.
        </p>
      </div>
      <div class="dsk-login-features">
        <div class="dsk-login-feature">
          <span class="dsk-login-feature__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          </span>
          <div>
            <div class="dsk-login-feature__title">Jalur Pure API Tanpa Browser</div>
            <div class="dsk-login-feature__sub">Koneksi langsung ke layanan ASIK lebih ringan dan stabil</div>
          </div>
        </div>
        <div class="dsk-login-feature">
          <span class="dsk-login-feature__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/></svg>
          </span>
          <div>
            <div class="dsk-login-feature__title">Tetap Jalan di System Tray</div>
            <div class="dsk-login-feature__sub">Sembunyikan ke tray saat antrean entry sedang berjalan</div>
          </div>
        </div>
        <div class="dsk-login-feature">
          <span class="dsk-login-feature__icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </span>
          <div>
            <div class="dsk-login-feature__title">Sinkron Portal tokozie.web.id</div>
            <div class="dsk-login-feature__sub">Notifikasi real-time, keamanan perangkat &amp; laporan hasil</div>
          </div>
        </div>
      </div>
      <div class="dsk-login-showcase__foot">
        <span class="dsk-device-chip">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
          <span id="dsk-login-device-name">Windows Desktop</span>
        </span>
      </div>
    `;

    portal.insertBefore(shell, container);
    shell.appendChild(showcase);
    shell.appendChild(container);
  }

  function buildDesktopWorkspaceShell() {
    const popupLayout = document.getElementById("popup-layout");
    const popupEl = popupLayout?.querySelector(".popup");
    if (!popupLayout || !popupEl || document.getElementById("dsk-sidebar")) return;

    // 1. Persistent Left Sidebar
    const sidebar = document.createElement("aside");
    sidebar.id = "dsk-sidebar";
    sidebar.className = "dsk-sidebar";

    const collapsedSaved = (() => {
      try { return localStorage.getItem(SIDEBAR_KEY) === "1"; } catch (_) { return false; }
    })();
    if (collapsedSaved) sidebar.classList.add("is-collapsed");

    const navHtml = NAV_GROUPS.map((group) => {
      const itemsHtml = group.items.map((item) => `
        <button type="button" class="dsk-nav-item${item.id === "home" ? " is-active" : ""}" data-dsk-tab="${item.id}" title="${item.label}">
          <span class="dsk-nav-item__icon" aria-hidden="true">${item.icon}</span>
          <span class="dsk-nav-item__label">${item.label}</span>
          <span class="dsk-nav-item__run-dot" data-dsk-run="${item.id}" hidden title="Sedang Berjalan"></span>
        </button>
      `).join("");
      return `
        <div class="dsk-nav-group">
          <div class="dsk-nav-group__label">${group.label}</div>
          ${itemsHtml}
        </div>
      `;
    }).join("");

    sidebar.innerHTML = `
      <div class="dsk-sidebar__head">
        <div class="dsk-sidebar__brand">
          <img src="icons/icon48.png" alt="ENCO" class="dsk-sidebar__logo" />
          <div class="dsk-sidebar__brand-text">
            <span class="dsk-sidebar__brand-name">ENCO</span>
            <span class="dsk-sidebar__brand-sub">Entry CKG Otomatis</span>
          </div>
        </div>
        <button id="dsk-sidebar-toggle" type="button" class="dsk-sidebar__collapse-btn" title="Ciutkan / Lebarkan Sidebar" aria-label="Ciutkan / Lebarkan Sidebar">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <line x1="9" y1="3" x2="9" y2="21"/>
          </svg>
        </button>
      </div>
      <nav class="dsk-sidebar__nav" aria-label="Navigasi Utama">
        ${navHtml}
      </nav>
      <div class="dsk-sidebar__footer">
        <div class="dsk-profile-card">
          <div class="dsk-profile-card__avatar" id="dsk-profile-initials">EN</div>
          <div class="dsk-profile-card__meta">
            <div class="dsk-profile-card__name-row">
              <span id="dsk-profile-name" class="dsk-profile-card__name">-</span>
              <span id="dsk-profile-role" class="dsk-profile-card__role">Petugas</span>
            </div>
            <div id="dsk-profile-sub" class="dsk-profile-card__sub">Memuat akun...</div>
          </div>
          <button id="dsk-btn-logout" type="button" class="dsk-profile-card__logout" title="Keluar / Ganti Akun" aria-label="Keluar">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        </div>
      </div>
    `;

    popupLayout.insertBefore(sidebar, popupEl);

    sidebar.querySelector("#dsk-sidebar-toggle")?.addEventListener("click", () => {
      const next = !sidebar.classList.contains("is-collapsed");
      sidebar.classList.toggle("is-collapsed", next);
      try { localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0"); } catch (_) {}
    });

    sidebar.querySelector("#dsk-btn-logout")?.addEventListener("click", () => {
      document.getElementById("btn-enco-logout-trigger")?.click();
    });

    // Click any sidebar tab -> delegate directly to native popup.js controls
    sidebar.querySelectorAll("[data-dsk-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-dsk-tab");
        if (!target) return;
        if (target === "home") {
          document.getElementById("btn-back-to-menu")?.click();
        } else {
          const realTile = document.querySelector(`.metro-tile[data-tab="${target}"]`);
          if (realTile) realTile.click();
        }
      });
    });

    // 2. Persistent Top Workspace Bar inside .popup
    const topbar = document.createElement("div");
    topbar.id = "dsk-topbar";
    topbar.className = "dsk-topbar";
    topbar.innerHTML = `
      <div class="dsk-topbar__heading">
        <h2 id="dsk-topbar-title" class="dsk-topbar__title">Beranda</h2>
        <p id="dsk-topbar-sub" class="dsk-topbar__sub">Ringkasan &amp; akses cepat modul otomasi ENCO</p>
      </div>
      <div class="dsk-topbar__tools" id="dsk-topbar-tools"></div>
    `;

    popupEl.insertBefore(topbar, popupEl.firstChild);

    const toolsSlot = topbar.querySelector("#dsk-topbar-tools");
    const sessionHud = document.getElementById("session-heartbeat-hud");
    if (sessionHud && toolsSlot) {
      toolsSlot.appendChild(sessionHud);
    }

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "dsk-topbar__actions";
    const btnReport = document.getElementById("btn-toggle-report");
    const btnHistory = document.getElementById("btn-toggle-history");
    const btnReload = document.getElementById("btn-reload-extension");

    if (btnReport) {
      if (!btnReport.querySelector(".dsk-btn-label")) {
        const lbl = document.createElement("span");
        lbl.className = "dsk-btn-label";
        lbl.textContent = "Laporan";
        btnReport.insertBefore(lbl, btnReport.querySelector("#report-header-badge"));
      }
      actionsWrap.appendChild(btnReport);
    }
    if (btnHistory) {
      if (!btnHistory.querySelector(".dsk-btn-label")) {
        const lbl = document.createElement("span");
        lbl.className = "dsk-btn-label";
        lbl.textContent = "Riwayat";
        btnHistory.insertBefore(lbl, btnHistory.querySelector("#history-header-badge"));
      }
      actionsWrap.appendChild(btnHistory);
    }
    if (btnReload) {
      actionsWrap.appendChild(btnReload);
    }
    toolsSlot?.appendChild(actionsWrap);

    // 3. Observe active tab, running indicators, and profile info
    function syncActiveTabState() {
      let activeId = "home";
      const homeEl = document.getElementById("tab-home");
      if (homeEl && homeEl.hidden) {
        const panels = document.querySelectorAll(".popup__body > .tab-panel");
        for (const p of panels) {
          if (!p.hidden && p.id && p.id.startsWith("tab-")) {
            activeId = p.id.slice(4);
            break;
          }
        }
      }

      sidebar.querySelectorAll("[data-dsk-tab]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-dsk-tab") === activeId);
      });

      const meta = NAV_BY_ID[activeId] || { label: activeId.toUpperCase(), subtitle: "Modul otomasi ENCO Desktop" };
      const titleEl = document.getElementById("dsk-topbar-title");
      const subEl = document.getElementById("dsk-topbar-sub");
      if (titleEl) titleEl.textContent = meta.label;
      if (subEl) subEl.textContent = meta.subtitle;
    }

    function syncRunningIndicators() {
      let anyRunning = false;
      document.querySelectorAll(".metro-tile[data-tab]").forEach((tile) => {
        const id = tile.getAttribute("data-tab");
        const isRun = tile.classList.contains("metro-tile--running");
        if (isRun) anyRunning = true;
        const dot = sidebar.querySelector(`[data-dsk-run="${id}"]`);
        if (dot) dot.hidden = !isRun;
      });
      const tbRun = document.getElementById("dsk-titlebar-running");
      if (tbRun) tbRun.hidden = !anyRunning;
    }

    function syncProfileMirror() {
      const nameSrc = document.getElementById("enco-active-officer-name");
      const roleSrc = document.getElementById("enco-active-officer-role");
      const subSrc = document.getElementById("enco-active-officer-puskesmas");

      const nameVal = (nameSrc?.textContent || "-").trim();
      const roleVal = (roleSrc?.textContent || "Petugas").trim();
      const subVal = (subSrc?.textContent || "").trim();

      const nameDst = document.getElementById("dsk-profile-name");
      const roleDst = document.getElementById("dsk-profile-role");
      const subDst = document.getElementById("dsk-profile-sub");
      const initDst = document.getElementById("dsk-profile-initials");

      if (nameDst) nameDst.textContent = nameVal || "-";
      if (roleDst) roleDst.textContent = roleVal || "Petugas";
      if (subDst) subDst.textContent = subVal || "Akun Aktif";
      if (initDst) {
        const words = (nameVal || "EN").replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/).filter(Boolean);
        const initials = words.length >= 2
          ? `${words[0][0]}${words[1][0]}`
          : (words[0]?.slice(0, 2) || "EN");
        initDst.textContent = initials.toUpperCase();
      }
    }

    const bodyEl = popupEl.querySelector(".popup__body");
    if (bodyEl) {
      const tabObserver = new MutationObserver(() => {
        syncActiveTabState();
        syncRunningIndicators();
      });
      tabObserver.observe(bodyEl, {
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "class"]
      });
    }

    const officerBar = document.getElementById("enco-officer-bar");
    if (officerBar) {
      const profileObserver = new MutationObserver(syncProfileMirror);
      profileObserver.observe(officerBar, {
        subtree: true,
        childList: true,
        characterData: true
      });
    }

    syncActiveTabState();
    syncRunningIndicators();
    syncProfileMirror();
  }

  /**
   * Mengelompokkan isi .dl-panel (One-Stop CKG, Tatalaksana, Scan Hasil)
   * menjadi tata letak split 2 kolom (Kontrol Kiri + Monitor & Antrean Kanan)
   * tanpa melepas event listener maupun referensi elemen di modul tab.
   */
  function splitTwoColumnPanel(tabSelector, leftSelectors, rightSelectors) {
    const panel = document.querySelector(`${tabSelector} > .dl-panel`);
    if (!panel || panel.classList.contains("dsk-split-ready")) return;

    const leftCol = document.createElement("div");
    leftCol.className = "dsk-split-left";

    const rightCol = document.createElement("div");
    rightCol.className = "dsk-split-right";

    const moved = new Set();
    const moveMatch = (sel, dest) => {
      const el = panel.querySelector(sel);
      if (el && el.parentElement === panel && !moved.has(el)) {
        dest.appendChild(el);
        moved.add(el);
      }
    };

    for (const sel of leftSelectors) moveMatch(sel, leftCol);
    for (const sel of rightSelectors) moveMatch(sel, rightCol);

    // Pindahkan sisa child yang belum terpetakan ke kolom kanan agar tidak tercecer
    Array.from(panel.children).forEach((child) => {
      if (child === leftCol || child === rightCol) return;
      if (child.tagName === "INPUT" && child.type === "file") {
        leftCol.appendChild(child);
      } else {
        rightCol.appendChild(child);
      }
    });

    panel.appendChild(leftCol);
    panel.appendChild(rightCol);
    panel.classList.add("dsk-split-ready");
  }

  function upgradeDesktopSplitPanels() {
    splitTwoColumnPanel(
      "#tab-daftar-layani",
      [":scope > div:has(#dl-btn-toggle-setup)", "#dl-setup-section", ":scope > div:has(#dl-btn-start)", "#dl-excel-file", "#dl-history-drawer"],
      ["#dl-stats-bar", "#dl-status-msg", "#dl-filter-bar", "#dl-patient-list", "#dl-pagination"]
    );
    splitTwoColumnPanel(
      "#tab-tatalaksana-lanjutan",
      [":scope > div:has(#tl-btn-toggle-setup)", "#tl-setup-section", ":scope > div:has(#tl-btn-start)", "#tl-excel-file"],
      ["#tl-stats-bar", "#tl-progress-wrap", "#tl-status-msg", "#tl-filter-bar", "#tl-patient-list", "#tl-pagination"]
    );
    splitTwoColumnPanel(
      "#tab-scan-hasil",
      [".dl-config-card", ":scope > div:has(#sh-btn-scan)"],
      ["#sh-stats-bar", "#sh-status-msg", "#sh-search-wrap", "#sh-patient-list", "#sh-pagination"]
    );
  }

  window.__initEncoDesktopShell = function () {
    applyTheme(getSavedTheme());
    buildTitlebar();
    enhanceLoginSplit();
    buildDesktopWorkspaceShell();
    upgradeDesktopSplitPanels();
    // Sinkronkan badge lonceng segera setelah titlebar terpasang
    if (typeof window.__encoSyncNotifBell === "function") {
      try { window.__encoSyncNotifBell(); } catch (_) {}
    }
    // Re-check split panels setelah tab-tab selesai hydrate async
    setTimeout(upgradeDesktopSplitPanels, 350);
  };

  // Terapkan tema sedini mungkin sebelum DOM selesai agar tidak flicker
  applyTheme(getSavedTheme());
})();
