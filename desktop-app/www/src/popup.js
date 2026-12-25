import { getSession as getAuthSession, getUserData } from "./auth.js";
import { init as initKonfigurasi } from "./tabs/konfigurasi.js";
import { init as initPelayanan } from "./tabs/pelayanan.js";
import { init as initTools } from "./tabs/tools.js";
import { init as initPendaftaran } from "./tabs/pendaftaran.js";
import { init as initPelayananInstan } from "./tabs/pelayanan-instan.js";
import { initApiTestTab } from "./tabs/api-test.js";
import { init as initVpnProxy } from "./tabs/vpnProxy.js";
import { initDaftarLayani } from "./tabs/daftar-layani.js";
import { initTatalaksanaLanjutan } from "./tabs/tatalaksana-lanjutan.js";
import { initScanHasil } from "./tabs/scan-hasil.js";
import { initRapihkanData } from "./tabs/rapihkan-data.js";
import {
  getHistory,
  getLocalHistory,
  deleteLogEntry,
  clearHistory,
  onHistoryChange,
  getActiveLogId,
  exportHistoryData,
  importHistoryData,
  syncCloudR2History
} from "./services/historyService.js";
import { initPingMonitor } from "./services/pingService.js";
import {
  getReportData,
  exportReportToExcel,
  copyReportSummary
} from "./services/reportService.js";
import {
  fetchEncoUsers,
  loginEnco,
  getLoggedEncoUser,
  logoutEnco,
  verifyPuskesmasGate
} from "./services/encoSyncService.js";
import {
  loginEncoWeb,
  getLoggedEncoWebSession,
  refreshEncoWebEntitlement,
  logoutEncoWeb,
  fetchCkgAnnouncement
} from "./services/encoWebService.js";
import {
  fetchAsikCaptcha,
  autoFillAsikCaptcha,
  submitAsikLogin,
  isAsikSessionAlive,
  getSavedAsikCredentials,
  saveAsikCredentials,
  clearAsikCredentials,
  getAsikAutoLogin,
  setAsikAutoLogin,
  getAsikLoginMode,
  setAsikLoginMode,
  logoutAsik
} from "./services/asikLoginService.js";
import { getApiMode as getAsikApiMode, setApiMode as setAsikApiMode } from "./services/apiClient.js";
import { installEncoDialogs, encoAlert, encoConfirm, encoPrompt, encoPasswordPrompt, encoToast } from "./utils/dialog.js";
import { initGlobalDateInputs } from "./services/dateUtils.js";

async function initPopup() {
  installEncoDialogs();
  initGlobalDateInputs();
  document.getElementById("footer-version").textContent = "Tokozie";

  // Bersihkan log history lokal lama agar riwayat 100% bridged dengan ckgbankot Cloud R2
  chrome.storage.local.remove(["enco_log_history"]).catch(() => {});

  // Reset data pendaftaran & pasien yang nyangkut jika tidak ada otomasi berjalan aktif
  try {
    const { pendaftaranRunning, pelayananRunning } = await chrome.storage.local.get(["pendaftaranRunning", "pelayananRunning"]);
    if (!pendaftaranRunning) {
      await chrome.storage.session?.remove(["pendaftaranPatients", "pendaftaranQueue"]).catch(() => {});
      await chrome.storage.local?.remove(["pendaftaranPatients", "pendaftaranQueue"]).catch(() => {});
    }
    if (!pelayananRunning) {
      await chrome.storage.session?.remove(["pelayanan-instan-records"]).catch(() => {});
      await chrome.storage.local?.remove(["pelayanan-instan-records"]).catch(() => {});
    }
  } catch (err) {
    console.warn("[initPopup] reset cache nyangkut error:", err);
  }

  const mainScreen = document.getElementById("main-screen");
  const updateScreen = document.getElementById("enco-update-screen");
  const updateTitleEl = document.getElementById("enco-update-title");
  const updateDescEl = document.getElementById("enco-update-desc");
  const updateActionsEl = document.getElementById("enco-update-actions");
  const btnRecheckUpdate = document.getElementById("btn-recheck-update");
  const portalScreen = document.getElementById("enco-portal-screen");
  const loginScreen = document.getElementById("enco-login-screen");
  let isUiSessionUnlocked = false;

  function compareSemver(a, b) {
    const pa = String(a || "0").split(".").map(n => parseInt(n, 10) || 0);
    const pb = String(b || "0").split(".").map(n => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const na = pa[i] || 0;
      const nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  const ENCO_R2_UPDATE_URL = "https://apk.tokozie.web.id/apk/latest.json";
  const isAndroidApkMode = () => document.documentElement.classList.contains("enco-android-app");
  const isDesktopAppMode = () => Boolean(window.__ENCO_DESKTOP__) || document.documentElement.classList.contains("enco-desktop-app");

  function showAndroidR2UpdateModal({ localName, remoteName, remoteCode = 0, changelog, apkUrl, sha256 }) {
    return new Promise((resolve) => {
      const splashEl = document.getElementById("enco-android-splash");
      if (splashEl) {
        splashEl.classList.add("enco-splash--hide");
        setTimeout(() => splashEl.remove(), 420);
      }
      const existing = document.getElementById("enco-r2-update-overlay");
      if (existing) existing.remove();

      const overlay = document.createElement("div");
      overlay.id = "enco-r2-update-overlay";
      overlay.className = "m3-exit-overlay";

      const items = Array.isArray(changelog)
        ? changelog
        : String(changelog || "").split(/\r?\n|;/).map(s => s.trim()).filter(Boolean);
      if (!items.length) {
        items.push(`Pembaruan aplikasi ENCO ke versi v${remoteName}`);
      }

      const card = document.createElement("div");
      card.className = "m3-exit-card m3-r2-update-card";

      const _esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      const header = document.createElement("div");
      header.className = "m3-exit-header";
      header.innerHTML = `
        <div class="m3-exit-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </div>
        <div>
          <h3 class="m3-exit-title">Update APK Tersedia</h3>
          <div class="m3-r2-version-pill">${String(localName || "").trim() === String(remoteName || "").trim() && Number(remoteCode || 0) > 0 ? `v${_esc(remoteName)} &bull; Update #${_esc(remoteCode)}` : `v${_esc(localName)} &rarr; v${_esc(remoteName)}`}</div>
        </div>
      `;
      card.appendChild(header);

      const notesBox = document.createElement("div");
      notesBox.className = "m3-r2-changelog";
      const notesLabel = document.createElement("div");
      notesLabel.className = "m3-r2-changelog__label";
      notesLabel.textContent = "Rincian Pembaruan:";
      notesBox.appendChild(notesLabel);

      const ul = document.createElement("ul");
      ul.className = "m3-r2-changelog__list";
      items.forEach(line => {
        const li = document.createElement("li");
        li.textContent = line.replace(/^[•\-*]\s*/, "");
        ul.appendChild(li);
      });
      notesBox.appendChild(ul);
      card.appendChild(notesBox);

      const progressWrap = document.createElement("div");
      progressWrap.className = "m3-r2-progress";
      progressWrap.hidden = true;
      progressWrap.innerHTML = `
        <div class="m3-r2-progress__bar"><div id="m3-r2-progress-fill" class="m3-r2-progress__fill" style="width: 0%;"></div></div>
        <div id="m3-r2-progress-text" class="m3-r2-progress__text">Menyiapkan unduhan...</div>
      `;
      card.appendChild(progressWrap);

      const errBox = document.createElement("div");
      errBox.className = "m3-r2-error";
      errBox.hidden = true;
      card.appendChild(errBox);

      const actions = document.createElement("div");
      actions.className = "m3-exit-options";

      const btnAccept = document.createElement("button");
      btnAccept.id = "btn-r2-accept-update";
      btnAccept.type = "button";
      btnAccept.className = "m3-exit-opt m3-exit-opt--primary";
      btnAccept.innerHTML = `
        <span class="m3-exit-opt__icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </span>
        <span class="m3-exit-opt__title">Terima &amp; Update</span>
      `;

      const btnInstallReady = document.createElement("button");
      btnInstallReady.id = "btn-r2-install-ready";
      btnInstallReady.type = "button";
      btnInstallReady.className = "m3-exit-opt m3-exit-opt--primary";
      btnInstallReady.hidden = true;
      btnInstallReady.innerHTML = `
        <span class="m3-exit-opt__icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </span>
        <span class="m3-exit-opt__title">Pasang Sekarang</span>
      `;

      const btnDecline = document.createElement("button");
      btnDecline.id = "btn-r2-decline-update";
      btnDecline.type = "button";
      btnDecline.className = "m3-exit-opt m3-exit-opt--danger";
      btnDecline.innerHTML = `
        <span class="m3-exit-opt__icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </span>
        <span class="m3-exit-opt__title">Tolak &amp; Keluar APK</span>
      `;

      actions.appendChild(btnAccept);
      actions.appendChild(btnInstallReady);
      actions.appendChild(btnDecline);
      card.appendChild(actions);

      overlay.appendChild(card);
      document.body.appendChild(overlay);

      const fillEl = progressWrap.querySelector("#m3-r2-progress-fill");
      const textEl = progressWrap.querySelector("#m3-r2-progress-text");

      const onProgress = (ev) => {
        const d = ev?.detail || {};
        progressWrap.hidden = false;
        if (fillEl && typeof d.percent === "number") {
          fillEl.style.width = `${Math.max(4, Math.min(100, d.percent))}%`;
        }
        if (textEl && d.message) {
          textEl.textContent = d.message;
        }
      };
      window.addEventListener("enco-apk-update-progress", onProgress);

      const exitApkNow = async () => {
        window.__encoExitingAndroidApp = true;
        window.removeEventListener("enco-apk-update-progress", onProgress);
        const encoNative = window.Capacitor?.Plugins?.EncoNative;
        try { await encoNative?.stopBackgroundService?.().catch(() => {}); } catch (_) {}
        try { await window.__encoReleaseAsikWebView?.().catch(() => {}); } catch (_) {}
        if (encoNative?.exitApp) {
          await encoNative.exitApp().catch(() => {});
        }
        resolve(false);
      };

      const handleInstallResult = (res) => {
        if (res?.needsPermission) {
          btnAccept.hidden = true;
          btnInstallReady.hidden = false;
          btnInstallReady.disabled = false;
          btnDecline.disabled = false;
          if (textEl) {
            textEl.textContent = "Aktifkan izin 'Izinkan dari sumber ini', lalu kembali & tap Pasang Sekarang.";
          }
          return;
        }
        if (res?.startedInstaller) {
          btnAccept.hidden = true;
          btnInstallReady.hidden = false;
          btnInstallReady.disabled = false;
          const lbl = btnInstallReady.querySelector(".m3-exit-opt__title");
          if (lbl) lbl.textContent = "Buka Installer Lagi";
          btnDecline.disabled = false;
          if (textEl) {
            textEl.textContent = "Installer Android terbuka. Tap Update untuk menyelesaikan pembaruan.";
          }
        }
      };

      btnAccept.addEventListener("click", async () => {
        const encoNative = window.Capacitor?.Plugins?.EncoNative;
        if (!encoNative?.downloadAndInstallApk) {
          errBox.textContent = "Modul updater native belum tersedia.";
          errBox.hidden = false;
          return;
        }
        errBox.hidden = true;
        btnAccept.disabled = true;
        btnDecline.disabled = true;
        progressWrap.hidden = false;
        if (fillEl) fillEl.style.width = "6%";
        if (textEl) textEl.textContent = `Mengunduh v${remoteName}...`;

        try {
          const res = await encoNative.downloadAndInstallApk({ url: apkUrl, sha256 });
          handleInstallResult(res);
        } catch (err) {
          errBox.textContent = err?.message || "Gagal mengunduh pembaruan. Silakan coba lagi.";
          errBox.hidden = false;
          btnAccept.disabled = false;
          const lbl = btnAccept.querySelector(".m3-exit-opt__title");
          if (lbl) lbl.textContent = "Coba Unduh Lagi";
          btnDecline.disabled = false;
        }
      });

      btnInstallReady.addEventListener("click", async () => {
        const encoNative = window.Capacitor?.Plugins?.EncoNative;
        if (!encoNative?.installDownloadedApk) return;
        errBox.hidden = true;
        try {
          const res = await encoNative.installDownloadedApk();
          handleInstallResult(res);
        } catch (err) {
          errBox.textContent = err?.message || "Gagal membuka installer Android.";
          errBox.hidden = false;
        }
      });

      btnDecline.addEventListener("click", () => {
        btnDecline.disabled = true;
        btnAccept.disabled = true;
        btnInstallReady.disabled = true;
        const lbl = btnDecline.querySelector(".m3-exit-opt__title");
        if (lbl) lbl.textContent = "Menutup aplikasi...";
        exitApkNow();
      });
    });
  }

  async function checkAndroidR2Update(customUrl = null) {
    const encoNative = window.Capacitor?.Plugins?.EncoNative;
    let localInfo = { versionName: chrome.runtime?.getManifest?.()?.version || "1.1.0", versionCode: 1 };
    if (encoNative?.getAppInfo) {
      try {
        const info = await encoNative.getAppInfo();
        if (info?.versionName) localInfo = info;
      } catch (_) {}
    }

    const baseUrl = customUrl || ENCO_R2_UPDATE_URL;
    const sep = baseUrl.includes("?") ? "&" : "?";
    const targetUrl = `${baseUrl}${sep}t=${Date.now()}`;
    try {
      let remote = null;
      if (encoNative?.fetchUpdateManifest) {
        const res = await encoNative.fetchUpdateManifest({ url: targetUrl });
        if (!res?.ok || !res?.body) return true;
        remote = JSON.parse(res.body);
      } else {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        const res = await fetch(targetUrl, {
          cache: "no-store",
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) return true;
        remote = await res.json();
      }
      const remoteCode = Number(remote?.versionCode || 0);
      const remoteName = String(remote?.versionName || remote?.version || "").trim();
      const localCode = Number(localInfo?.versionCode || 0);
      const localName = String(localInfo?.versionName || "1.1.0").trim();
      const apkUrl = String(remote?.apkUrl || "").trim();

      const hasNewer = (remoteCode > 0 && localCode > 0 && remoteCode > localCode) ||
        (remoteName && compareSemver(remoteName, localName) > 0);
      const isValidUrl = apkUrl.startsWith("https://") || apkUrl.startsWith("http://127.0.0.1");

      if (!hasNewer || !isValidUrl) return true;

      return await showAndroidR2UpdateModal({
        localName,
        remoteName: remoteName || `${remoteCode}`,
        remoteCode,
        changelog: remote?.changelog,
        apkUrl: apkUrl.includes("?") ? apkUrl : `${apkUrl}?v=${encodeURIComponent(remoteCode || Date.now())}`,
        sha256: remote?.sha256 || ""
      });
    } catch (_) {
      return true;
    }
  }

  window.__encoCheckApkUpdate = checkAndroidR2Update;

  const ENCO_STARTUP_PERMS_KEY = "enco_startup_perms_done_v1";
  const ENCO_ANNS_STORAGE_KEY = "enco_announcements_inbox_v1";
  const ENCO_READ_ANNS_KEY = "enco_read_announcement_ids_v1";
  const ENCO_NOTIFIED_ANNS_KEY = "enco_notified_announcement_ids_v1";

  function readJsonArrayStorage(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeJsonArrayStorage(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (_) {}
  }

  function syncNotificationBellState() {
    const inbox = readJsonArrayStorage(ENCO_ANNS_STORAGE_KEY);
    const readIds = new Set(readJsonArrayStorage(ENCO_READ_ANNS_KEY));
    const unreadCount = inbox.filter(item => item?.id && !readIds.has(item.id)).length;
    window.__encoUnreadNotifCount = unreadCount;

    const bellBtn = document.getElementById("m3-header-notif-btn");
    const badgeEl = document.getElementById("m3-notif-badge");
    if (bellBtn) {
      bellBtn.classList.toggle("has-unread", unreadCount > 0);
      bellBtn.title = unreadCount > 0 ? `${unreadCount} Pengumuman Belum Dibaca` : "Notifikasi & Pengumuman";
    }
    if (badgeEl) {
      badgeEl.hidden = unreadCount === 0;
      badgeEl.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
    }
    return { inbox, unreadCount };
  }

  window.__encoSyncNotifBell = syncNotificationBellState;

  async function ingestSuperadminAnnouncement(ann, { notifyOs = true, source = "enco" } = {}) {
    if (!ann || !ann.title || !ann.message) return;
    const id = String(ann.id || `${source}-${ann.title}-${ann.created_at || ""}`).trim();
    if (!id) return;

    const isPersonal = String(ann.target_type || "").toUpperCase() === "PERSONAL";
    const normalized = {
      id,
      title: isPersonal && !/^\[Personal\]/i.test(String(ann.title || "")) ? `[Personal] ${String(ann.title).trim()}` : String(ann.title).trim(),
      message: String(ann.message).trim(),
      level: String(ann.level || "info").toLowerCase(),
      target_type: isPersonal ? "PERSONAL" : "GLOBAL",
      created_at: ann.created_at || new Date().toISOString(),
      source
    };

    let inbox = readJsonArrayStorage(ENCO_ANNS_STORAGE_KEY);
    const existingIdx = inbox.findIndex(item => item?.id === id);
    if (existingIdx >= 0) {
      inbox[existingIdx] = normalized;
    } else {
      inbox.unshift(normalized);
    }
    inbox = inbox.slice(0, 20);
    writeJsonArrayStorage(ENCO_ANNS_STORAGE_KEY, inbox);

    const notifiedIds = readJsonArrayStorage(ENCO_NOTIFIED_ANNS_KEY);
    if (!notifiedIds.includes(id)) {
      notifiedIds.unshift(id);
      writeJsonArrayStorage(ENCO_NOTIFIED_ANNS_KEY, notifiedIds.slice(0, 50));
      if (notifyOs && isAndroidApkMode()) {
        const encoNative = window.Capacitor?.Plugins?.EncoNative;
        if (encoNative?.showAnnouncementNotification) {
          encoNative.showAnnouncementNotification({
            id,
            title: normalized.title,
            message: normalized.message,
            level: normalized.level
          }).catch(() => {});
        }
      } else if (notifyOs && isDesktopAppMode()) {
        window.encoDesktop?.showNotification?.({
          title: normalized.title,
          body: normalized.message
        })?.catch?.(() => {});
      }
    }

    syncNotificationBellState();
  }

  function formatNotifTimestamp(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function openNotificationsModal() {
    const existing = document.getElementById("enco-notif-overlay");
    if (existing) {
      existing.remove();
      return;
    }

    const inbox = readJsonArrayStorage(ENCO_ANNS_STORAGE_KEY);
    const prevReadIds = new Set(readJsonArrayStorage(ENCO_READ_ANNS_KEY));
    const newReadIds = Array.from(new Set([...prevReadIds, ...inbox.map(i => i?.id).filter(Boolean)]));
    writeJsonArrayStorage(ENCO_READ_ANNS_KEY, newReadIds.slice(0, 60));
    syncNotificationBellState();

    const overlay = document.createElement("div");
    overlay.id = "enco-notif-overlay";
    overlay.className = "m3-exit-overlay";

    const card = document.createElement("div");
    card.className = "m3-exit-card m3-notif-card";

    const header = document.createElement("div");
    header.className = "m3-notif-header";
    header.innerHTML = `
      <div class="m3-notif-header__left">
        <div class="m3-exit-icon" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
        </div>
        <div>
          <h3 class="m3-exit-title">Pengumuman</h3>
          <p class="m3-notif-subtitle">Informasi resmi dari Superadmin</p>
        </div>
      </div>
      <button type="button" id="btn-close-notif-modal" class="m3-notif-close" aria-label="Tutup Notifikasi">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;
    card.appendChild(header);

    const listWrap = document.createElement("div");
    listWrap.className = "m3-notif-list";

    if (!inbox.length) {
      const empty = document.createElement("div");
      empty.className = "m3-notif-empty";
      empty.textContent = "Belum ada pengumuman dari Superadmin.";
      listWrap.appendChild(empty);
    } else {
      inbox.forEach(item => {
        const wasUnread = !prevReadIds.has(item.id);
        const row = document.createElement("div");
        row.className = `m3-notif-item${wasUnread ? " is-new" : ""}`;

        const meta = document.createElement("div");
        meta.className = "m3-notif-item__meta";

        const badge = document.createElement("span");
        const lvl = String(item.level || "info").toLowerCase();
        badge.className = `m3-notif-level m3-notif-level--${lvl === "warning" || lvl === "danger" || lvl === "urgent" ? "warn" : "info"}`;
        badge.textContent = lvl === "warning" || lvl === "urgent" ? "PENTING" : "INFO";
        meta.appendChild(badge);

        if (wasUnread) {
          const newTag = document.createElement("span");
          newTag.className = "m3-notif-new-tag";
          newTag.textContent = "BARU";
          meta.appendChild(newTag);
        }

        const timeEl = document.createElement("span");
        timeEl.className = "m3-notif-item__time";
        timeEl.textContent = formatNotifTimestamp(item.created_at);
        meta.appendChild(timeEl);

        const titleEl = document.createElement("div");
        titleEl.className = "m3-notif-item__title";
        titleEl.textContent = item.title;

        const msgEl = document.createElement("div");
        msgEl.className = "m3-notif-item__msg";
        msgEl.textContent = item.message;

        row.appendChild(meta);
        row.appendChild(titleEl);
        row.appendChild(msgEl);
        listWrap.appendChild(row);
      });
    }

    card.appendChild(listWrap);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const closeModal = () => {
      if (overlay.classList.contains("m3-exit-overlay--closing")) return;
      overlay.classList.add("m3-exit-overlay--closing");
      setTimeout(() => overlay.remove(), 180);
    };
    overlay.__closeNotifModal = closeModal;

    card.querySelector("#btn-close-notif-modal")?.addEventListener("click", closeModal);
    overlay.addEventListener("click", (ev) => {
      if (ev.target === overlay) closeModal();
    });
  }

  window.__encoOpenNotificationsModal = openNotificationsModal;

  async function openAboutAppModal() {
    document.getElementById("enco-about-overlay")?.remove();

    const isApk = isAndroidApkMode();
    const isDesktop = isDesktopAppMode();
    let versionText = chrome.runtime?.getManifest?.()?.version || "1.1.0";
    let buildLabel = "";
    if (isApk) {
      const encoNative = getEncoNativePlugin();
      if (encoNative?.getAppInfo) {
        try {
          const info = await encoNative.getAppInfo();
          if (info?.versionName) versionText = String(info.versionName).trim();
          if (info?.versionCode) buildLabel = ` (Build ${info.versionCode})`;
        } catch (_) {}
      }
    } else if (isDesktop && window.encoDesktop?.getAppInfo) {
      try {
        const info = await window.encoDesktop.getAppInfo();
        if (info?.version) versionText = String(info.version).trim();
      } catch (_) {}
    }

    const overlay = document.createElement("div");
    overlay.id = "enco-about-overlay";
    overlay.className = "m3-exit-overlay enco-about-overlay";

    const card = document.createElement("div");
    card.className = "m3-exit-card enco-about-card";
    card.innerHTML = `
      <div class="m3-notif-header">
        <div class="m3-notif-header__left">
          <img src="icons/icon128.png" alt="ENCO" class="enco-about-logo" />
          <div>
            <h3 class="m3-exit-title">ENCO</h3>
            <p class="m3-notif-subtitle">Entry CKG &amp; ASIK Otomatis</p>
            <span class="m3-r2-version-pill enco-about-version-pill">Versi ${versionText}${buildLabel}</span>
          </div>
        </div>
        <button type="button" id="btn-close-about-modal" class="m3-notif-close" aria-label="Tutup Tentang Aplikasi">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="enco-about-desc">
        Aplikasi otomasi pendaftaran pasien, pelayanan pemeriksaan, One-Stop CKG, dan tatalaksana lanjutan pada platform Sehat Indonesiaku (ASIK).
      </div>
      <div class="enco-about-meta">
        <div class="enco-about-row">
          <span class="enco-about-row__lbl">Platform</span>
          <span class="enco-about-row__val">${isApk ? "Android APK" : (isDesktop ? "Windows Desktop" : "Chrome Extension")}</span>
        </div>
        <div class="enco-about-row">
          <span class="enco-about-row__lbl">Versi</span>
          <span class="enco-about-row__val">v${versionText}${buildLabel}</span>
        </div>
        <div class="enco-about-row">
          <span class="enco-about-row__lbl">Pengembang</span>
          <span class="enco-about-row__val">Mochamad Fauzie, S.Gz</span>
        </div>
        <div class="enco-about-row">
          <span class="enco-about-row__lbl">Brand</span>
          <a class="enco-about-row__val enco-about-link" href="https://tokozie.web.id" target="_blank" rel="noopener noreferrer">Tokozie</a>
        </div>
      </div>
      <div class="m3-exit-footer">
        <button type="button" id="btn-about-dismiss" class="m3-exit-cancel enco-about-dismiss">Tutup</button>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const closeModal = () => {
      if (overlay.classList.contains("m3-exit-overlay--closing")) return;
      overlay.classList.add("m3-exit-overlay--closing");
      setTimeout(() => overlay.remove(), 180);
    };
    overlay.__closeAboutModal = closeModal;

    card.querySelector("#btn-close-about-modal")?.addEventListener("click", closeModal);
    card.querySelector("#btn-about-dismiss")?.addEventListener("click", closeModal);
    overlay.addEventListener("click", (ev) => {
      if (ev.target === overlay) closeModal();
    });
  }

  async function ensureAndroidStartupPermissions({ force = false } = {}) {
    if (!isAndroidApkMode()) return true;
    const encoNative = window.Capacitor?.Plugins?.EncoNative;
    if (!encoNative?.getStartupPermissionsStatus || !encoNative?.requestStartupPermissions) return true;

    let status;
    try {
      status = await encoNative.getStartupPermissionsStatus();
    } catch (_) {
      return true;
    }

    const alreadyAsked = !force && localStorage.getItem(ENCO_STARTUP_PERMS_KEY) === "1";
    const needRuntime = !status?.notificationsGranted || !status?.storageGranted;
    const needUnknownSources = !status?.canInstallPackages;
    if (alreadyAsked || (!needRuntime && !needUnknownSources)) {
      return true;
    }

    const splashEl = document.getElementById("enco-android-splash");
    if (splashEl) {
      splashEl.classList.add("enco-splash--hide");
      setTimeout(() => splashEl.remove(), 420);
    }

    return await new Promise((resolve) => {
      const existing = document.getElementById("enco-perms-overlay");
      if (existing) existing.remove();

      const overlay = document.createElement("div");
      overlay.id = "enco-perms-overlay";
      overlay.className = "m3-exit-overlay";

      const card = document.createElement("div");
      card.className = "m3-exit-card m3-r2-update-card m3-perms-card";

      const renderContent = (st) => {
        const notifOk = Boolean(st?.notificationsGranted);
        const storageOk = Boolean(st?.storageGranted);
        const installOk = Boolean(st?.canInstallPackages);
        const needAnyInstall = !installOk;
        const allOk = notifOk && storageOk && installOk;

        card.innerHTML = `
          <div class="m3-exit-header">
            <div class="m3-exit-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
            </div>
            <div>
              <h3 class="m3-exit-title">Izin Aplikasi ENCO</h3>
              <div class="m3-r2-version-pill">Diperlukan saat awal penggunaan</div>
            </div>
          </div>
          <div class="m3-perms-list">
            <div class="m3-perm-row">
              <div class="m3-perm-row__info">
                <div class="m3-perm-row__title">Izin Notifikasi</div>
                <div class="m3-perm-row__desc">Menerima pengumuman resmi dari Superadmin</div>
              </div>
              <span class="m3-perm-badge ${notifOk ? "is-ok" : "is-pending"}">${notifOk ? "Aktif" : "Belum"}</span>
            </div>
            <div class="m3-perm-row">
              <div class="m3-perm-row__info">
                <div class="m3-perm-row__title">Penyimpanan &amp; Update APK</div>
                <div class="m3-perm-row__desc">Mengunduh dan memasang pembaruan APK otomatis</div>
              </div>
              <span class="m3-perm-badge ${storageOk && installOk ? "is-ok" : "is-pending"}">${storageOk && installOk ? "Aktif" : "Belum"}</span>
            </div>
          </div>
          <div class="m3-exit-options">
            ${!allOk ? `
              <button id="btn-perms-grant" type="button" class="m3-exit-opt m3-exit-opt--primary">
                <span class="m3-exit-opt__icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </span>
                <span class="m3-exit-opt__title">${!notifOk || !storageOk ? "Izinkan Notifikasi & Penyimpanan" : "Izinkan Pasang Update APK"}</span>
              </button>
            ` : ""}
            ${needAnyInstall && (notifOk && storageOk) === false ? `
              <button id="btn-perms-install-apk" type="button" class="m3-exit-opt">
                <span class="m3-exit-opt__icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                </span>
                <span class="m3-exit-opt__title">Aktifkan Izin Pasang APK</span>
              </button>
            ` : ""}
            <button id="btn-perms-done" type="button" class="m3-exit-opt${allOk ? " m3-exit-opt--primary" : ""}">
              <span class="m3-exit-opt__title">${allOk ? "Lanjutkan" : "Nanti Saja"}</span>
            </button>
          </div>
        `;

        card.querySelector("#btn-perms-grant")?.addEventListener("click", async () => {
          try {
            let next = st;
            if (!notifOk || !storageOk) {
              next = await encoNative.requestStartupPermissions();
            } else if (!installOk && encoNative.openInstallUnknownAppsSettings) {
              await encoNative.openInstallUnknownAppsSettings();
              return;
            }
            renderContent(next);
            if (next?.notificationsGranted && next?.storageGranted && next?.canInstallPackages) {
              finish(true);
            }
          } catch (_) {}
        });

        card.querySelector("#btn-perms-install-apk")?.addEventListener("click", async () => {
          try {
            await encoNative.openInstallUnknownAppsSettings?.();
          } catch (_) {}
        });

        card.querySelector("#btn-perms-done")?.addEventListener("click", () => finish(true));
      };

      const onVisibilityRefresh = async () => {
        if (document.visibilityState === "visible") {
          try {
            const fresh = await encoNative.getStartupPermissionsStatus();
            renderContent(fresh);
            if (fresh?.notificationsGranted && fresh?.storageGranted && fresh?.canInstallPackages) {
              finish(true);
            }
          } catch (_) {}
        }
      };

      const finish = (val) => {
        document.removeEventListener("visibilitychange", onVisibilityRefresh);
        try { localStorage.setItem(ENCO_STARTUP_PERMS_KEY, "1"); } catch (_) {}
        if (overlay.classList.contains("m3-exit-overlay--closing")) return;
        overlay.classList.add("m3-exit-overlay--closing");
        setTimeout(() => {
          overlay.remove();
          resolve(val);
        }, 180);
      };

      overlay.__closePermsModal = () => finish(true);
      document.addEventListener("visibilitychange", onVisibilityRefresh);
      renderContent(status);
      overlay.appendChild(card);
      document.body.appendChild(overlay);
    });
  }

  window.__encoCheckStartupPermissions = ensureAndroidStartupPermissions;

  async function checkGithubMandatoryUpdate() {
    if (isDesktopAppMode()) {
      if (updateScreen) updateScreen.style.display = "none";
      return true;
    }
    if (isAndroidApkMode()) {
      if (updateScreen) updateScreen.style.display = "none";
      return await checkAndroidR2Update();
    }
    if (!updateScreen) return true;
    const manifest = chrome.runtime.getManifest();
    // Jika terpasang dari Chrome Web Store, update dikelola otomatis oleh browser
    if (manifest?.update_url && manifest.update_url.includes("clients2.google.com")) {
      updateScreen.style.display = "none";
      return true;
    }
    const localVer = manifest?.version || "1.0.0";
    if (mainScreen) { mainScreen.hidden = true; mainScreen.style.display = "none"; }
    if (portalScreen) portalScreen.style.display = "none";
    if (loginScreen) loginScreen.style.display = "none";
    updateScreen.style.display = "flex";
    if (updateTitleEl) updateTitleEl.textContent = "Memeriksa Pembaruan...";
    if (updateDescEl) updateDescEl.textContent = `Versi terpasang: v${localVer}`;
    if (updateActionsEl) updateActionsEl.style.display = "none";

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(`https://raw.githubusercontent.com/oziepuskesmas/encosiap/main/manifest.json?t=${Date.now()}`, {
        cache: "no-store",
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const remoteManifest = await res.json();
        const remoteVer = String(remoteManifest?.version || "").trim();
        if (remoteVer && compareSemver(remoteVer, localVer) > 0) {
          if (updateTitleEl) updateTitleEl.textContent = `Update Wajib Tersedia (v${remoteVer})`;
          if (updateDescEl) {
            updateDescEl.textContent = `Versi Anda saat ini v${localVer}. Silakan download versi terbaru dari GitHub, ekstrak/pull, lalu reload ekstensi ENCO untuk melanjutkan.`;
          }
          if (updateActionsEl) updateActionsEl.style.display = "flex";
          return false;
        }
      }
    } catch (_) {
      // Jika offline/timeout, tetap lanjutkan ke Portal/Login agar operasional tidak terblokir
    }

    updateScreen.style.display = "none";
    return true;
  }

  btnRecheckUpdate?.addEventListener("click", async () => {
    const ok = await checkGithubMandatoryUpdate();
    if (ok) await checkEncoAuth();
  });
  const btnBackToPortal = document.getElementById("btn-back-to-portal");
  const btnCancelOfficerModal = document.getElementById("btn-cancel-officer-modal");
  const officerNameEl = document.getElementById("enco-active-officer-name");
  const officerRoleEl = document.getElementById("enco-active-officer-role");
  const logoutBtn = document.getElementById("btn-enco-logout-trigger");

  const webLoginForm = document.getElementById("enco-web-login-form");
  const webEmailEl = document.getElementById("enco-web-email");
  const webPassWrapEl = document.getElementById("enco-web-pass-wrap");
  const webPassEl = document.getElementById("enco-web-pass");
  const bankotHintEl = document.getElementById("enco-bankot-hint");
  const btnToggleWebPass = document.getElementById("btn-toggle-web-pass");
  const webRememberEl = document.getElementById("enco-web-remember");
  const webAlertEl = document.getElementById("enco-web-alert");
  const webSubmitBtn = document.getElementById("btn-enco-web-submit");

  // Aturan ketat: hanya username persis "bankot" yang diarahkan ke database ckgbankot.
  const isBankotUsername = raw => String(raw || "").trim().toLowerCase() === "bankot";

  function syncUnifiedLoginFields() {
    const bankotMode = isBankotUsername(webEmailEl?.value);
    if (webPassWrapEl) webPassWrapEl.style.display = bankotMode ? "none" : "block";
    if (webPassEl) webPassEl.required = !bankotMode;
    if (bankotHintEl) bankotHintEl.style.display = bankotMode ? "block" : "none";
    if (webSubmitBtn && !webSubmitBtn.disabled) {
      webSubmitBtn.textContent = bankotMode ? "Lanjut Verifikasi →" : "Masuk Sekarang";
    }
  }

  async function restoreUnifiedLoginForm() {
    if (webAlertEl) webAlertEl.style.display = "none";
    try {
      const saved = await chrome.storage.local.get(["enco_web_remember_email", "enco_web_remember_pass"]);
      if (saved.enco_web_remember_email && webEmailEl && !webEmailEl.value) {
        webEmailEl.value = saved.enco_web_remember_email;
      }
      if (saved.enco_web_remember_pass && webPassEl && !webPassEl.value) {
        webPassEl.value = saved.enco_web_remember_pass;
      }
      if ((saved.enco_web_remember_email || saved.enco_web_remember_pass) && webRememberEl) {
        webRememberEl.checked = true;
      }
    } catch (_) {}
    syncUnifiedLoginFields();
  }

  function closeOfficerModal() {
    if (loginScreen) loginScreen.style.display = "none";
  }

  btnBackToPortal?.addEventListener("click", closeOfficerModal);
  btnCancelOfficerModal?.addEventListener("click", closeOfficerModal);
  loginScreen?.addEventListener("click", ev => {
    if (ev.target === loginScreen) closeOfficerModal();
  });

  webEmailEl?.addEventListener("input", () => {
    if (webAlertEl) webAlertEl.style.display = "none";
    syncUnifiedLoginFields();
  });

  const EYE_OPEN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

  btnToggleWebPass?.addEventListener("click", () => {
    if (!webPassEl) return;
    const isPass = webPassEl.type === "password";
    webPassEl.type = isPass ? "text" : "password";
    btnToggleWebPass.innerHTML = isPass ? EYE_OFF_SVG : EYE_OPEN_SVG;
  });

  async function runBankotGateFlow() {
    let savedGatePass = "";
    try {
      const data = await chrome.storage.local.get(["enco_gate_saved"]);
      savedGatePass = data?.enco_gate_saved || "";
    } catch (_) {}

    const verified = await encoPasswordPrompt({
      title: "Kata Sandi Gerbang",
      message: "Masukkan kata sandi gerbang untuk membuka daftar petugas.",
      placeholder: "Masukkan sandi gerbang...",
      defaultValue: savedGatePass,
      confirmText: "Lanjut →",
      showRemember: true,
      rememberChecked: !!savedGatePass,
      rememberLabel: "Ingat sandi gerbang",
      onVerify: async (pass, remember) => {
        const res = await verifyPuskesmasGate(pass);
        if (res.success) {
          try {
            if (remember) {
              await chrome.storage.local.set({ enco_gate_saved: pass });
            } else {
              await chrome.storage.local.remove(["enco_gate_saved"]);
            }
          } catch (_) {}
          return { ok: true };
        }
        return { ok: false, error: res.error || "Kata sandi gerbang salah!" };
      }
    });

    if (verified) {
      if (loginScreen) loginScreen.style.display = "flex";
      await initEncoLoginForm();
    }
  }

  webLoginForm?.addEventListener("submit", async e => {
    e.preventDefault();
    if (webAlertEl) webAlertEl.style.display = "none";
    const username = webEmailEl?.value.trim() || "";
    const pass = webPassEl?.value || "";

    if (!username) {
      if (webAlertEl) {
        webAlertEl.textContent = "Username atau email wajib diisi.";
        webAlertEl.style.display = "block";
      }
      return;
    }

    // Jalur 1 (khusus tepat "bankot"): akses ke database ckgbankot lewat popup gerbang -> pilih petugas -> sandi petugas
    if (isBankotUsername(username)) {
      try {
        if (webRememberEl?.checked) {
          await chrome.storage.local.set({ enco_web_remember_email: "bankot" });
          await chrome.storage.local.remove(["enco_web_remember_pass"]);
        } else {
          await chrome.storage.local.remove(["enco_web_remember_email", "enco_web_remember_pass"]);
        }
      } catch (_) {}
      await runBankotGateFlow();
      return;
    }

    // Jalur 2 (selain "bankot"): akses ke database ENCO (tokozie.web.id) di luar database ckgbankot
    if (!pass) {
      if (webAlertEl) {
        webAlertEl.textContent = "Password wajib diisi.";
        webAlertEl.style.display = "block";
      }
      webPassEl?.focus();
      return;
    }

    if (webSubmitBtn) {
      webSubmitBtn.disabled = true;
      webSubmitBtn.textContent = "Memverifikasi...";
    }
    let res = await loginEncoWeb(username, pass);
    if (!res.success && res.code === "DEVICE_LIMIT_REACHED" && res.canForceKick) {
      const devName = res.activeDevices?.[0]?.device_name || "perangkat lain";
      const okKick = await encoConfirm(
        `Akun ini sedang digunakan di ${devName}. Keluarkan perangkat tersebut dan lanjut masuk di sini?`,
        {
          title: "Perangkat Sedang Aktif",
          confirmText: "Keluarkan & Masuk",
          cancelText: "Batal",
          danger: true
        }
      );
      if (okKick) {
        if (webSubmitBtn) {
          webSubmitBtn.disabled = true;
          webSubmitBtn.textContent = "Mengeluarkan perangkat lama...";
        }
        res = await loginEncoWeb(username, pass, { forceKick: true });
      }
    }
    if (webSubmitBtn) {
      webSubmitBtn.disabled = false;
      syncUnifiedLoginFields();
    }
    if (!res.success) {
      if (webAlertEl) {
        const rawErr = res.error || "Login gagal.";
        webAlertEl.innerHTML = rawErr
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\r?\n/g, "<br>")
          .replace(/\b(EXPIRED)\b/g, '<span style="color: #ef4444; font-weight: 800;">$1</span>');
        webAlertEl.style.display = "block";
      }
      return;
    }
    try {
      // Pastikan sesi ckgbankot dibersihkan agar benar-benar terpisah ke database ENCO
      await logoutEnco().catch(() => {});
      if (webRememberEl?.checked) {
        await chrome.storage.local.set({
          enco_web_remember_email: username,
          enco_web_remember_pass: pass
        });
      } else {
        await chrome.storage.local.remove(["enco_web_remember_email", "enco_web_remember_pass"]);
      }
    } catch (_) {}
    isUiSessionUnlocked = true;
    const loginAnns = Array.isArray(res.announcements) && res.announcements.length
      ? res.announcements
      : (res.announcement ? [res.announcement] : []);
    for (const ann of loginAnns) {
      await ingestSuperadminAnnouncement(ann, { notifyOs: true, source: "enco" });
    }
    await checkEncoAuth();
  });

  function formatMasaAktifText(entitlement) {
    if (!entitlement) return "⏳ Masa Aktif: Memuat...";
    if (entitlement.expiresAt === null || entitlement.expiresAt === undefined) {
      return "⏳ Masa Aktif: Selamanya (∞)";
    }
    const expMs = new Date(entitlement.expiresAt).getTime();
    if (!Number.isFinite(expMs)) return "⏳ Masa Aktif: Aktif";
    const diffDays = Math.max(0, Math.ceil((expMs - Date.now()) / 86400000));
    return `⏳ Masa Aktif: Sisa ${diffDays} hari`;
  }

  let encoWebWatchTimer = null;
  let encoWebCheckInFlight = false;

  function isAdminOrSuperadminRole(role) {
    const r = String(role || "").trim().toUpperCase().replace(/[\s_-]+/g, "");
    return r === "ADMIN" || r === "SUPERADMIN";
  }

  function applyEncoWebRoleClasses(role) {
    const upperRole = String(role || "").trim().toUpperCase();
    const isSuperadmin = upperRole === "SUPERADMIN";
    document.body.classList.toggle("enco-non-admin", !isSuperadmin);
    document.body.classList.toggle("enco-no-ai-config", !isAdminOrSuperadminRole(upperRole));
    if (officerRoleEl) {
      officerRoleEl.textContent = isSuperadmin ? "SUPERADMIN" : upperRole === "ADMIN" ? "ADMIN" : "CLIENT";
    }
  }

  function stopEncoWebLiveWatch() {
    if (encoWebWatchTimer) {
      clearInterval(encoWebWatchTimer);
      encoWebWatchTimer = null;
    }
  }

  function buildForcedLogoutNotice(status) {
    const code = String(status?.code || "").toUpperCase();
    if (/BANNED|SUSPENDED/.test(code)) {
      const actor = status?.banned_by || "Super Admin";
      const reason = status?.reason || "Tidak ada keterangan";
      return {
        title: "Akun Di Banned",
        message: status?.error || `Akun Anda di Banned Oleh ${actor}\nReason: ${reason}`
      };
    }
    if (code === "DEVICE_REVOKED") {
      const actor = status?.kicked_by || "Super Admin";
      return {
        title: "Akun Dikeluarkan Paksa",
        message: status?.error || `Akun Anda di Keluarkan Paksa Oleh ${actor}`
      };
    }
    if (status?.expired || code === "SUBSCRIPTION_EXPIRED" || status?.entitlement?.isExpired) {
      return {
        title: "Masa Aktif Habis",
        message: "Masa Aktif Sudah Habis, Silahkan Perpanjang Masa Aktif Apabila Ingin Menggunakan Lagi"
      };
    }
    return {
      title: "Sesi Berakhir",
      message: status?.error || "Sesi berakhir. Silakan login ulang."
    };
  }

  async function verifyEncoWebLive() {
    if (encoWebCheckInFlight) return;
    if (!isUiSessionUnlocked || !document.body.classList.contains("enco-web-mode")) return;
    encoWebCheckInFlight = true;
    try {
      const status = await refreshEncoWebEntitlement();
      if (status.unauthorized || (status.ok && !status.canOperate)) {
        const notice = buildForcedLogoutNotice(status);
        stopEncoWebLiveWatch();
        await logoutEncoWeb();
        isUiSessionUnlocked = false;
        await checkEncoAuth();
        if (webAlertEl) {
          webAlertEl.style.whiteSpace = "pre-line";
          webAlertEl.textContent = notice.message;
          webAlertEl.style.display = "block";
        }
        if (isAndroidApkMode()) {
          const encoNative = window.Capacitor?.Plugins?.EncoNative;
          if (encoNative?.showAnnouncementNotification) {
            encoNative.showAnnouncementNotification({
              id: `forced-${Date.now()}`,
              title: notice.title,
              message: notice.message,
              level: "warning"
            }).catch(() => {});
          }
        } else if (isDesktopAppMode()) {
          window.encoDesktop?.showNotification?.({
            title: notice.title,
            body: notice.message
          })?.catch?.(() => {});
        }
        encoAlert(notice.message, { title: notice.title, danger: true, confirmText: "OK" }).catch(() => {});
        return;
      }
      const officerPuskesmasEl = document.getElementById("enco-active-officer-puskesmas");
      if (status.ok && status.entitlement && officerPuskesmasEl) {
        officerPuskesmasEl.textContent = formatMasaAktifText(status.entitlement);
      }
      if (status.ok && status.user) {
        applyEncoWebRoleClasses(status.user.role);
      }
      if (status.ok) {
        const liveAnns = Array.isArray(status.announcements) && status.announcements.length
          ? status.announcements
          : (status.announcement ? [status.announcement] : []);
        for (const ann of liveAnns) {
          ingestSuperadminAnnouncement(ann, { notifyOs: true, source: "enco" }).catch(() => {});
        }
      }
    } finally {
      encoWebCheckInFlight = false;
    }
  }

  function startEncoWebLiveWatch() {
    stopEncoWebLiveWatch();
    encoWebWatchTimer = setInterval(verifyEncoWebLive, 3000);
  }

  window.addEventListener("focus", verifyEncoWebLive);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") verifyEncoWebLive();
  });
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === "local" && changes.enco_web_session && !changes.enco_web_session.newValue) {
      if (document.body.classList.contains("enco-web-mode")) {
        stopEncoWebLiveWatch();
        isUiSessionUnlocked = false;
        checkEncoAuth();
      }
    }
  });

  async function checkEncoAuth() {
    const user = await getLoggedEncoUser();
    const webSession = await getLoggedEncoWebSession();
    const hasCkg = Boolean(user && user.nama_user);
    const hasWeb = Boolean(webSession && webSession.token);
    const officerPuskesmasEl = document.getElementById("enco-active-officer-puskesmas");

    if (!isUiSessionUnlocked || (!hasCkg && !hasWeb)) {
      stopEncoWebLiveWatch();
      document.body.classList.remove("enco-web-mode", "enco-non-admin");
      document.body.classList.add("enco-no-ai-config");
      if (mainScreen) {
        mainScreen.hidden = true;
        mainScreen.style.display = "none";
      }
      if (loginScreen) loginScreen.style.display = "none";
      if (portalScreen) {
        portalScreen.style.display = "flex";
        await restoreUnifiedLoginForm();
      }
      return false;
    }

    if (portalScreen) portalScreen.style.display = "none";
    if (loginScreen) loginScreen.style.display = "none";
    if (mainScreen) {
      mainScreen.hidden = false;
      mainScreen.style.display = "block";
    }

    if (hasCkg) {
      stopEncoWebLiveWatch();
      document.body.classList.remove("enco-web-mode", "enco-non-admin");
      document.body.classList.toggle("enco-no-ai-config", !isAdminOrSuperadminRole(user?.role));
      if (officerNameEl) officerNameEl.textContent = user.nama_user;
      if (officerRoleEl) officerRoleEl.textContent = user.role || "Petugas";
      if (officerPuskesmasEl) officerPuskesmasEl.textContent = "🏥 Puskesmas Banjaran Kota";
      fetchCkgAnnouncement()
        .then(ann => { if (ann) ingestSuperadminAnnouncement(ann, { notifyOs: true, source: "ckgbankot" }); })
        .catch(() => {});
    } else if (hasWeb) {
      document.body.classList.add("enco-web-mode");
      applyEncoWebRoleClasses(webSession.user?.role);
      if (officerNameEl) officerNameEl.textContent = webSession.tenant?.name || webSession.user?.full_name || "ENCO Client";
      const avatarBox = document.getElementById("enco-active-officer-avatar");
      if (avatarBox) {
        const avRaw = String(webSession.user?.avatar_id || webSession.user?.avatarId || "default").trim().toLowerCase();
        const validAv = new Set(["m1", "m2", "m3", "m4", "m5", "f1", "f2", "f3", "f4", "f5"]);
        const avSrc = validAv.has(avRaw)
          ? `https://tokozie.web.id/avatars/${avRaw}.png`
          : "https://tokozie.web.id/avatars/default.svg";
        avatarBox.innerHTML = `<img src="${avSrc}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:9px;" onerror="this.src='https://tokozie.web.id/avatars/default.svg'" />`;
      }
      if (officerPuskesmasEl) officerPuskesmasEl.textContent = formatMasaAktifText(webSession.entitlement);
      const sessAnns = Array.isArray(webSession.announcements) && webSession.announcements.length
        ? webSession.announcements
        : (webSession.announcement ? [webSession.announcement] : []);
      for (const ann of sessAnns) {
        ingestSuperadminAnnouncement(ann, { notifyOs: true, source: "enco" }).catch(() => {});
      }
      verifyEncoWebLive();
      startEncoWebLiveWatch();
    }
    try {
      if (typeof renderHistorySidebar === "function") renderHistorySidebar(currentTabKey);
      if (typeof updateReportBadge === "function") updateReportBadge(currentReportMenu);
    } catch (_) {}
    return true;
  }

  logoutBtn?.addEventListener("click", async () => {
    if (await encoConfirm("Apakah Anda yakin ingin keluar dari akun ENCO?", { title: "Keluar Akun", confirmText: "Keluar", danger: true })) {
      await logoutEnco();
      await logoutEncoWeb({ notifyServer: true });
      location.reload();
    }
  });

  let officerListState = { allUsers: [], selectedUserObj: null };

  async function initEncoLoginForm() {
    const userSelect = document.getElementById("enco-login-select-user");
    const comboInput = document.getElementById("enco-login-user-combo");
    const listBox = document.getElementById("enco-login-user-dropdown");
    const rememberOfficer = document.getElementById("enco-login-remember");
    const loginForm = document.getElementById("enco-login-form");
    const alertBox = document.getElementById("enco-login-alert");
    const submitBtn = document.getElementById("btn-enco-login-submit");
    const spinner = document.getElementById("enco-login-spinner");

    if (!userSelect || !comboInput || !listBox || !loginForm) return;

    function showAlert(msg, type) {
      if (!alertBox) return;
      alertBox.textContent = msg;
      alertBox.style.display = "block";
      alertBox.style.background = type === "error" ? "rgba(239, 68, 68, 0.2)" : "rgba(16, 185, 129, 0.2)";
      alertBox.style.border = type === "error" ? "1px solid rgba(239, 68, 68, 0.5)" : "1px solid rgba(16, 185, 129, 0.5)";
      alertBox.style.color = type === "error" ? "#fca5a5" : "#6ee7b7";
    }

    function hideAlert() {
      if (alertBox) alertBox.style.display = "none";
    }

    function applyOfficerSelection(userObj) {
      officerListState.selectedUserObj = userObj || null;
      userSelect.value = userObj ? userObj.nama_user : "";
    }

    function renderOfficerList(filterText = "") {
      const q = String(filterText || "").trim().toLowerCase();
      const filtered = q
        ? officerListState.allUsers.filter(
            u =>
              String(u.nama_user || "").toLowerCase().includes(q) ||
              String(u.role || "").toLowerCase().includes(q)
          )
        : officerListState.allUsers;

      listBox.innerHTML = "";
      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.textContent = officerListState.allUsers.length
          ? "Tidak ada nama petugas cocok"
          : "Daftar petugas belum tersedia";
        empty.style.cssText = "padding: 14px 10px; font-size: 11px; color: #94a3b8; text-align: center;";
        listBox.appendChild(empty);
        return;
      }

      filtered.forEach(u => {
        const item = document.createElement("button");
        item.type = "button";
        const isSelected = userSelect.value === u.nama_user;
        item.className = `enco-officer-item${isSelected ? " is-selected" : ""}`;
        const label = document.createElement("span");
        label.style.cssText = "overflow: hidden; text-overflow: ellipsis; white-space: nowrap;";
        label.textContent = u.nama_user + (u.role && u.role !== "Petugas" ? ` (${u.role})` : "");
        item.appendChild(label);

        if (u.need_password) {
          const lock = document.createElement("span");
          lock.textContent = "🔒";
          lock.title = "Memerlukan kata sandi akun";
          lock.style.cssText = "font-size: 10px; color: #fbbf24; flex-shrink: 0;";
          item.appendChild(lock);
        }

        item.addEventListener("click", () => {
          hideAlert();
          applyOfficerSelection(u);
          renderOfficerList(comboInput.value);
        });
        listBox.appendChild(item);
      });
    }

    hideAlert();
    comboInput.value = "";
    listBox.innerHTML = `<div style="padding: 14px 10px; font-size: 11px; color: #94a3b8; text-align: center;">Memuat daftar petugas...</div>`;

    try {
      const [users, savedObj] = await Promise.all([
        fetchEncoUsers(),
        chrome.storage.local.get(["enco_saved_officer"]).catch(() => ({}))
      ]);
      if (users && users.length > 0) {
        officerListState.allUsers = users;
        comboInput.placeholder = `Cari nama petugas (${users.length})...`;
        const savedName = savedObj?.enco_saved_officer || "";
        const savedUser = savedName ? users.find(u => u.nama_user === savedName) : null;
        if (rememberOfficer) rememberOfficer.checked = Boolean(savedUser);
        applyOfficerSelection(savedUser);
        renderOfficerList("");
      } else {
        officerListState.allUsers = [];
        applyOfficerSelection(null);
        comboInput.placeholder = "Gagal memuat petugas (periksa koneksi)";
        renderOfficerList("");
      }
    } catch (e) {
      officerListState.allUsers = [];
      applyOfficerSelection(null);
      comboInput.placeholder = `Error: ${e.message}`;
      renderOfficerList("");
    }

    if (loginForm.dataset.bound === "1") {
      comboInput.focus();
      return;
    }
    loginForm.dataset.bound = "1";

    comboInput.addEventListener("input", () => {
      renderOfficerList(comboInput.value);
    });

    loginForm.onsubmit = async (e) => {
      e.preventDefault();
      const namaUser = userSelect.value;
      const selectedObj = officerListState.selectedUserObj;

      if (!namaUser) {
        showAlert("Silakan pilih nama petugas terlebih dahulu!", "error");
        return;
      }

      hideAlert();
      let loggedUser = null;

      if (selectedObj?.need_password) {
        const promptRes = await encoPasswordPrompt({
          title: "Kata Sandi Petugas",
          message: `Masukkan kata sandi untuk akun:\n${namaUser}`,
          placeholder: "Masukkan kata sandi petugas...",
          confirmText: "Masuk →",
          onVerify: async (pass) => {
            const r = await loginEnco(namaUser, pass);
            if (r.success) return { ok: true, user: r.user };
            return { ok: false, error: r.error || "Kata sandi yang Anda masukkan salah!" };
          }
        });
        if (!promptRes) return;
        loggedUser = promptRes.result?.user || { nama_user: namaUser };
      } else {
        submitBtn.disabled = true;
        if (spinner) spinner.style.display = "inline";
        const result = await loginEnco(namaUser, "");
        submitBtn.disabled = false;
        if (spinner) spinner.style.display = "none";
        if (!result.success) {
          showAlert(result.error || "Login gagal!", "error");
          return;
        }
        loggedUser = result.user;
      }

      try {
        // Pastikan sesi ENCO Web dibersihkan agar akses 100% ke database ckgbankot
        await logoutEncoWeb().catch(() => {});
        if (rememberOfficer?.checked) {
          await chrome.storage.local.set({ enco_saved_officer: namaUser });
        } else {
          await chrome.storage.local.remove(["enco_saved_officer"]);
        }
      } catch (_) {}
      isUiSessionUnlocked = true;
      showAlert(`Login berhasil sebagai ${loggedUser.nama_user}`, "success");
      setTimeout(() => {
        closeOfficerModal();
        checkEncoAuth();
      }, 250);
    };

    comboInput.focus();
  }

  // Cek update APK R2, lalu minta izin startup Notifikasi/Penyimpanan (1x awal), lalu cek otentikasi portal/login
  const canProceed = await checkGithubMandatoryUpdate();
  if (canProceed) {
    await ensureAndroidStartupPermissions();
    await checkEncoAuth();
  }


  // Reload Extension Button Handler
  const setupReloadBtn = (btnId) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener("click", () => {
      btn.classList.add("spinning");
      setTimeout(() => {
        if (chrome.runtime?.reload) {
          chrome.runtime.reload();
        } else {
          location.reload();
        }
      }, 150);
    });
  };
  setupReloadBtn("btn-reload-extension");

  // Open Extension in Full Tab Mode (Recommended for Android / Titanium)
  const openFullTabMode = () => {
    const tabUrl = chrome.runtime.getURL("popup.html?tab=true");
    if (chrome.tabs?.create) {
      chrome.tabs.create({ url: tabUrl });
      window.close();
    } else {
      window.open(tabUrl, "_blank");
    }
  };

  document.getElementById("btn-open-tab-mode")?.addEventListener("click", openFullTabMode);
  document.getElementById("btn-banner-open-tab")?.addEventListener("click", openFullTabMode);
  document.getElementById("btn-banner-close")?.addEventListener("click", () => {
    const banner = document.getElementById("mobile-tab-banner");
    if (banner) banner.hidden = true;
    sessionStorage.setItem("enco_hide_tab_banner", "1");
  });

  // Open Extension in Native Chrome Side Panel
  const openSidePanelMode = async () => {
    if (chrome.sidePanel?.open) {
      try {
        const win = await chrome.windows.getCurrent();
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      } catch (err) {
        console.warn("[ENCO] Gagal buka side panel:", err);
      }
    } else {
      openFullTabMode();
    }
  };

  document.getElementById("btn-open-sidepanel")?.addEventListener("click", openSidePanelMode);

  // Smart Mobile Detection for Banner
  const isTabActive = window.location.search.includes("tab=true") || window.innerWidth > 500;
  const isPanelActive = window.location.search.includes("panel=true");
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || (window.screen && window.screen.width <= 768);
  const bannerEl = document.getElementById("mobile-tab-banner");

  if (isPanelActive) {
    const sideBtn = document.getElementById("btn-open-sidepanel");
    if (sideBtn) {
      sideBtn.style.display = "none";
    }
    if (bannerEl) bannerEl.hidden = true;
  } else if (isTabActive) {
    const tabBtn = document.getElementById("btn-open-tab-mode");
    if (tabBtn) {
      tabBtn.classList.add("btn-open-tab-mode--active");
      tabBtn.title = "Mode Tab Penuh Aktif";
    }
    if (bannerEl) bannerEl.hidden = true;
  } else if (isMobile && !sessionStorage.getItem("enco_hide_tab_banner")) {
    if (bannerEl) bannerEl.hidden = false;
  }

  const userAvatar = document.getElementById("user-avatar");
  const userName = document.getElementById("user-name");
  const userAvatarBtn = document.getElementById("user-avatar-btn");
  const quotaPopover = document.getElementById("quota-popover");
  const quotaValue = document.getElementById("quota-value");
  const quotaPopoverName = document.getElementById("quota-popover-name");

  if (userName) userName.textContent = "ENCO";
  if (quotaPopoverName) quotaPopoverName.textContent = "Offline User";
  if (quotaValue) quotaValue.textContent = "Aktif (Permanen)";

  const popupBody = document.querySelector(".popup__body");

  // ── Tab & Navigation Elements & Maps ────────────────────────
  const TAB_TITLE_MAP = {
    pendaftaran: "PENDAFTARAN",
    "pelayanan-instan": "PASIEN",
    otomasi: "PELAYANAN",
    tools: "TOOLS",
    "api-test": "REG API",
    pengaturan: "PENGATURAN",
    "vpn-proxy": "VPN & ANTI-429",
    "daftar-layani": "ONE-STOP CKG",
    "tatalaksana-lanjutan": "TATALAKSANA LANJUTAN (BETA)",
    "scan-hasil": "SCAN HASIL VALID ASIK",
    "rapihkan-data": "RAPIHKAN DATA"
  };

  const TAB_MENU_MAP = {
    pendaftaran: { menu: "pendaftaran", label: "PENDAFTARAN" },
    "pelayanan-instan": { menu: "pasien", label: "PASIEN" },
    "daftar-layani": { menu: "pasien", label: "ONE-STOP CKG" },
    otomasi: { menu: "pelayanan", label: "PELAYANAN" }
  };

  let currentTabKey = "home";
  let currentMenu = "pendaftaran";
  let currentReportMenu = "pendaftaran";
  const MENU_LABEL_MAP = {
    pendaftaran: "PENDAFTARAN",
    pasien: "PASIEN",
    pelayanan: "PELAYANAN"
  };
  let historyCloseTimer = null;
  let reportCloseTimer = null;
  let backdropCloseTimer = null;
  let activeReportFilter = "all";
  let reportSearchQuery = "";
  let currentReportData = null;

  const subpageBar = document.getElementById("subpage-bar");
  const btnBackToMenu = document.getElementById("btn-back-to-menu");
  const subpageTitle = document.getElementById("subpage-title");
  const tabHome = document.getElementById("tab-home");
  const pendaftaranFab = document.getElementById("pendaftaran-fab");
  const btnFooter = document.getElementById("btn-footer");

  let konfigurasi = null;
  let pelayananTab = null;
  let pendaftaranTab = null;
  let pelayananInstanTab = null;
  let vpnProxyTab = null;

  function showMainUI() {
    if (popupBody) popupBody.hidden = false;
    if (btnFooter) {
      btnFooter.hidden = currentTabKey === "home" || !["otomasi", "pelayanan-instan"].includes(currentTabKey);
    }
  }

  function showOfflineScreen(user) {
    if (loginScreen && loginScreen.style.display === "block") return;
    if (mainScreen) mainScreen.hidden = false;
    const name = user?.user_metadata?.full_name ?? user?.email ?? "Petugas";
    if (userName) userName.textContent = name.split(" ")[0];
    if (quotaPopoverName) quotaPopoverName.textContent = name;
  }

  async function setupOffline() {
    if (loginScreen && loginScreen.style.display === "block") return;
    if (quotaValue) quotaValue.textContent = "Aktif (Permanen)";
    showMainUI();
  }

  // Tampilkan antarmuka utama secara langsung dan permanen
  setupOffline();

  function getActiveTabId() {
    return new Promise(resolve => {
      chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => resolve(tab?.id));
    });
  }

  function sendToBackground(msg) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(msg, response => {
          if (chrome.runtime.lastError) {
            resolve({});
          } else {
            resolve(response || {});
          }
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  async function checkDeviceOrSignOut() {
    return true;
  }

  userAvatarBtn?.addEventListener("click", e => {
    e.stopPropagation();
    if (!quotaPopover) return;
    const isHidden = quotaPopover.hidden;
    quotaPopover.hidden = !isHidden;
    userAvatarBtn.setAttribute("aria-expanded", String(isHidden));
  });

  document.addEventListener("click", () => {
    if (quotaPopover && !quotaPopover.hidden) {
      quotaPopover.hidden = true;
      userAvatarBtn?.setAttribute("aria-expanded", "false");
    }
  });

  function switchTab(tabId) {
    currentTabKey = tabId;
    const isHome = tabId === "home";

    if (tabHome) tabHome.hidden = !isHome;
    if (subpageBar) subpageBar.hidden = isHome;
    if (!isHome && subpageTitle) {
      subpageTitle.textContent = TAB_TITLE_MAP[tabId] || tabId.toUpperCase();
    }

    const tabPendaftaran = document.getElementById("tab-pendaftaran");
    const tabOtomasi = document.getElementById("tab-otomasi");
    const tabPengaturan = document.getElementById("tab-pengaturan");
    const tabTools = document.getElementById("tab-tools");
    const tabPelayananInstan = document.getElementById("tab-pelayanan-instan");
    const tabApiTest = document.getElementById("tab-api-test");
    const tabVpnProxy = document.getElementById("tab-vpn-proxy");
    const tabDaftarLayani = document.getElementById("tab-daftar-layani");
    const tabTatalaksanaLanjutan = document.getElementById("tab-tatalaksana-lanjutan");
    const tabScanHasil = document.getElementById("tab-scan-hasil");
    const tabRapihkanData = document.getElementById("tab-rapihkan-data");

    if (tabPendaftaran) tabPendaftaran.hidden = isHome || tabId !== "pendaftaran";
    if (tabOtomasi) tabOtomasi.hidden = isHome || tabId !== "otomasi";
    if (tabPengaturan) tabPengaturan.hidden = isHome || tabId !== "pengaturan";
    if (tabTools) tabTools.hidden = isHome || tabId !== "tools";
    if (tabPelayananInstan) tabPelayananInstan.hidden = isHome || tabId !== "pelayanan-instan";
    if (tabApiTest) tabApiTest.hidden = isHome || tabId !== "api-test";
    if (tabVpnProxy) tabVpnProxy.hidden = isHome || tabId !== "vpn-proxy";
    if (tabDaftarLayani) tabDaftarLayani.hidden = isHome || tabId !== "daftar-layani";
    if (tabTatalaksanaLanjutan) tabTatalaksanaLanjutan.hidden = isHome || tabId !== "tatalaksana-lanjutan";
    if (tabScanHasil) tabScanHasil.hidden = isHome || tabId !== "scan-hasil";
    if (tabRapihkanData) tabRapihkanData.hidden = isHome || tabId !== "rapihkan-data";

    if (tabId === "vpn-proxy" && vpnProxyTab?.refreshUI) {
      try { vpnProxyTab.refreshUI(); } catch (_) { }
    }
    if (tabId === "scan-hasil" && scanHasilTab?.refreshPortalBadge) {
      try { scanHasilTab.refreshPortalBadge(); } catch (_) { }
    }

    if (btnFooter) {
      btnFooter.hidden = isHome || (tabId !== "otomasi" && tabId !== "pelayanan-instan");
      // Hide footer when pelayanan mode not yet selected
      if (tabId === "otomasi" && pelayananTab?.getMode && !pelayananTab.getMode()) {
        btnFooter.hidden = true;
      }
      // Hide footer when pelayanan-instan mode not yet selected
      if (tabId === "pelayanan-instan" && pelayananInstanTab?.getMode && !pelayananInstanTab.getMode()) {
        btnFooter.hidden = true;
      }
    }
    if (pendaftaranFab) {
      pendaftaranFab.hidden = isHome || tabId !== "pendaftaran" || (tabId === "pendaftaran" && pendaftaranTab?.getMode && !pendaftaranTab.getMode());
    }

    try {
      chrome.storage.session.set({ activeTab: tabId });
    } catch (_) { }

    if (tabId === "pelayanan-instan" && pelayananInstanTab) {
      pelayananInstanTab.setFooterButtonsVisibility?.(true);
      if (pelayananInstanTab.initialize) {
        pelayananInstanTab.initialize().then(() => {
          if (currentTabKey !== "pelayanan-instan") return;
          pelayananInstanTab.setFooterButtonsVisibility?.(true);
          if (btnFooter && pelayananInstanTab.getMode?.()) {
            btnFooter.hidden = false;
          }
        }).catch(err => console.warn("pelayananInstan initialize err:", err));
      }
    } else if (pelayananInstanTab) {
      pelayananInstanTab.setFooterButtonsVisibility?.(false);
    }

    try {
      if (typeof renderHistorySidebar === "function") {
        renderHistorySidebar(tabId);
      }
    } catch (e) {
      console.warn("[switchTab] renderHistorySidebar error:", e);
    }

    try {
      if (tabId === "pendaftaran" || tabId === "pelayanan-instan" || tabId === "otomasi") {
        const mapping = TAB_MENU_MAP[tabId];
        if (mapping) currentReportMenu = mapping.menu;
        if (typeof updateReportBadge === "function") updateReportBadge(currentReportMenu);
        const reportSidebar = document.getElementById("report-sidebar");
        if (reportSidebar && reportSidebar.classList.contains("report-sidebar--open")) {
          if (typeof renderReportSidebar === "function") renderReportSidebar(currentReportMenu);
        }
      } else {
        if (typeof updateReportBadge === "function") updateReportBadge(currentReportMenu);
      }
    } catch (e) {
      console.warn("[switchTab] updateReportBadge error:", e);
    }
  }

  // ── Metro Tile & Back Button Click Listeners (Early Binding for Instant Response) ──
  document.querySelectorAll(".metro-tile").forEach(tile => {
    tile.addEventListener("click", () => {
      const targetTab = tile.dataset.tab;
      if (targetTab) switchTab(targetTab);
    });
  });

  document.getElementById("btn-about-app")?.addEventListener("click", () => {
    openAboutAppModal();
  });

  if (btnBackToMenu) {
    btnBackToMenu.addEventListener("click", () => {
      // If inside otomasi with a mode selected, go back to mode picker first
      if (currentTabKey === "otomasi" && pelayananTab?.getMode && pelayananTab.getMode()) {
        pelayananTab.resetMode();
        if (btnFooter) btnFooter.hidden = true;
        return;
      }
      // If inside pendaftaran with a mode selected, go back to category picker first
      if (currentTabKey === "pendaftaran" && pendaftaranTab?.getMode && pendaftaranTab.getMode()) {
        pendaftaranTab.resetMode();
        if (pendaftaranFab) pendaftaranFab.hidden = true;
        return;
      }
      // If inside pelayanan-instan with a mode selected, go back to mode picker first
      if (currentTabKey === "pelayanan-instan" && pelayananInstanTab?.getMode && pelayananInstanTab.getMode()) {
        pelayananInstanTab.resetMode();
        if (btnFooter) btnFooter.hidden = true;
        return;
      }
      switchTab("home");
    });
  }

  // ── Safe Asynchronous Tab Module Initializations ────────────
  try {
    konfigurasi = await initKonfigurasi();
  } catch (err) {
    console.error("[initKonfigurasi] error:", err);
  }

  let fillBtn = null;
  try {
    const toolsRes = initTools({
      checkDeviceOrSignOut,
      getTabId: getActiveTabId,
      getFieldRules: () => (pelayananTab?.getFieldRules ? pelayananTab.getFieldRules() : []),
      getDelay: () => (konfigurasi?.getDelay ? konfigurasi.getDelay() : 1200),
      getStatusMenikah: () => (pelayananTab?.getStatusMenikah ? pelayananTab.getStatusMenikah() : ""),
      triggerFetchData: () => (pelayananTab?.triggerFetchData ? pelayananTab.triggerFetchData() : null)
    });
    fillBtn = toolsRes?.fillBtn;
  } catch (err) {
    console.error("[initTools] error:", err);
  }

  try {
    pelayananTab = await initPelayanan({
      checkDeviceOrSignOut,
      getTabId: getActiveTabId,
      sendToBackground,
      konfigurasi,
      fillBtn
    });
  } catch (err) {
    console.error("[initPelayanan] error:", err);
  }

  try {
    pendaftaranTab = initPendaftaran({ konfigurasi });
  } catch (err) {
    console.error("[initPendaftaran] error:", err);
  }

  try {
    pelayananInstanTab = initPelayananInstan({
      checkDeviceOrSignOut,
      getPendaftaranPatients: () => (pendaftaranTab?.getPatients ? pendaftaranTab.getPatients() : [])
    });
  } catch (err) {
    console.error("[initPelayananInstan] error:", err);
  }

  try {
    initApiTestTab();
  } catch (err) {
    console.error("[initApiTestTab] error:", err);
  }

  try {
    vpnProxyTab = await initVpnProxy();
  } catch (err) {
    console.error("[initVpnProxy] error:", err);
  }

  let daftarLayaniTab = null;
  try {
    daftarLayaniTab = initDaftarLayani();
  } catch (err) {
    console.error("[initDaftarLayani] error:", err);
  }

  try {
    initTatalaksanaLanjutan();
  } catch (err) {
    console.error("[initTatalaksanaLanjutan] error:", err);
  }

  let scanHasilTab = null;
  try {
    scanHasilTab = initScanHasil();
  } catch (err) {
    console.error("[initScanHasil] error:", err);
  }

  try {
    initRapihkanData({
      onSendToTab: async ({ targetTab, category, patients, fileName }) => {
        if (targetTab === "daftar-layani" && daftarLayaniTab?.loadExternalPatients) {
          await daftarLayaniTab.loadExternalPatients({ patients, category, fileName });
          switchTab("daftar-layani");
          window.encoToast?.(`Berhasil kirim ${patients.length} pasien ke One-Stop CKG.`, "success", 2800);
        } else if (targetTab === "pendaftaran" && pendaftaranTab?.loadExternalPatients) {
          await pendaftaranTab.loadExternalPatients({ patients, category, fileName });
          switchTab("pendaftaran");
          window.encoToast?.(`Berhasil kirim ${patients.length} pasien ke Pendaftaran.`, "success", 2800);
        }
      }
    });
  } catch (err) {
    console.error("[initRapihkanData] error:", err);
  }

  const btnToggleHistory = document.getElementById("btn-toggle-history");
  const btnCloseHistory = document.getElementById("btn-close-history");
  const historyBackdrop = document.getElementById("history-backdrop");
  const historyHeaderBadge = document.getElementById("history-header-badge");

  // ── Report Sidebar Manager (Laporan Status & Analisis Error) ───

  const btnToggleReport = document.getElementById("btn-toggle-report");
  const btnCloseReport = document.getElementById("btn-close-report");
  const reportHeaderBadge = document.getElementById("report-header-badge");
  const reportSidebar = document.getElementById("report-sidebar");
  const btnExportReportExcel = document.getElementById("btn-export-report-excel");
  const btnCopyReport = document.getElementById("btn-copy-report");
  const btnClearReport = document.getElementById("btn-clear-report");
  const reportSearchInput = document.getElementById("report-search-input");
  const btnClearReportSearch = document.getElementById("btn-clear-report-search");
  const reportFilterYearEl = document.getElementById("report-filter-year");
  const reportFilterMonthEl = document.getElementById("report-filter-month");
  const reportFilterDateEl = document.getElementById("report-filter-date");
  const btnResetReportDate = document.getElementById("btn-reset-report-date");
  const reportHeaderTimeEl = document.getElementById("report-header-time");

  let reportFilterYear = "all";
  let reportFilterMonth = "all";
  let reportFilterDate = "";

  function openReportDrawer() {
    if (reportCloseTimer) { clearTimeout(reportCloseTimer); reportCloseTimer = null; }
    if (backdropCloseTimer) { clearTimeout(backdropCloseTimer); backdropCloseTimer = null; }
    closeHistoryDrawer({ keepBackdrop: true });
    if (!reportSidebar) return;
    document.querySelectorAll(".report-nav-tab").forEach(t => {
      t.classList.toggle("report-nav-tab--active", t.dataset.reportMenu === currentReportMenu);
    });
    reportSidebar.hidden = false;
    void reportSidebar.offsetWidth;
    reportSidebar.classList.add("report-sidebar--open");
    if (historyBackdrop) {
      historyBackdrop.hidden = false;
      requestAnimationFrame(() => {
        historyBackdrop.classList.add("history-backdrop--open");
      });
    }
    renderReportSidebar(currentReportMenu);
  }

  function closeReportDrawer({ keepBackdrop = false } = {}) {
    if (!reportSidebar) return;
    if (reportCloseTimer) { clearTimeout(reportCloseTimer); reportCloseTimer = null; }
    reportSidebar.classList.remove("report-sidebar--open");
    reportCloseTimer = setTimeout(() => {
      reportCloseTimer = null;
      if (!reportSidebar.classList.contains("report-sidebar--open")) {
        reportSidebar.hidden = true;
      }
    }, 240);
    if (historyBackdrop && !keepBackdrop) {
      const historySidebar = document.getElementById("history-sidebar");
      if (!historySidebar?.classList.contains("history-sidebar--open")) {
        if (backdropCloseTimer) { clearTimeout(backdropCloseTimer); backdropCloseTimer = null; }
        historyBackdrop.classList.remove("history-backdrop--open");
        backdropCloseTimer = setTimeout(() => {
          backdropCloseTimer = null;
          if (!reportSidebar.classList.contains("report-sidebar--open") && !historySidebar?.classList.contains("history-sidebar--open")) {
            historyBackdrop.hidden = true;
          }
        }, 240);
      }
    }
  }

  if (btnToggleReport) {
    btnToggleReport.addEventListener("click", () => {
      if (reportSidebar && reportSidebar.classList.contains("report-sidebar--open")) {
        closeReportDrawer();
      } else {
        openReportDrawer();
      }
    });
  }

  if (btnCloseReport) {
    btnCloseReport.addEventListener("click", closeReportDrawer);
  }

  // Nav tabs inside report
  document.querySelectorAll(".report-nav-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".report-nav-tab").forEach(t => t.classList.remove("report-nav-tab--active"));
      tab.classList.add("report-nav-tab--active");
      const target = tab.dataset.reportMenu;
      if (target) {
        currentReportMenu = target;
        renderReportSidebar(currentReportMenu);
      }
    });
  });

  // Filter chips inside report
  document.querySelectorAll(".report-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".report-chip").forEach(c => c.classList.remove("report-chip--active"));
      chip.classList.add("report-chip--active");
      activeReportFilter = chip.dataset.filter || "all";
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  });

  // Search input inside report dengan debounce agar tidak freeze saat mengetik
  let reportSearchDebounceTimer = null;
  if (reportSearchInput) {
    reportSearchInput.addEventListener("input", e => {
      if (reportSearchDebounceTimer) clearTimeout(reportSearchDebounceTimer);
      reportSearchDebounceTimer = setTimeout(() => {
        reportSearchQuery = (e.target.value || "").trim().toLowerCase();
        if (btnClearReportSearch) btnClearReportSearch.hidden = !reportSearchQuery;
        reportCurrentPage = 1;
        renderReportItemsList();
      }, 200);
    });
  }

  if (btnClearReportSearch && reportSearchInput) {
    btnClearReportSearch.addEventListener("click", () => {
      reportSearchInput.value = "";
      reportSearchQuery = "";
      btnClearReportSearch.hidden = true;
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  }

  // Filter waktu: Tahun, Bulan, Tanggal
  if (reportFilterYearEl) {
    reportFilterYearEl.addEventListener("change", e => {
      reportFilterYear = e.target.value;
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  }
  if (reportFilterMonthEl) {
    reportFilterMonthEl.addEventListener("change", e => {
      reportFilterMonth = e.target.value;
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  }
  if (reportFilterDateEl) {
    reportFilterDateEl.addEventListener("change", e => {
      reportFilterDate = e.target.value;
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  }
  if (btnResetReportDate) {
    btnResetReportDate.addEventListener("click", () => {
      reportFilterYear = "all";
      reportFilterMonth = "all";
      reportFilterDate = "";
      if (reportFilterYearEl) reportFilterYearEl.value = "all";
      if (reportFilterMonthEl) reportFilterMonthEl.value = "all";
      if (reportFilterDateEl) reportFilterDateEl.value = "";
      reportCurrentPage = 1;
      renderReportItemsList();
    });
  }

  // Export report to Excel (.xlsx)
  if (btnExportReportExcel) {
    btnExportReportExcel.addEventListener("click", () => {
      if (!currentReportData || !currentReportData.items?.length) {
        alert("Belum ada data laporan untuk diunduh.");
        return;
      }
      exportReportToExcel(currentReportData);
    });
  }

  // Copy report summary text
  if (btnCopyReport) {
    btnCopyReport.addEventListener("click", async () => {
      if (!currentReportData || !currentReportData.items?.length) {
        alert("Belum ada data laporan untuk disalin.");
        return;
      }
      const ok = await copyReportSummary(currentReportData);
      if (ok) {
        const origTitle = btnCopyReport.title;
        btnCopyReport.title = "Tersalin ke Clipboard!";
        btnCopyReport.style.borderColor = "#10b981";
        btnCopyReport.style.color = "#10b981";
        setTimeout(() => {
          btnCopyReport.title = origTitle;
          btnCopyReport.style.borderColor = "";
          btnCopyReport.style.color = "";
        }, 1800);
      }
    });
  }

  // Clear / Delete All report & active queue for the selected report menu
  if (btnClearReport) {
    btnClearReport.addEventListener("click", async () => {
      if (await encoConfirm(`Bersihkan seluruh laporan dan riwayat untuk menu ${currentReportMenu.toUpperCase()}?`, { title: "Bersihkan Laporan", confirmText: "Bersihkan Semua", danger: true })) {
        reportRenderGen++;
        cachedBadgeStats = null;
        cachedBadgeMenu = null;
        cachedBadgeTime = 0;
        currentReportData = {
          menu: currentReportMenu,
          items: [],
          stats: { total: 0, success: 0, error: 0, warning: 0, pending: 0 },
          reportTimestamp: ""
        };
        const sOk = document.getElementById("report-stat-success");
        const sErr = document.getElementById("report-stat-error");
        const sWarn = document.getElementById("report-stat-warning");
        const sTot = document.getElementById("report-stat-total");
        if (sOk) sOk.textContent = "0";
        if (sErr) sErr.textContent = "0";
        if (sWarn) sWarn.textContent = "0";
        if (sTot) sTot.textContent = "0";
        renderReportItemsList();

        await clearHistory(currentReportMenu);
        await renderReportSidebar(currentReportMenu);
        await updateReportBadge(currentReportMenu);
        renderHistorySidebar(currentTabKey);
      }
    });
  }

  let cachedBadgeStats = null;
  let cachedBadgeMenu = null;
  let cachedBadgeTime = 0;

  async function updateReportBadge(menu = currentReportMenu) {
    try {
      if (!reportHeaderBadge) return;
      const now = Date.now();
      // Cache statistik badge selama 1.5 detik agar tidak membebani saat otomasi berlangsung
      if (cachedBadgeStats && cachedBadgeMenu === menu && (now - cachedBadgeTime < 1500)) {
        applyBadgeStats(cachedBadgeStats);
        return;
      }

      let stats = { total: 0, success: 0, error: 0, warning: 0 };
      const storageArea = chrome.storage?.session || chrome.storage?.local;

      if (menu === "pendaftaran") {
        const { pendaftaranPatients = [] } = await storageArea.get("pendaftaranPatients");
        stats.total = pendaftaranPatients.length;
        for (let i = 0; i < pendaftaranPatients.length; i++) {
          const st = pendaftaranPatients[i]._status;
          if (st === "done") stats.success++;
          else if (st === "error" || st === "invalid-nik") stats.error++;
          else if (st === "already-screened") stats.warning++;
        }
      } else if (menu === "pasien") {
        const { "pelayanan-instan-records": curRecs = [] } = await storageArea.get("pelayanan-instan-records");
        stats.total = curRecs.length;
        for (let i = 0; i < curRecs.length; i++) {
          const st = curRecs[i]._status || curRecs[i].status;
          if (st === "done" || st === "DONE_PELAYANAN") stats.success++;
          else if (st === "error" || st === "SERVER_ERROR" || st === "MISSING") stats.error++;
          else if (st === "already-screened" || st === "ALREADY_SCREENED") stats.warning++;
        }
      } else {
        const data = await getReportData(menu);
        stats = data.stats;
      }

      cachedBadgeStats = stats;
      cachedBadgeMenu = menu;
      cachedBadgeTime = now;
      applyBadgeStats(stats);
    } catch (err) {
      console.warn("[updateReportBadge] error:", err);
    }
  }

  function applyBadgeStats(stats) {
    if (!reportHeaderBadge) return;
    if (stats.error > 0) {
      reportHeaderBadge.textContent = stats.error;
      reportHeaderBadge.hidden = false;
      reportHeaderBadge.classList.add("report-header-badge--has-error");
      reportHeaderBadge.title = `${stats.error} data mengalami error/gagal`;
    } else if (stats.total > 0) {
      reportHeaderBadge.textContent = stats.success > 0 ? stats.success : stats.total;
      reportHeaderBadge.hidden = false;
      reportHeaderBadge.classList.remove("report-header-badge--has-error");
      reportHeaderBadge.title = `${stats.success}/${stats.total} data selesai`;
    } else {
      reportHeaderBadge.hidden = true;
    }
  }

  const REPORT_PAGE_SIZE = 3;
  let reportCurrentPage = 1;
  const HISTORY_PAGE_SIZE = 3;
  let historyCurrentPage = 1;
  let historyLastMenu = "";

  function buildPaginationBar({ currentPage, totalPages, totalItems, unitLabel, onPageChange }) {
    const pagerWrap = document.createElement("div");
    pagerWrap.style.cssText = "display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 4px 12px;";

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px;";

    const makePageBtn = (label, targetPage, { active = false, disabled = false } = {}) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.disabled = disabled;
      b.style.cssText = [
        "min-width: 28px",
        "height: 26px",
        "padding: 0 7px",
        "border-radius: 7px",
        "font-size: 11px",
        "font-weight: 700",
        `cursor: ${disabled ? "not-allowed" : "pointer"}`,
        `opacity: ${disabled ? "0.4" : "1"}`,
        active
          ? "background: linear-gradient(135deg, #0ea5e9, #2563eb); color: #ffffff; border: 1px solid #38bdf8;"
          : "background: rgba(30, 41, 59, 0.85); color: #cbd5e1; border: 1px solid rgba(56, 189, 248, 0.22);"
      ].join(";");
      if (!disabled && !active) {
        b.addEventListener("click", () => onPageChange(targetPage));
      }
      return b;
    };

    btnRow.appendChild(makePageBtn("‹", currentPage - 1, { disabled: currentPage <= 1 }));

    const pages = [];
    if (totalPages <= 7) {
      for (let p = 1; p <= totalPages; p++) pages.push(p);
    } else {
      pages.push(1);
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      if (start > 2) pages.push("...");
      for (let p = start; p <= end; p++) pages.push(p);
      if (end < totalPages - 1) pages.push("...");
      pages.push(totalPages);
    }

    pages.forEach(p => {
      if (p === "...") {
        const dots = document.createElement("span");
        dots.textContent = "…";
        dots.style.cssText = "color: #64748b; font-size: 11px; padding: 0 3px;";
        btnRow.appendChild(dots);
      } else {
        btnRow.appendChild(makePageBtn(String(p), p, { active: p === currentPage }));
      }
    });

    btnRow.appendChild(makePageBtn("›", currentPage + 1, { disabled: currentPage >= totalPages }));

    const info = document.createElement("div");
    info.style.cssText = "font-size: 10px; color: #94a3b8;";
    info.textContent = `Halaman ${currentPage} / ${totalPages} (${totalItems} ${unitLabel})`;

    pagerWrap.appendChild(btnRow);
    pagerWrap.appendChild(info);
    return pagerWrap;
  }

  function renderReportItemsList() {
    const listEl = document.getElementById("report-list");
    const emptyEl = document.getElementById("report-empty");
    if (!listEl || !emptyEl || !currentReportData) return;

    if (reportHeaderTimeEl) {
      reportHeaderTimeEl.textContent = currentReportData.reportTimestamp ? `🕒 ${currentReportData.reportTimestamp}` : "";
    }

    let items = currentReportData.items || [];

    // Filter by category
    if (activeReportFilter === "error") {
      items = items.filter(i => i.isError);
    } else if (activeReportFilter === "success") {
      items = items.filter(i => i.isSuccess);
    } else if (activeReportFilter === "warning") {
      items = items.filter(i => i.isWarning);
    }

    // Filter by search query
    if (reportSearchQuery) {
      items = items.filter(i =>
        (i.nama && i.nama.toLowerCase().includes(reportSearchQuery)) ||
        (i.nik && i.nik.includes(reportSearchQuery)) ||
        (i.sekolah && i.sekolah.toLowerCase().includes(reportSearchQuery)) ||
        (i.reason && i.reason.toLowerCase().includes(reportSearchQuery)) ||
        (i.tanggalInput && i.tanggalInput.toLowerCase().includes(reportSearchQuery)) ||
        (i.faskesPemeriksa && i.faskesPemeriksa.toLowerCase().includes(reportSearchQuery))
      );
    }

    // Filter by Tahun (ringan tanpa JSON.stringify)
    if (reportFilterYear !== "all") {
      items = items.filter(i => {
        const dStr = `${i.tanggalInput || ""} ${i.waktuEksekusi || ""}`;
        return dStr.includes(reportFilterYear);
      });
    }

    // Filter by Bulan (01 - 12)
    if (reportFilterMonth !== "all") {
      const mNames = ["", "jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"];
      const mIdx = parseInt(reportFilterMonth, 10);
      const mStr = mNames[mIdx];
      items = items.filter(i => {
        const dStr = `${i.tanggalInput || ""} ${i.waktuEksekusi || ""}`.toLowerCase();
        return dStr.includes(`-${reportFilterMonth}-`) ||
               dStr.includes(`/${reportFilterMonth}/`) ||
               dStr.includes(`/${mIdx}/`) ||
               (mStr && dStr.includes(mStr));
      });
    }

    // Filter by Tanggal spesifik (YYYY-MM-DD)
    if (reportFilterDate) {
      const [y, m, d] = reportFilterDate.split("-");
      const ddmmyyyy = `${d}/${m}/${y}`;
      const ddmmyyyyDash = `${d}-${m}-${y}`;
      items = items.filter(i => {
        const dStr = `${i.tanggalInput || ""} ${i.waktuEksekusi || ""}`;
        return dStr.includes(reportFilterDate) || dStr.includes(ddmmyyyy) || dStr.includes(ddmmyyyyDash);
      });
    }

    if (!items.length) {
      listEl.innerHTML = "";
      listEl.hidden = true;
      emptyEl.hidden = false;
      const titleEl = emptyEl.querySelector(".report-empty-title");
      const descEl = emptyEl.querySelector(".report-empty-desc");
      if (currentReportData.items.length === 0) {
        if (titleEl) titleEl.textContent = "Belum Ada Data Laporan";
        if (descEl) descEl.textContent = "Upload file Excel atau mulai proses otomasi untuk melihat laporan keberhasilan dan rincian error.";
      } else {
        if (titleEl) titleEl.textContent = "Tidak Ada Hasil Filter";
        if (descEl) descEl.textContent = "Tidak ada data yang sesuai dengan pencarian atau filter yang dipilih.";
      }
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = "";

    const totalPages = Math.max(1, Math.ceil(items.length / REPORT_PAGE_SIZE));
    if (reportCurrentPage > totalPages) reportCurrentPage = totalPages;
    if (reportCurrentPage < 1) reportCurrentPage = 1;
    const startIndex = (reportCurrentPage - 1) * REPORT_PAGE_SIZE;
    const itemsToRender = items.slice(startIndex, startIndex + REPORT_PAGE_SIZE);

    // Gunakan DocumentFragment untuk 1x batch paint ke browser
    const fragment = document.createDocumentFragment();

    itemsToRender.forEach(item => {
      const card = document.createElement("div");
      let cardTypeClass = "report-card--idle";
      if (item.isSuccess) cardTypeClass = "report-card--success";
      else if (item.isError) cardTypeClass = "report-card--error";
      else if (item.isWarning) cardTypeClass = "report-card--warning";
      else if (item.isPending) cardTypeClass = "report-card--progress";

      card.className = `report-card ${cardTypeClass}`;

      let reasonBoxClass = "report-reason-box--neutral";
      let reasonIcon = "ℹ️";
      let reasonTitle = "Status:";
      if (item.isError) {
        reasonBoxClass = "report-reason-box--error";
        reasonIcon = "⚠️";
        reasonTitle = "Penyebab Error:";
      } else if (item.isWarning) {
        reasonBoxClass = "report-reason-box--warning";
        reasonIcon = "⚠️";
        reasonTitle = "Keterangan:";
      } else if (item.isSuccess) {
        reasonBoxClass = "report-reason-box--success";
        reasonIcon = "✅";
        reasonTitle = "Hasil Pemeriksaan:";
      }

      let warningExtra = "";
      if (item.isWarning) {
        const hasTgl = item.tanggalInput && item.tanggalInput !== "-";
        const hasFaskes = item.faskesPemeriksa && item.faskesPemeriksa !== "-";
        warningExtra = `
          <div class="report-info-pill-row">
            ${hasFaskes ? `<span class="report-info-pill">🏥 Puskesmas pemeriksa: <strong>${item.faskesPemeriksa}</strong></span>` : ''}
            <span class="report-info-pill">📅 Tanggal pemeriksaan: <strong>${hasTgl ? item.tanggalInput : 'Belum terekam (Diproses sebelum update)'}</strong></span>
            ${item.layanan ? `<span class="report-info-pill">🩺 Layanan: <strong>${item.layanan}</strong></span>` : ''}
          </div>
        `;
      }

      const _escR = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      card.innerHTML = `
        <div class="report-card__header">
          <div class="report-card__title-row">
            <span class="report-card__num">#${_escR(item.index)}</span>
            <span class="report-card__name" title="${_escR(item.nama)}">${_escR(item.nama)}</span>
          </div>
          <span class="badge ${_escR(item.badgeClass)}">${_escR(item.statusLabel)}</span>
        </div>
        <div class="report-card__meta-row">
          <div class="report-card__meta-item">
            <span>NIK:</span>
            <strong class="report-card__meta-nik">${_escR(item.nik)}</strong>
          </div>
          ${item.category ? `<div class="report-card__meta-item"><span>Kat:</span> <strong>${_escR(item.category)}</strong></div>` : ""}
          ${item.sekolah ? `<div class="report-card__meta-item"><span>Sekolah:</span> <strong>${_escR(item.sekolah)}</strong></div>` : ""}
          ${item.ticketNumber ? `<div class="report-card__ticket"><span>Tiket:</span> #${_escR(item.ticketNumber)}</div>` : ""}
          <div class="report-card__meta-item" style="color: #64748b; font-size: 10px;">
            <span>🕒</span> <span>${_escR(item.waktuEksekusi || '')}</span>
          </div>
        </div>
        <div class="report-reason-box ${reasonBoxClass}">
          <span class="report-reason-icon">${reasonIcon}</span>
          <div class="report-reason-text">
            <strong class="report-reason-title">${_escR(reasonTitle)}</strong>
            <span>${_escR(item.reason)}</span>
            ${warningExtra}
          </div>
        </div>
      `;

      fragment.appendChild(card);
    });

    listEl.appendChild(fragment);

    if (totalPages > 1) {
      const pager = buildPaginationBar({
        currentPage: reportCurrentPage,
        totalPages,
        totalItems: items.length,
        unitLabel: "pasien",
        onPageChange: (targetPage) => {
          reportCurrentPage = targetPage;
          renderReportItemsList();
          listEl.scrollTop = 0;
        }
      });
      pager.id = "report-pagination-wrap";
      listEl.appendChild(pager);
    }
  }

  let reportRenderGen = 0;

  async function renderReportSidebar(menu = currentReportMenu) {
    const myGen = ++reportRenderGen;
    try {
      currentReportMenu = menu;

      // Sync active nav tab
      document.querySelectorAll(".report-nav-tab").forEach(tab => {
        tab.classList.toggle("report-nav-tab--active", tab.dataset.reportMenu === menu);
      });

      const subTitleEl = document.getElementById("report-header-subtitle");
      if (subTitleEl) {
        subTitleEl.textContent = `Analisis: ${menu.toUpperCase()}`;
      }

      const data = await getReportData(menu);
      if (myGen !== reportRenderGen) return;

      currentReportData = data;
      const { stats, sourceName } = currentReportData;

      // Update metric numbers
      const statSuccessEl = document.getElementById("report-stat-success");
      const statErrorEl = document.getElementById("report-stat-error");
      const statWarningEl = document.getElementById("report-stat-warning");
      const statTotalEl = document.getElementById("report-stat-total");
      const footerSummaryEl = document.getElementById("report-footer-summary");

      if (statSuccessEl) statSuccessEl.textContent = stats.success;
      if (statErrorEl) statErrorEl.textContent = stats.error;
      if (statWarningEl) statWarningEl.textContent = stats.warning;
      if (statTotalEl) statTotalEl.textContent = stats.total;
      if (footerSummaryEl) footerSummaryEl.textContent = `Sumber: ${sourceName} (${stats.total} Pasien)`;

      updateReportBadge(menu);
      reportCurrentPage = 1;
      renderReportItemsList();
    } catch (err) {
      console.warn("[renderReportSidebar] error:", err);
    }
  }

  function openHistoryDrawer() {
    if (historyCloseTimer) { clearTimeout(historyCloseTimer); historyCloseTimer = null; }
    if (backdropCloseTimer) { clearTimeout(backdropCloseTimer); backdropCloseTimer = null; }
    closeReportDrawer({ keepBackdrop: true });
    const sidebar = document.getElementById("history-sidebar");
    if (!sidebar) return;
    sidebar.hidden = false;
    void sidebar.offsetWidth;
    sidebar.classList.add("history-sidebar--open");
    if (historyBackdrop) {
      historyBackdrop.hidden = false;
      requestAnimationFrame(() => {
        historyBackdrop.classList.add("history-backdrop--open");
      });
    }
    renderHistorySidebar(currentTabKey);
    // Sinkronkan data sesi terbaru dari ckgbankot Cloud R2 langsung
    const syncMenu = currentMenu;
    syncCloudR2History(syncMenu, true).then(() => {
      if (sidebar.classList.contains("history-sidebar--open") && currentMenu === syncMenu) {
        renderHistorySidebar(currentTabKey, { menuOverride: syncMenu });
      }
    }).catch(() => {});
  }

  function closeHistoryDrawer({ keepBackdrop = false } = {}) {
    const sidebar = document.getElementById("history-sidebar");
    if (!sidebar) return;
    if (historyCloseTimer) { clearTimeout(historyCloseTimer); historyCloseTimer = null; }
    sidebar.classList.remove("history-sidebar--open");
    historyCloseTimer = setTimeout(() => {
      historyCloseTimer = null;
      if (!sidebar.classList.contains("history-sidebar--open")) {
        sidebar.hidden = true;
      }
    }, 240);
    if (historyBackdrop && !keepBackdrop) {
      const reportSidebar = document.getElementById("report-sidebar");
      if (!reportSidebar?.classList.contains("report-sidebar--open")) {
        if (backdropCloseTimer) { clearTimeout(backdropCloseTimer); backdropCloseTimer = null; }
        historyBackdrop.classList.remove("history-backdrop--open");
        backdropCloseTimer = setTimeout(() => {
          backdropCloseTimer = null;
          if (!sidebar.classList.contains("history-sidebar--open") && !reportSidebar?.classList.contains("report-sidebar--open")) {
            historyBackdrop.hidden = true;
          }
        }, 240);
      }
    }
  }

  if (btnToggleHistory) {
    btnToggleHistory.addEventListener("click", () => {
      const sidebar = document.getElementById("history-sidebar");
      if (sidebar && sidebar.classList.contains("history-sidebar--open")) {
        closeHistoryDrawer();
      } else {
        openHistoryDrawer();
      }
    });
  }

  if (btnCloseHistory) {
    btnCloseHistory.addEventListener("click", closeHistoryDrawer);
  }

  document.querySelectorAll(".history-nav-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      const targetMenu = tab.dataset.historyMenu;
      if (!targetMenu) return;
      currentMenu = targetMenu;
      historyCurrentPage = 1;
      renderHistorySidebar(currentTabKey, { menuOverride: targetMenu });
      const sidebar = document.getElementById("history-sidebar");
      syncCloudR2History(targetMenu, false).then(() => {
        if (sidebar?.classList.contains("history-sidebar--open") && currentMenu === targetMenu) {
          renderHistorySidebar(currentTabKey, { menuOverride: targetMenu });
        }
      }).catch(() => {});
    });
  });

  if (historyBackdrop) {
    historyBackdrop.addEventListener("click", () => {
      closeHistoryDrawer();
      closeReportDrawer();
    });
  }

  let historyRenderGen = 0;

  async function renderHistorySidebar(tabKey, { menuOverride } = {}) {
    const myGen = ++historyRenderGen;
    const mapping = TAB_MENU_MAP[tabKey];
    const isApk = isAndroidApkMode();
    const sidebar = document.getElementById("history-sidebar");
    const historyList = document.getElementById("history-list");
    const historyEmpty = document.getElementById("history-empty");
    const activeBadge = document.getElementById("history-active-badge");
    const countBadge = document.getElementById("history-count-badge");

    if (!mapping && !isApk && !isDesktopAppMode()) {
      document.body.classList.remove("has-history-sidebar");
      if (btnToggleHistory) btnToggleHistory.hidden = true;
      closeHistoryDrawer();
      return;
    }

    if (menuOverride) {
      currentMenu = menuOverride;
    } else if (mapping) {
      currentMenu = mapping.menu;
    } else if (!MENU_LABEL_MAP[currentMenu]) {
      currentMenu = "pendaftaran";
    }

    if (btnToggleHistory) btnToggleHistory.hidden = false;
    document.body.classList.add("has-history-sidebar");
    if (activeBadge) {
      activeBadge.textContent = (mapping && !menuOverride) ? mapping.label : (MENU_LABEL_MAP[currentMenu] || currentMenu.toUpperCase());
    }
    document.querySelectorAll(".history-nav-tab").forEach(t => {
      t.classList.toggle("report-nav-tab--active", t.dataset.historyMenu === currentMenu);
    });

    const [list, activeId] = await Promise.all([
      getLocalHistory(currentMenu),
      getActiveLogId(currentMenu)
    ]);
    if (myGen !== historyRenderGen) return;

    const count = list?.length || 0;
    if (countBadge) countBadge.textContent = `${count} Sesi`;
    if (historyHeaderBadge) {
      historyHeaderBadge.textContent = count;
      historyHeaderBadge.hidden = count === 0;
    }

    if (!list || list.length === 0) {
      if (historyEmpty) historyEmpty.hidden = false;
      if (historyList) {
        historyList.innerHTML = "";
        historyList.hidden = true;
      }
      return;
    }

    if (historyEmpty) historyEmpty.hidden = true;
    if (historyList) historyList.hidden = false;
    if (!historyList) return;

    if (historyLastMenu !== currentMenu) {
      historyLastMenu = currentMenu;
      historyCurrentPage = 1;
    }

    const totalPages = Math.max(1, Math.ceil(list.length / HISTORY_PAGE_SIZE));
    if (historyCurrentPage > totalPages) historyCurrentPage = totalPages;
    if (historyCurrentPage < 1) historyCurrentPage = 1;
    const startIndex = (historyCurrentPage - 1) * HISTORY_PAGE_SIZE;
    const pageList = list.slice(startIndex, startIndex + HISTORY_PAGE_SIZE);

    historyList.innerHTML = "";

    pageList.forEach(entry => {
      const card = document.createElement("div");
      const isActive = entry.id === activeId;
      card.className = `history-card${isActive ? " history-card--active" : ""}`;
      card.dataset.id = entry.id;

      // Top row: Date + Live badge + Delete
      const topRow = document.createElement("div");
      topRow.className = "history-card__top";

      const dateRow = document.createElement("div");
      dateRow.className = "history-card__date-row";
      dateRow.innerHTML = `
        <svg class="history-card__date-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        <span class="history-card__date">${entry.dateStr || "—"}</span>
        ${isActive ? `<span class="history-card__badge-live"><span class="history-card__live-dot"></span>LIVE</span>` : ""}
      `;

      const btnDelete = document.createElement("button");
      btnDelete.type = "button";
      btnDelete.className = "history-card__btn-delete";
      btnDelete.title = "Hapus log ini";
      btnDelete.innerHTML = `
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      `;
      btnDelete.addEventListener("click", async e => {
        e.stopPropagation();
        if (await encoConfirm("Hapus catatan log ini?", { title: "Hapus Log", confirmText: "Hapus", danger: true })) {
          await deleteLogEntry(currentMenu, entry.id);
          renderHistorySidebar(currentTabKey);
          updateReportBadge(currentMenu);
        }
      });

      topRow.appendChild(dateRow);
      topRow.appendChild(btnDelete);

      // File name row
      const _escH = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      const fileRow = document.createElement("div");
      fileRow.className = "history-card__file";
      fileRow.innerHTML = `
        <svg class="history-card__file-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
        </svg>
        <span class="history-card__file-name" title="${_escH(entry.fileName || "File Excel")}">${_escH(entry.fileName || "File Excel")}</span>
      `;

      // Stats Grid
      const statsGrid = document.createElement("div");
      if (currentMenu === "pendaftaran") {
        statsGrid.className = "history-card__stats history-card__stats--pendaftaran";
        statsGrid.innerHTML = `
          <div class="history-stat-badge history-stat-badge--success" title="Selesai Daftar">
            <span class="history-stat-num">${entry.berhasil || 0}</span>
            <span class="history-stat-label">Selesai Daftar</span>
          </div>
          <div class="history-stat-badge history-stat-badge--pernah-input" title="Sudah Daftar / Pernah Input">
            <span class="history-stat-num">${entry.pernahInput || 0}</span>
            <span class="history-stat-label">Sudah Daftar</span>
          </div>
          <div class="history-stat-badge history-stat-badge--failed" title="Error / Tidak Valid">
            <span class="history-stat-num">${entry.gagal || 0}</span>
            <span class="history-stat-label">Error</span>
          </div>
        `;
      } else {
        statsGrid.className = "history-card__stats";
        statsGrid.innerHTML = `
          <div class="history-stat-badge history-stat-badge--success" title="Jumlah Berhasil / Selesai">
            <span class="history-stat-num">${entry.berhasil || 0}</span>
            <span class="history-stat-label">Selesai</span>
          </div>
          <div class="history-stat-badge history-stat-badge--failed" title="Jumlah Gagal">
            <span class="history-stat-num">${entry.gagal || 0}</span>
            <span class="history-stat-label">Gagal</span>
          </div>
          <div class="history-stat-badge history-stat-badge--partial" title="Selesai sebagian">
            <span class="history-stat-num">${entry.sebagian || 0}</span>
            <span class="history-stat-label">Sebagian</span>
          </div>
          <div class="history-stat-badge history-stat-badge--pernah-input" title="Pernah di input / Sudah terdaftar">
            <span class="history-stat-num">${entry.pernahInput || 0}</span>
            <span class="history-stat-label">Pernah Input</span>
          </div>
        `;
      }

      // Footer row: Total + Action wrap (Sedang Aktif + Akhiri Sesi or Lanjutkan)
      const footerRow = document.createElement("div");
      footerRow.className = "history-card__footer";
      footerRow.innerHTML = `
        <span class="history-card__total">Total: <strong>${entry.total || 0}</strong></span>
      `;

      const actionWrap = document.createElement("div");
      actionWrap.className = "history-card__action-wrap";

      const btnResume = document.createElement("button");
      btnResume.type = "button";
      btnResume.className = `btn-resume-log${isActive ? " btn-resume-log--active" : ""}`;
      btnResume.innerHTML = `
        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="5 3 19 12 5 21 5 3"></polygon>
        </svg>
        <span>${isActive ? "Sedang Aktif" : "Lanjutkan"}</span>
      `;

      btnResume.addEventListener("click", async () => {
        let resumed = false;
        if (currentTabKey === "daftar-layani" && daftarLayaniTab?.resumeFromLog) {
          resumed = await daftarLayaniTab.resumeFromLog(entry);
        } else if (currentMenu === "pendaftaran" && pendaftaranTab?.resumeFromLog) {
          resumed = await pendaftaranTab.resumeFromLog(entry);
        } else if (currentMenu === "pasien" && pelayananInstanTab?.resumeFromLog) {
          resumed = await pelayananInstanTab.resumeFromLog(entry);
        } else if (currentMenu === "pelayanan" && pelayananTab?.resumeFromLog) {
          resumed = await pelayananTab.resumeFromLog(entry);
        }
        if (resumed) {
          renderHistorySidebar(currentTabKey);
          closeHistoryDrawer();
          if (currentTabKey === "home") {
            const targetTab = currentMenu === "pendaftaran" ? "pendaftaran" : currentMenu === "pasien" ? "pelayanan-instan" : "otomasi";
            switchTab(targetTab);
          }
        }
      });

      actionWrap.appendChild(btnResume);

      if (isActive) {
        const btnEndSession = document.createElement("button");
        btnEndSession.type = "button";
        btnEndSession.className = "btn-end-session";
        btnEndSession.title = "Akhiri sesi aktif ini dan reset untuk memulai sesi baru";
        btnEndSession.innerHTML = `
          <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="4" width="16" height="16" rx="2" />
          </svg>
          <span>Akhiri Sesi</span>
        `;
        btnEndSession.addEventListener("click", async e => {
          e.stopPropagation();
          await handleEndSessionClick(currentMenu);
        });
        actionWrap.appendChild(btnEndSession);
      }

      footerRow.appendChild(actionWrap);

      card.appendChild(topRow);
      card.appendChild(fileRow);
      card.appendChild(statsGrid);
      card.appendChild(footerRow);

      historyList.appendChild(card);
    });

    if (totalPages > 1) {
      const pager = buildPaginationBar({
        currentPage: historyCurrentPage,
        totalPages,
        totalItems: list.length,
        unitLabel: "sesi",
        onPageChange: (targetPage) => {
          historyCurrentPage = targetPage;
          renderHistorySidebar(tabKey);
          historyList.scrollTop = 0;
        }
      });
      pager.id = "history-pagination-wrap";
      historyList.appendChild(pager);
    }
  }

  const btnNewSession = document.getElementById("btn-new-session");

  async function handleNewSessionClick() {
    if (currentMenu === "pasien") {
      const { pelayananRunning } = await chrome.storage.session.get("pelayananRunning");
      if (pelayananRunning) {
        alert("Otomasi sedang berjalan. Hentikan otomasi terlebih dahulu sebelum membuat sesi baru.");
        return;
      }
    } else if (currentMenu === "pendaftaran") {
      const { pendaftaranRunning } = await chrome.storage.session.get("pendaftaranRunning");
      if (pendaftaranRunning) {
        alert("Otomasi sedang berjalan. Hentikan otomasi terlebih dahulu sebelum membuat sesi baru.");
        return;
      }
    }

    const customName = await encoPrompt("Masukkan nama untuk sesi ini (opsional):", "", { title: "Buat Sesi Baru" });
    if (customName === null) return; // User batalkan

    let created = false;
    if (currentMenu === "pendaftaran" && pendaftaranTab?.createNewSession) {
      created = await pendaftaranTab.createNewSession(customName.trim());
    } else if (currentMenu === "pasien" && pelayananInstanTab?.createNewSession) {
      created = await pelayananInstanTab.createNewSession(customName.trim());
    } else if (currentMenu === "pelayanan" && pelayananTab?.createNewSession) {
      created = await pelayananTab.createNewSession(customName.trim());
    }

    if (created) {
      renderHistorySidebar(currentTabKey);
    }
  }

  async function handleEndSessionClick(menu) {
    if (menu === "pasien") {
      const { pelayananRunning } = await chrome.storage.session.get("pelayananRunning");
      if (pelayananRunning) {
        alert("Otomasi sedang berjalan. Hentikan otomasi terlebih dahulu sebelum mengakhiri sesi.");
        return;
      }
    } else if (menu === "pendaftaran") {
      const { pendaftaranRunning } = await chrome.storage.session.get("pendaftaranRunning");
      if (pendaftaranRunning) {
        alert("Otomasi sedang berjalan. Hentikan otomasi terlebih dahulu sebelum mengakhiri sesi.");
        return;
      }
    } else if (menu === "pelayanan") {
      const { otomasiRunning } = await chrome.storage.session.get("otomasiRunning");
      if (otomasiRunning) {
        alert("Otomasi sedang berjalan. Hentikan otomasi terlebih dahulu sebelum mengakhiri sesi.");
        return;
      }
    }

    const confirmEnd = await encoConfirm("Akhiri sesi aktif ini? Riwayat sesi akan tetap tersimpan dan bot siap memulai sesi baru.", { title: "Akhiri Sesi", confirmText: "Akhiri", danger: true });
    if (!confirmEnd) return;

    let ended = false;
    if (menu === "pendaftaran" && pendaftaranTab?.endActiveSession) {
      ended = await pendaftaranTab.endActiveSession();
    } else if (menu === "pasien" && pelayananInstanTab?.endActiveSession) {
      ended = await pelayananInstanTab.endActiveSession();
    } else if (menu === "pelayanan" && pelayananTab?.endActiveSession) {
      ended = await pelayananTab.endActiveSession();
    }

    if (ended) {
      renderHistorySidebar(currentTabKey);
    }
  }

  if (btnNewSession) btnNewSession.addEventListener("click", handleNewSessionClick);

  const btnClearHistory = document.getElementById("btn-clear-history");
  if (btnClearHistory) {
    btnClearHistory.addEventListener("click", async () => {
      if (await encoConfirm(`Bersihkan semua log history untuk menu ${currentMenu.toUpperCase()}?`, { title: "Bersihkan Riwayat", confirmText: "Bersihkan", danger: true })) {
        await clearHistory(currentMenu);
        cachedBadgeStats = null;
        cachedBadgeMenu = null;
        cachedBadgeTime = 0;
        await renderHistorySidebar(currentTabKey);
        await updateReportBadge(currentMenu);
        if (reportSidebar?.classList.contains("report-sidebar--open") && currentReportMenu === currentMenu) {
          renderReportSidebar(currentReportMenu);
        }
      }
    });
  }

  const btnExportHistory = document.getElementById("btn-export-history");
  if (btnExportHistory) {
    btnExportHistory.addEventListener("click", async () => {
      try {
        await exportHistoryData();
      } catch (err) {
        alert(`Gagal export riwayat log: ${err.message}`);
      }
    });
  }

  const btnImportHistory = document.getElementById("btn-import-history");
  const inputImportHistory = document.getElementById("input-import-history");
  if (btnImportHistory && inputImportHistory) {
    btnImportHistory.addEventListener("click", () => {
      inputImportHistory.click();
    });

    inputImportHistory.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async event => {
        try {
          const content = event.target.result;
          const res = await importHistoryData(content, true);
          alert(`Berhasil mengimpor riwayat log! (${res.count} catatan baru ditambahkan/digabung)`);
          renderHistorySidebar(currentTabKey);
        } catch (err) {
          alert(`Gagal mengimpor log: ${err.message}`);
        } finally {
          inputImportHistory.value = "";
        }
      };
      reader.readAsText(file);
    });
  }

  onHistoryChange(changedMenu => {
    if (changedMenu === currentMenu) {
      renderHistorySidebar(currentTabKey);
    }
  });

  // ── Tab & Tile Activity Indicators ──────────────────────────
  async function updateTabActivityIndicators() {
    try {
      const {
        pendaftaranRunning = false,
        pelayananRunning = false,
        otomasiRunning = false,
        daftarLayaniRunning = false,
        tatalaksanaRunning = false
      } = await chrome.storage.session.get([
        "pendaftaranRunning",
        "pelayananRunning",
        "otomasiRunning",
        "daftarLayaniRunning",
        "tatalaksanaRunning"
      ]);

      const tilePendaftaran = document.querySelector('.metro-tile[data-tab="pendaftaran"]');
      const tilePasien = document.querySelector('.metro-tile[data-tab="pelayanan-instan"]');
      const tilePelayanan = document.querySelector('.metro-tile[data-tab="otomasi"]');
      const tileDaftarLayani = document.querySelector('.metro-tile[data-tab="daftar-layani"]');
      const tileTatalaksana = document.querySelector('.metro-tile[data-tab="tatalaksana-lanjutan"]');

      if (tilePendaftaran) {
        tilePendaftaran.classList.toggle("metro-tile--running", !!pendaftaranRunning);
        const ind = tilePendaftaran.querySelector('[data-tab-indicator="pendaftaran"]');
        if (ind) ind.textContent = pendaftaranRunning ? "Berjalan" : "";
      }
      if (tilePasien) {
        tilePasien.classList.toggle("metro-tile--running", !!pelayananRunning);
        const ind = tilePasien.querySelector('[data-tab-indicator="pelayanan-instan"]');
        if (ind) ind.textContent = pelayananRunning ? "Berjalan" : "";
      }
      if (tilePelayanan) {
        tilePelayanan.classList.toggle("metro-tile--running", !!otomasiRunning);
        const ind = tilePelayanan.querySelector('[data-tab-indicator="otomasi"]');
        if (ind) ind.textContent = otomasiRunning ? "Berjalan" : "";
      }
      if (tileDaftarLayani) {
        tileDaftarLayani.classList.toggle("metro-tile--running", !!daftarLayaniRunning);
        const ind = tileDaftarLayani.querySelector('[data-tab-indicator="daftar-layani"]');
        if (ind) ind.textContent = daftarLayaniRunning ? "Berjalan" : "";
      }
      if (tileTatalaksana) {
        tileTatalaksana.classList.toggle("metro-tile--running", !!tatalaksanaRunning);
        const ind = tileTatalaksana.querySelector('[data-tab-indicator="tatalaksana-lanjutan"]');
        if (ind) ind.textContent = tatalaksanaRunning ? "Berjalan" : "";
      }

      const { vpn_config } = await chrome.storage.local.get(["vpn_config"]);
      const tileVpn = document.querySelector('.metro-tile[data-tab="vpn-proxy"]');
      const pillVpn = document.getElementById("vpn-metro-pill");
      const isVpnOn = !!vpn_config?.enabled;
      if (tileVpn) {
        tileVpn.classList.toggle("metro-tile--active-vpn", isVpnOn);
      }
      if (pillVpn) {
        pillVpn.textContent = isVpnOn ? "ON" : "OFF";
        pillVpn.className = isVpnOn ? "vpn-status-pill vpn-status-pill--on" : "vpn-status-pill vpn-status-pill--off";
      }
    } catch (e) {
      console.error("[updateTabActivityIndicators] error:", e);
    }
  }

  let popupActivityDebounceTimer = null;
  const liveBatchStatusCache = {
    daftarLayani: null,
    tatalaksana: null
  };

  function handleLiveBatchProgressMsg(msg) {
    if (!msg) return;
    if (msg.type === "DAFTAR_LAYANI_PROGRESS") {
      if (msg.isFinished) {
        liveBatchStatusCache.daftarLayani = null;
      } else {
        liveBatchStatusCache.daftarLayani = {
          activeStep: msg.message || msg.stage || "",
          pct: typeof msg.percent === "number" ? msg.percent : null,
          ticket: msg.ticketNumber || ""
        };
      }
      notifyPopupActivityChange();
    } else if (msg.type === "TATALAKSANA_PROGRESS") {
      if (msg.isFinished) {
        liveBatchStatusCache.tatalaksana = null;
      } else {
        liveBatchStatusCache.tatalaksana = {
          processed: Number(msg.processedCount || 0),
          total: Number(msg.totalJobs || 0),
          pct: typeof msg.pct === "number" ? msg.pct : null,
          stats: msg.stats || null,
          activeStep: msg.itemStep || msg.message || ""
        };
      }
      notifyPopupActivityChange();
    }
  }

  function notifyPopupActivityChange() {
    if (popupActivityDebounceTimer) clearTimeout(popupActivityDebounceTimer);
    popupActivityDebounceTimer = setTimeout(() => {
      updateTabActivityIndicators();
      syncAndroidBackgroundService();
      updateReportBadge(currentReportMenu);
      if (reportSidebar && reportSidebar.classList.contains("report-sidebar--open")) {
        renderReportSidebar(currentReportMenu);
      }
    }, 300);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "session") {
      if (
        "pendaftaranRunning" in changes ||
        "pelayananRunning" in changes ||
        "otomasiRunning" in changes ||
        "daftarLayaniRunning" in changes ||
        "tatalaksanaRunning" in changes ||
        "pendaftaranPatients" in changes ||
        "pelayanan-instan-records" in changes ||
        "pelayananExcelPatients" in changes ||
        "automationProgress" in changes
      ) {
        notifyPopupActivityChange();
      }
    }
    if (area === "local") {
      if ("vpn_config" in changes) updateTabActivityIndicators();
      if ("enco_daftar_layani_state" in changes) notifyPopupActivityChange();
    }
  });

  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.type === "DAFTAR_LAYANI_PROGRESS" || msg?.type === "TATALAKSANA_PROGRESS") {
      handleLiveBatchProgressMsg(msg);
      return;
    }
    if (
      msg.type === "PENDAFTARAN_STATUS" ||
      msg.type === "PENDAFTARAN_QUEUE_DONE" ||
      msg.type === "PENDAFTARAN_ALL_STOPPED" ||
      msg.type === "PELAYANAN_INSTAN_STATUS" ||
      msg.type === "PELAYANAN_QUEUE_DONE" ||
      msg.type === "PELAYANAN_ALL_STOPPED" ||
      msg.type === "DONE" ||
      msg.type === "STOP" ||
      msg.type === "PROGRESS"
    ) {
      notifyPopupActivityChange();
    }
  });

  showOfflineScreen({ user_metadata: { full_name: "Offline User" } });
  setupOffline();

  let popupState = null;
  let savedTab = "home";
  let bgState = {};

  try {
    const sRes = await chrome.storage.session.get(["popupState", "activeTab"]);
    popupState = sRes?.popupState || null;
    savedTab = sRes?.activeTab || "home";
  } catch (_) { }

  try {
    bgState = await sendToBackground({ type: "GET_STATE" }) || {};
  } catch (_) { }

  const initialTab = savedTab || "home";
  try {
    switchTab(initialTab);
  } catch (err) {
    console.warn("[popup] switchTab error:", err);
  }

  try {
    if (pelayananTab?.restoreState) {
      await pelayananTab.restoreState(popupState, bgState);
    }
  } catch (_) { }

  try {
    await updateTabActivityIndicators();
  } catch (_) { }

  try {
    await updateReportBadge(currentReportMenu);
  } catch (_) { }

  // ── Login ASIK Modal Controller ─────────────────────────────
  function initAsikLoginModal() {
    const screen = document.getElementById("asik-login-screen");
    const form = document.getElementById("asik-login-form");
    const alertEl = document.getElementById("asik-login-alert");
    const emailEl = document.getElementById("asik-login-email");
    const passEl = document.getElementById("asik-login-pass");
    const codeEl = document.getElementById("asik-login-code");
    const rememberEl = document.getElementById("asik-login-remember");
    const autoEl = document.getElementById("asik-login-auto");
    const noTabEl = document.getElementById("asik-login-no-tab");
    const apiModeEl = document.getElementById("asik-api-mode");
    const submitBtn = document.getElementById("asik-login-submit");
    const captchaImg = document.getElementById("asik-login-captcha-img");
    const captchaLoading = document.getElementById("asik-login-captcha-loading");
    const captchaHint = document.getElementById("asik-login-captcha-hint");
    const btnRefreshCaptcha = document.getElementById("btn-asik-refresh-captcha");
    const btnTogglePass = document.getElementById("btn-asik-toggle-pass");
    const btnClose = document.getElementById("btn-asik-login-close");
    const manualLink = document.getElementById("asik-login-manual-link");
    const forgetLink = document.getElementById("asik-login-forget-link");
    const logoutBtn = document.getElementById("asik-login-logout");
    if (!screen || !form) return { open: () => {} };

    apiModeEl?.addEventListener("change", () => {
      setAsikApiMode(apiModeEl.value).catch(() => {});
    });

    const selfTestEl = document.getElementById("asik-api-selftest");
    selfTestEl?.addEventListener("click", async () => {
      selfTestEl.disabled = true;
      const original = selfTestEl.textContent;
      selfTestEl.textContent = "Menguji…";
      try {
        const res = await chrome.runtime.sendMessage({ type: "SSI_DIRECT_SELFTEST" });
        const label = res?.status
          ? `HTTP ${res.status}${res.user ? ` · ${res.user}` : ""}`
          : (res?.error || "gagal");
        const cookieInfo = `${res?.cookieNames?.length ?? 0} cookie`;
        showAlert(`Jalur langsung: ${label} · ${cookieInfo} · mode ${res?.mode ?? "-"}`);
        console.log("[selftest jalur langsung]", res);
      } catch (err) {
        showAlert(`Uji jalur langsung gagal: ${err?.message ?? err}`);
      } finally {
        selfTestEl.disabled = false;
        selfTestEl.textContent = original;
      }
    });

    let captcha = null;
    let ocrToken = 0;
    let busy = false;
    let autoMode = false;
    let aiCode = false;
    let captchaRetries = 0;
    let tabRetries = 0;

    function showAlert(message) {
      if (!alertEl) return;
      if (!message) {
        alertEl.style.display = "none";
        alertEl.textContent = "";
        return;
      }
      alertEl.textContent = message;
      alertEl.style.display = "block";
    }

    function setBusy(value, label) {
      busy = value;
      if (!submitBtn) return;
      submitBtn.disabled = value;
      submitBtn.textContent = value ? label || "Memproses…" : "Masuk ke ASIK";
      submitBtn.style.opacity = value ? "0.75" : "1";
    }

    function setHint(text, color) {
      if (!captchaHint) return;
      captchaHint.textContent = text;
      captchaHint.style.color = color || "#64748b";
    }

    async function loadCaptcha({ allowTab = false } = {}) {
      const myToken = ++ocrToken;
      captcha = null;
      aiCode = false;
      if (codeEl) codeEl.value = "";
      if (captchaImg) {
        captchaImg.style.display = "none";
        captchaImg.removeAttribute("src");
      }
      if (captchaLoading) captchaLoading.style.display = "inline";
      if (captchaLoading) captchaLoading.textContent = "memuat…";
      setHint("Memuat captcha…");

      const res = await fetchAsikCaptcha({ allowTab });
      if (myToken !== ocrToken) return;

      if (!res.ok) {
        if (captchaLoading) {
          captchaLoading.textContent = "coba lagi";
          captchaLoading.style.display = "inline";
        }
        setHint("Captcha gagal dimuat", "#f87171");
        showAlert(res.error || "Gagal memuat captcha ASIK.");
        return;
      }

      if (captchaLoading) captchaLoading.style.display = "none";

      captcha = res;
      if (captchaImg) {
        captchaImg.src = res.image;
        captchaImg.style.display = "block";
      }

      // Cookie sesi diblokir browser: captcha saja tak cukup, perlu jalur tab (khusus PC).
      if (!window.__ENCO_ANDROID__ && res.cookieBlocked && tabRetries < 1) {
        tabRetries++;
        showAlert("Browser menolak cookie sesi ASIK. Memuat captcha lewat tab…");
        loadCaptcha({ allowTab: true });
        return;
      }

      setHint("AI membaca captcha…");
      if (codeEl) codeEl.focus();

      const digits = await autoFillAsikCaptcha(res.image);
      if (myToken !== ocrToken) return;
      if (digits && /^\d{4}$/.test(digits)) {
        if (codeEl && !codeEl.value.trim()) {
          codeEl.value = digits;
          aiCode = true;
        }
        setHint(`AI: ${digits} — koreksi bila salah`, "#34d399");
      } else {
        setHint("Isi 4 digit captcha manual", "#fbbf24");
      }

      if (autoMode && myToken === ocrToken) {
        autoMode = false;
        submit(true);
      }
    }

    async function submit(isAuto = false) {
      if (busy) return;
      showAlert("");

      const email = emailEl?.value.trim() || "";
      const password = passEl?.value || "";
      const code = codeEl?.value.trim() || "";

      if (!email || !password) {
        showAlert("Email dan kata sandi ASIK wajib diisi.");
        return;
      }
      if (!captcha) {
        showAlert("Captcha belum siap. Tunggu sebentar atau klik gambar captcha.");
        return;
      }
      if (!/^\d{4}$/.test(code)) {
        showAlert("Captcha harus 4 digit angka.");
        if (codeEl) codeEl.focus();
        return;
      }

      setBusy(true, isAuto ? "Login otomatis…" : "Memverifikasi…");

      // Simpan akun & mode lebih dulu: popup bisa tertutup saat proses berjalan.
      const noTab = noTabEl ? noTabEl.checked : true;
      try {
        await saveAsikCredentials({ email, password, remember: rememberEl ? rememberEl.checked : true });
        await setAsikAutoLogin(Boolean(autoEl?.checked));
        await setAsikLoginMode(noTab ? "direct" : "tab");
        await setAsikApiMode(apiModeEl ? apiModeEl.value : "auto");
      } catch (_) {}

      const res = await submitAsikLogin({
        email,
        password,
        captchaId: captcha.captchaId,
        captchaCode: code,
        preferTab: captcha.via === "tab"
      });

      setBusy(false);

      if (res.ok) {
        showAlert("");
        if (captchaHint) setHint("Berhasil login ✓", "#34d399");
        try {
          await chrome.storage.local.set({
            ckg_heartbeat_status: { ok: true, state: "active", message: "Sesi Aktif", status: 200, lastPing: Date.now() },
            asik_last_auto_login: Date.now()
          });
          await chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_PING" });
        } catch (_) {}
        setTimeout(() => close(), 700);
        return;
      }

      if (res.cookieBlocked) {
        if (!window.__ENCO_ANDROID__ && noTab && tabRetries < 1) {
          tabRetries++;
          autoMode = true;
          showAlert("Browser menolak cookie sesi ASIK. Mencoba lewat tab sekali…");
          loadCaptcha({ allowTab: true });
          return;
        }
        showAlert(res.error || "Cookie sesi ASIK belum tersimpan. Silakan coba masuk lagi.");
        loadCaptcha();
        return;
      }

      if (res.validation) {
        const field = res.fieldErrors || {};
        const parts = [];
        if (field.email) parts.push("Alamat email tidak valid.");
        if (field.password) parts.push("Kata sandi ASIK wajib diisi.");
        showAlert(parts.join(" ") || res.error || "Data login belum lengkap/valid.");
      } else if (res.invalidCredentials) {
        showAlert("Email atau kata sandi ASIK salah.");
      } else if (res.rateLimited) {
        showAlert("Terlalu banyak percobaan login. Tunggu ±2 menit lalu coba lagi.");
      } else if (res.captchaInvalid) {
        if (aiCode && captchaRetries < 1) {
          captchaRetries++;
          autoMode = true;
          showAlert("Captcha terbaca salah. Mencoba captcha baru otomatis…");
          loadCaptcha({ allowTab: Boolean(captcha?.cookieBlocked) });
          return;
        }
        showAlert("Captcha salah atau kedaluwarsa. Captcha baru dimuat, silakan ulangi.");
      } else {
        showAlert(res.error || "Login ASIK gagal.");
      }
      loadCaptcha();
    }

    async function open({ auto = false } = {}) {
      screen.style.display = "flex";
      showAlert("");
      setBusy(false);
      autoMode = Boolean(auto);
      captchaRetries = 0;
      tabRetries = 0;

      try {
        const saved = await getSavedAsikCredentials();
        if (saved) {
          if (emailEl) emailEl.value = saved.email;
          if (passEl) passEl.value = saved.password || "";
          if (rememberEl) rememberEl.checked = saved.remember !== false;
        }
        if (autoEl) autoEl.checked = await getAsikAutoLogin();
        if (noTabEl) noTabEl.checked = (await getAsikLoginMode()) !== "tab";
        if (apiModeEl) apiModeEl.value = await getAsikApiMode();
      } catch (_) {}

      if (!auto) {
        if (!emailEl?.value.trim()) emailEl?.focus();
        else if (!passEl?.value) passEl?.focus();
      }
      loadCaptcha();
    }

    function close() {
      screen.style.display = "none";
      ocrToken++;
      captcha = null;
      autoMode = false;
      aiCode = false;
      captchaRetries = 0;
      tabRetries = 0;
      setBusy(false);
      showAlert("");
    }

    btnClose?.addEventListener("click", close);
    screen.addEventListener("click", e => {
      if (e.target === screen) close();
    });

    btnRefreshCaptcha?.addEventListener("click", () => {
      showAlert("");
      loadCaptcha();
    });

    btnTogglePass?.addEventListener("click", () => {
      if (!passEl) return;
      const isPass = passEl.type === "password";
      passEl.type = isPass ? "text" : "password";
      btnTogglePass.textContent = isPass ? "🙈" : "👁";
    });

    codeEl?.addEventListener("input", () => {
      codeEl.value = codeEl.value.replace(/\D/g, "").slice(0, 4);
      aiCode = false;
    });

    manualLink?.addEventListener("click", async e => {
      e.preventDefault();
      if (window.__ENCO_ANDROID__) {
        encoToast("Di APK Android, silakan masuk langsung melalui form Login ASIK di atas.", "info", 3000);
        return;
      }
      try {
        const tabs = await chrome.tabs.query({ url: "https://sehatindonesiaku.kemkes.go.id/*" });
        const loginUrl = "https://sehatindonesiaku.kemkes.go.id/auth/login";
        if (tabs && tabs.length > 0) {
          await chrome.tabs.update(tabs[0].id, { url: loginUrl, active: true });
        } else {
          await chrome.tabs.create({ url: loginUrl, active: true });
        }
      } catch (_) {}
      close();
    });

    forgetLink?.addEventListener("click", async e => {
      e.preventDefault();
      await clearAsikCredentials();
      if (emailEl) emailEl.value = "";
      if (passEl) passEl.value = "";
      if (rememberEl) rememberEl.checked = false;
      showAlert("Akun ASIK tersimpan sudah dihapus.");
    });

    logoutBtn?.addEventListener("click", async () => {
      if (busy) return;
      let yes = true;
      try {
        yes = await encoConfirm(
          "Sesi ASIK yang aktif di browser ini akan diakhiri. Anda perlu login lagi untuk memakainya.",
          { title: "Keluar dari ASIK?", confirmText: "Ya, Keluar", danger: true }
        );
      } catch (_) {
        yes = true;
      }
      if (!yes) return;

      setBusy(true, "Keluar…");
      const res = await logoutAsik();
      setBusy(false);

      if (res.ok) {
        showAlert("Sudah keluar dari ASIK. Sesi di browser ini diakhiri.");
        if (codeEl) codeEl.value = "";
        setTimeout(() => close(), 900);
      } else {
        showAlert(res.error || "Logout ASIK gagal.");
        loadCaptcha();
      }
    });

    form.addEventListener("submit", e => {
      e.preventDefault();
      submit(false);
    });

    return { open };
  }

  // ── Session Keep-Alive HUD Controller ───────────────────────
  function initSessionHeartbeatHUD(openAsikLogin) {
    const hudEl = document.getElementById("session-heartbeat-hud");
    const dotEl = document.getElementById("session-heartbeat-dot");
    const textEl = document.getElementById("session-heartbeat-text");
    const timeEl = document.getElementById("session-heartbeat-time");
    const btnPing = document.getElementById("btn-ping-session-hud");
    const btnLoginAsik = document.getElementById("btn-login-asik-hud");
    const btnLogoutAsik = document.getElementById("btn-logout-asik-hud");
    if (!hudEl || !dotEl || !textEl || !timeEl) return;

    function formatTimeAgo(ts) {
      if (!ts) return "--";
      const diffSec = Math.floor((Date.now() - ts) / 1000);
      if (diffSec < 10) return "baru saja";
      if (diffSec < 60) return `${diffSec}d lalu`;
      const diffMin = Math.floor(diffSec / 60);
      return `${diffMin}m lalu`;
    }

    function renderStatus(statusObj) {
      if (!statusObj) {
        dotEl.className = "session-heartbeat__dot session-heartbeat__dot--unknown";
        textEl.textContent = "Belum diperiksa";
        textEl.className = "session-heartbeat__text";
        timeEl.textContent = "--";
        if (btnLogoutAsik) btnLogoutAsik.hidden = true;
        return;
      }

      const { state, user, faskes, message, lastPing } = statusObj;
      dotEl.className = `session-heartbeat__dot session-heartbeat__dot--${state || "unknown"}`;
      timeEl.textContent = formatTimeAgo(lastPing);
      if (btnLoginAsik) btnLoginAsik.hidden = state === "active";
      if (btnLogoutAsik) btnLogoutAsik.hidden = state !== "active";

      textEl.className = "session-heartbeat__text";
      if (state === "active") {
        textEl.classList.add("session-heartbeat__text--active");
        textEl.textContent = user ? `${user}${faskes ? ` (${faskes})` : ""}` : "Sesi Aktif";
        hudEl.title = user
          ? `Sesi Aktif: ${user}${faskes ? ` - ${faskes}` : ""} (Klik untuk buka/refresh tab ASIK)`
          : "Sesi Aktif (sedang membaca detail akun…)";
      } else if (state === "expired") {
        textEl.classList.add("session-heartbeat__text--expired");
        textEl.textContent = "Sesi Kedaluwarsa (401) — Login Ulang!";
        hudEl.title = "Sesi telah kedaluwarsa. Klik tombol Login ASIK untuk login ulang.";
      } else if (state === "login_page") {
        textEl.classList.add("session-heartbeat__text--expired");
        textEl.textContent = "Halaman Login ASIK (Belum Login)";
        hudEl.title = "Belum login. Klik tombol Login ASIK untuk masuk otomatis.";
      } else if (state === "no_tab") {
        textEl.textContent = "Belum Ada Sesi ASIK";
        hudEl.title = "Belum ada sesi ASIK. Klik tombol Login ASIK — tidak perlu membuka tab web.";
      } else if (state === "logged_out") {
        textEl.classList.add("session-heartbeat__text--expired");
        textEl.textContent = "Sudah Keluar dari ASIK";
        hudEl.title = "Anda sudah keluar. Klik tombol Login ASIK untuk masuk lagi.";
      } else {
        textEl.textContent = message || "Sesi Belum Terbaca";
        hudEl.title = message || "";
      }
    }

    // Load initial status
    chrome.storage.local.get("ckg_heartbeat_status").then(async ({ ckg_heartbeat_status }) => {
      renderStatus(ckg_heartbeat_status);

      // Login otomatis saat sesi habis (bila akun tersimpan + opsi aktif)
      const state = ckg_heartbeat_status?.state;
      if (state !== "expired" && state !== "login_page" && state !== "no_tab") return;
      const creds = await getSavedAsikCredentials();
      if (!creds?.password) return;
      if (!(await getAsikAutoLogin())) return;
      const { asik_logged_out } = await chrome.storage.local.get(["asik_logged_out"]);
      if (asik_logged_out) return;

      // Hindari login ulang bila sesi ternyata masih hidup (status cache bisa basi)
      if (await isAsikSessionAlive()) {
        chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_PING" }).catch(() => {});
        return;
      }
      openAsikLogin({ auto: true });
    });

    // Listen for live updates
    chrome.runtime.onMessage.addListener(msg => {
      if (msg.type === "CKG_HEARTBEAT_STATUS") {
        renderStatus(msg.payload);
      }
    });

    // Login ASIK button -> modal login langsung dari ekstensi
    if (btnLoginAsik) {
      btnLoginAsik.addEventListener("click", e => {
        e.stopPropagation();
        openAsikLogin();
      });
    }

    // Logout / Akhiri Sesi ASIK button langsung dari bar status
    if (btnLogoutAsik) {
      let loggingOut = false;
      btnLogoutAsik.addEventListener("click", async e => {
        e.stopPropagation();
        if (loggingOut) return;
        let yes = true;
        try {
          yes = await encoConfirm(
            "Sesi ASIK yang aktif di browser ini akan diakhiri. Anda perlu login lagi untuk memakainya.",
            { title: "Akhiri Sesi ASIK?", confirmText: "Ya, Keluar", danger: true }
          );
        } catch (_) {
          yes = true;
        }
        if (!yes) return;

        loggingOut = true;
        btnLogoutAsik.disabled = true;
        const labelSpan = btnLogoutAsik.querySelector("span");
        const origLabel = labelSpan ? labelSpan.textContent : "";
        if (labelSpan) labelSpan.textContent = "...";
        try {
          const res = await logoutAsik();
          if (res?.ok) {
            renderStatus({
              state: "logged_out",
              message: "Sudah keluar dari ASIK",
              user: null,
              faskes: null,
              lastPing: Date.now()
            });
            encoToast("Sesi ASIK berhasil diakhiri.", "info", 2400);
          } else {
            encoToast(res?.error || "Gagal mengakhiri sesi ASIK.", "error", 3200);
          }
        } catch (err) {
          encoToast(`Gagal keluar ASIK: ${err?.message || err}`, "error", 3200);
        } finally {
          loggingOut = false;
          btnLogoutAsik.disabled = false;
          if (labelSpan) labelSpan.textContent = origLabel || "Keluar";
        }
      });
    }

    // Ping button
    if (btnPing) {
      btnPing.addEventListener("click", async (e) => {
        e.stopPropagation();
        btnPing.classList.add("spinning");
        try {
          const res = await chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_PING" });
          if (res?.status) renderStatus(res.status);
        } catch (err) {
          console.error("Ping error:", err);
        } finally {
          setTimeout(() => btnPing.classList.remove("spinning"), 600);
        }
      });
    }

    // Clicking HUD bar: di Android buka modal Login / ping sesi (jangan lempar ke Chrome)
    hudEl.addEventListener("click", async () => {
      if (window.__ENCO_ANDROID__) {
        if (btnLoginAsik && !btnLoginAsik.hidden) {
          openAsikLogin();
        } else {
          btnPing?.click();
        }
        return;
      }
      try {
        const CKG_URL = "https://sehatindonesiaku.kemkes.go.id";
        const tabs = await chrome.tabs.query({ url: `${CKG_URL}/*` });
        if (tabs && tabs.length > 0) {
          await chrome.tabs.update(tabs[0].id, { active: true });
          if (tabs[0].windowId) await chrome.windows.update(tabs[0].windowId, { focused: true });
        } else {
          await chrome.tabs.create({ url: `${CKG_URL}/`, active: true });
        }
      } catch (_) { }
    });

    // Auto ping if no ping in last 2 minutes, never pinged, or the active
    // status still has no account name to display.
    chrome.storage.local.get("ckg_heartbeat_status").then(({ ckg_heartbeat_status }) => {
      const last = ckg_heartbeat_status?.lastPing || 0;
      const needName = ckg_heartbeat_status?.state === "active" && !ckg_heartbeat_status?.user;
      if (Date.now() - last > 120000 || needName) {
        chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_PING" }).then(res => {
          if (res?.status) renderStatus(res.status);
        }).catch(() => { });
      }
    });
  }

  // Initialize real-time network latency monitor & heartbeat
  try {
    initPingMonitor();
  } catch (err) {
    console.warn("[popup] initPingMonitor error:", err);
  }

  let openAsikLogin = () => {};
  try {
    openAsikLogin = initAsikLoginModal().open;
  } catch (err) {
    console.warn("[popup] initAsikLoginModal error:", err);
  }

  try {
    initSessionHeartbeatHUD(openAsikLogin);
  } catch (err) {
    console.warn("[popup] initSessionHeartbeatHUD error:", err);
  }

  // ── Android Back Button Confirmation (Logout+Exit vs Minimize) & Background Service ──
  let bgServiceActive = false;
  let bgServicePinnedByMinimize = false;
  let lastLiveEntrySnapshot = null;

  function getEncoNativePlugin() {
    return window.Capacitor?.Plugins?.EncoNative || null;
  }

  async function getRunningAutomationSummary() {
    try {
      const [st, localSt] = await Promise.all([
        chrome.storage.session.get([
          "pendaftaranRunning",
          "pelayananRunning",
          "otomasiRunning",
          "daftarLayaniRunning",
          "tatalaksanaRunning",
          "pendaftaranPatients",
          "pelayanan-instan-records",
          "automationProgress"
        ]),
        chrome.storage.local.get(["enco_daftar_layani_state"])
      ]);

      const labels = [];
      if (st.pendaftaranRunning) labels.push("Pendaftaran");
      if (st.pelayananRunning) labels.push("Pasien");
      if (st.otomasiRunning) labels.push("Pelayanan");
      if (st.daftarLayaniRunning) labels.push("One-Stop CKG");
      if (st.tatalaksanaRunning) labels.push("Tatalaksana");

      let primaryLabel = labels[0] || "";
      let total = 0;
      let okCount = 0;
      let errCount = 0;
      let skipCount = 0;
      let activeName = "";

      if (st.daftarLayaniRunning) {
        const list = localSt?.enco_daftar_layani_state?.patients || [];
        total = list.length;
        for (const p of list) {
          if (p._status === "done" || p._stage === "done") okCount++;
          else if (p._status === "already-screened" || p._status === "already") skipCount++;
          else if (p._status === "error" || p._status === "invalid-nik") errCount++;
          else if (p._status === "in-progress" && !activeName) activeName = p.nama || p.nik || "";
        }
        if (!activeName && liveBatchStatusCache.daftarLayani?.activeStep) {
          activeName = liveBatchStatusCache.daftarLayani.activeStep;
        }
      } else if (st.tatalaksanaRunning) {
        const tl = liveBatchStatusCache.tatalaksana;
        if (tl) {
          total = tl.total || 0;
          okCount = tl.stats ? Number(tl.stats.done || 0) : (tl.processed || 0);
          skipCount = tl.stats ? Number((tl.stats.already || 0) + (tl.stats.skipped || 0)) : 0;
          errCount = tl.stats ? Number(tl.stats.error || 0) : 0;
          activeName = tl.activeStep || "";
        }
      } else if (st.pelayananRunning) {
        const recs = st["pelayanan-instan-records"] || [];
        total = recs.length;
        for (const r of recs) {
          if (r._status === "done" || r._status === "DONE_PELAYANAN") okCount++;
          else if (r._status === "already-screened") skipCount++;
          else if (r._status === "error" || r._status === "invalid-nik") errCount++;
          else if (r._status === "in-progress" && !activeName) activeName = r.nama || r.nik || "";
        }
      } else if (st.pendaftaranRunning) {
        const pts = st.pendaftaranPatients || [];
        total = pts.length;
        for (const p of pts) {
          if (p._status === "done" || p._status === "success") okCount++;
          else if (p._status === "already-screened" || p._status === "registered") skipCount++;
          else if (p._status === "error" || p._status === "invalid-nik") errCount++;
          else if (p._status === "in-progress" && !activeName) activeName = p.nama || p.nik || "";
        }
      } else if (st.otomasiRunning) {
        const items = st.automationProgress || [];
        total = items.length;
        for (const it of items) {
          if (it.status === "done") okCount++;
          else if (it.status === "error") errCount++;
          else if (it.status === "in-progress" && !activeName) activeName = it.title || "";
        }
      }

      const processed = Math.min(total || (okCount + skipCount + errCount), okCount + skipCount + errCount);
      return {
        anyRunning: labels.length > 0,
        labels,
        primaryLabel,
        total,
        processed,
        okCount,
        errCount,
        skipCount,
        activeName
      };
    } catch (_) {
      return { anyRunning: false, labels: [], primaryLabel: "", total: 0, processed: 0, okCount: 0, errCount: 0, skipCount: 0, activeName: "" };
    }
  }

  async function syncDesktopAutomationStatus() {
    if (!isDesktopAppMode()) return;
    const snap = await getRunningAutomationSummary();
    window.encoDesktop?.setRunningState?.(snap.anyRunning)?.catch?.(() => {});
    if (snap.anyRunning) {
      lastLiveEntrySnapshot = { ...snap };
    } else if (lastLiveEntrySnapshot) {
      const s = lastLiveEntrySnapshot;
      lastLiveEntrySnapshot = null;
      const doneTitle = s.total > 0
        ? `Selesai: Entry ${s.primaryLabel} (${s.processed}/${s.total})`
        : `Selesai: ${s.primaryLabel || "Entry ENCO"}`;
      const parts = [`Berhasil: ${s.okCount}`];
      if (s.skipCount > 0) parts.push(`Lewati: ${s.skipCount}`);
      if (s.errCount > 0) parts.push(`Gagal: ${s.errCount}`);
      window.encoDesktop?.showNotification?.({
        title: doneTitle,
        body: parts.join(" · ")
      })?.catch?.(() => {});
    }
  }

  async function syncAndroidBackgroundService() {
    if (isDesktopAppMode()) {
      await syncDesktopAutomationStatus();
      return;
    }
    if (!isAndroidApkMode()) return;
    const encoNative = getEncoNativePlugin();
    if (!encoNative?.startBackgroundService || !encoNative?.stopBackgroundService) return;

    const snap = await getRunningAutomationSummary();
    if (snap.anyRunning) {
      const pct = snap.total > 0 ? Math.min(100, Math.round((snap.processed / snap.total) * 100)) : null;
      const title = snap.total > 0
        ? `Entry ${snap.primaryLabel} (${snap.processed}/${snap.total} • ${pct}%)`
        : `Memproses ${snap.labels.join(", ")}...`;

      const statParts = [`Berhasil: ${snap.okCount}`];
      if (snap.skipCount > 0) statParts.push(`Lewati: ${snap.skipCount}`);
      if (snap.errCount > 0) statParts.push(`Gagal: ${snap.errCount}`);
      const detailLine = snap.activeName ? `\nSedang: ${snap.activeName}` : "";

      const prevSnap = {
        ...snap,
        title,
        text: `${statParts.join(" · ")}${detailLine}`
      };
      lastLiveEntrySnapshot = prevSnap;

      await encoNative.startBackgroundService({
        title: prevSnap.title,
        text: prevSnap.text,
        progress: snap.total > 0 ? snap.processed : -2,
        max: snap.total > 0 ? snap.total : 0
      }).catch(() => {});
      bgServiceActive = true;
    } else {
      if (lastLiveEntrySnapshot && encoNative.showEntrySummaryNotification) {
        const s = lastLiveEntrySnapshot;
        const doneTitle = s.total > 0
          ? `Selesai: Entry ${s.primaryLabel} (${s.processed}/${s.total})`
          : `Selesai: ${s.primaryLabel || "Entry ENCO"}`;
        const parts = [`Berhasil: ${s.okCount}`];
        if (s.skipCount > 0) parts.push(`Lewati: ${s.skipCount}`);
        if (s.errCount > 0) parts.push(`Gagal: ${s.errCount}`);
        encoNative.showEntrySummaryNotification({
          title: doneTitle,
          text: parts.join(" · ")
        }).catch(() => {});
        lastLiveEntrySnapshot = null;
      }
      if (bgServiceActive && !bgServicePinnedByMinimize) {
        await encoNative.stopBackgroundService().catch(() => {});
        bgServiceActive = false;
      }
    }
  }

  function activateBackgroundOnLeave() {
    if (!isAndroidApkMode() || window.__encoExitingAndroidApp) return;
    if (document.getElementById("enco-r2-update-overlay")) return;
    bgServicePinnedByMinimize = true;
    bgServiceActive = true;
    syncAndroidBackgroundService().catch(() => {});
  }

  window.addEventListener("enco-android-user-leave", activateBackgroundOnLeave);

  document.addEventListener("visibilitychange", () => {
    if (!isAndroidApkMode()) return;
    if (document.visibilityState === "hidden") {
      activateBackgroundOnLeave();
      return;
    }
    if (document.visibilityState === "visible") {
      bgServicePinnedByMinimize = false;
      syncAndroidBackgroundService();
    }
  });

  function raceTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise).catch(() => {}),
      new Promise(r => setTimeout(r, ms))
    ]);
  }

  async function showAndroidExitModal() {
    if (document.getElementById("enco-android-exit-overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "enco-android-exit-overlay";
    overlay.className = "m3-exit-overlay";

    const card = document.createElement("div");
    card.className = "m3-exit-card";

    card.innerHTML = `
      <div class="m3-exit-header">
        <div class="m3-exit-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </div>
        <h3 class="m3-exit-title">Keluar dari ENCO?</h3>
      </div>
      <div class="m3-exit-options">
        <button id="btn-android-exit-logout" type="button" class="m3-exit-opt m3-exit-opt--danger">
          <span class="m3-exit-opt__icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </span>
          <span class="m3-exit-opt__title">Logout &amp; Keluar APK</span>
        </button>
        <button id="btn-android-exit-minimize" type="button" class="m3-exit-opt m3-exit-opt--primary">
          <span class="m3-exit-opt__icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="3"/>
              <line x1="8" y1="15" x2="16" y2="15"/>
            </svg>
          </span>
          <span class="m3-exit-opt__title">Minimize (Jalan di Background)</span>
        </button>
      </div>
      <div class="m3-exit-footer">
        <button id="btn-android-exit-cancel" type="button" class="m3-exit-cancel">Batal</button>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    let closing = false;
    const closeModal = () => {
      if (closing) return;
      closing = true;
      overlay.classList.add("m3-exit-overlay--closing");
      setTimeout(() => overlay.remove(), 170);
    };
    overlay.__closeExitModal = closeModal;

    const btnLogout = card.querySelector("#btn-android-exit-logout");
    const btnMinimize = card.querySelector("#btn-android-exit-minimize");
    const btnCancel = card.querySelector("#btn-android-exit-cancel");

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });
    btnCancel?.addEventListener("click", closeModal);

    btnLogout?.addEventListener("click", async () => {
      btnLogout.disabled = true;
      btnMinimize.disabled = true;
      btnCancel.disabled = true;
      const titleSpan = btnLogout.querySelector(".m3-exit-opt__title");
      if (titleSpan) titleSpan.textContent = "Sedang logout & keluar...";

      const encoNative = getEncoNativePlugin();
      window.__encoExitingAndroidApp = true;
      bgServicePinnedByMinimize = false;
      bgServiceActive = false;

      await Promise.allSettled([
        raceTimeout(logoutAsik(), 3500),
        raceTimeout(logoutEnco(), 2000),
        raceTimeout(logoutEncoWeb({ notifyServer: true }), 2500),
        encoNative?.stopBackgroundService ? raceTimeout(encoNative.stopBackgroundService(), 1000) : Promise.resolve(),
        window.__encoReleaseAsikWebView ? raceTimeout(window.__encoReleaseAsikWebView(), 1000) : Promise.resolve()
      ]);

      // Pastikan cookie lokal ASIK & flag logout tetap dibersihkan meski server timeout
      try { await raceTimeout(window.__encoClearAsikCookies?.(), 800); } catch (_) {}
      try { await raceTimeout(chrome.storage.local.set({ asik_logged_out: true }), 600); } catch (_) {}

      overlay.remove();
      if (encoNative?.exitApp) {
        await encoNative.exitApp().catch(() => {});
      }
    });

    btnMinimize?.addEventListener("click", async () => {
      const encoNative = getEncoNativePlugin();
      const { anyRunning, labels } = await getRunningAutomationSummary();
      bgServicePinnedByMinimize = true;
      bgServiceActive = true;
      closeModal();
      if (anyRunning) {
        await syncAndroidBackgroundService();
      } else if (encoNative?.startBackgroundService) {
        await encoNative.startBackgroundService({
          title: "ENCO Berjalan di Background",
          text: "Siap melanjutkan entry di latar belakang"
        }).catch(() => {});
      }
      if (encoNative?.minimizeApp) {
        await encoNative.minimizeApp().catch(() => {});
      }
    });
  }

  window.addEventListener("enco-android-back", () => {
    if (!isAndroidApkMode()) return;

    // Saat pop-up konfirmasi update APK aktif, user wajib pilih Terima atau Tolak & Keluar
    if (document.getElementById("enco-r2-update-overlay")) {
      return;
    }

    const permsModal = document.getElementById("enco-perms-overlay");
    if (permsModal) {
      if (typeof permsModal.__closePermsModal === "function") permsModal.__closePermsModal();
      else permsModal.remove();
      return;
    }

    const notifModal = document.getElementById("enco-notif-overlay");
    if (notifModal) {
      if (typeof notifModal.__closeNotifModal === "function") notifModal.__closeNotifModal();
      else notifModal.remove();
      return;
    }

    const aboutModal = document.getElementById("enco-about-overlay");
    if (aboutModal) {
      if (typeof aboutModal.__closeAboutModal === "function") aboutModal.__closeAboutModal();
      else aboutModal.remove();
      return;
    }

    const exitModal = document.getElementById("enco-android-exit-overlay");
    if (exitModal) {
      if (typeof exitModal.__closeExitModal === "function") exitModal.__closeExitModal();
      else exitModal.remove();
      return;
    }

    const customOverlay = document.getElementById("enco-custom-modal-overlay");
    if (customOverlay) {
      const cancelBtn = [...customOverlay.querySelectorAll("button")].find(b => /Batal/i.test(b.textContent));
      if (cancelBtn) cancelBtn.click();
      else customOverlay.remove();
      return;
    }

    const histSb = document.getElementById("history-sidebar");
    if (histSb?.classList.contains("history-sidebar--open")) {
      closeHistoryDrawer();
      return;
    }

    if (reportSidebar?.classList.contains("report-sidebar--open")) {
      closeReportDrawer();
      return;
    }

    const ckgPicker = document.getElementById("modal-ckgbankot-picker");
    if (ckgPicker && getComputedStyle(ckgPicker).display !== "none") {
      document.getElementById("btn-close-ckgbankot-modal")?.click();
      return;
    }

    const asikModal = document.getElementById("asik-login-screen");
    if (asikModal && getComputedStyle(asikModal).display !== "none") {
      document.getElementById("btn-asik-login-close")?.click();
      return;
    }

    if (loginScreen && getComputedStyle(loginScreen).display !== "none") {
      document.getElementById("btn-cancel-officer-modal")?.click();
      return;
    }

    const dlDrawer = document.getElementById("dl-history-drawer");
    if (dlDrawer && dlDrawer.style.display !== "none" && getComputedStyle(dlDrawer).display !== "none") {
      document.getElementById("dl-btn-close-history")?.click();
      return;
    }

    const mainVisible = mainScreen && !mainScreen.hidden && getComputedStyle(mainScreen).display !== "none";
    const portalHidden = !portalScreen || portalScreen.hidden || getComputedStyle(portalScreen).display === "none";
    if (mainVisible && portalHidden && subpageBar && !subpageBar.hidden) {
      btnBackToMenu?.click();
      return;
    }

    showAndroidExitModal();
  });

  if (isAndroidApkMode()) {
    syncAndroidBackgroundService();
  }
}

// Global modal picker untuk memilih kategori antrean CKG Bankot (CKG UMUM vs CKG SEKOLAH)
window.showCkgBankotCategoryPicker = function () {
  return new Promise((resolve) => {
    const modal = document.getElementById("modal-ckgbankot-picker");
    const btnUmum = document.getElementById("btn-pick-ckgbankot-umum");
    const btnSekolah = document.getElementById("btn-pick-ckgbankot-sekolah");
    const btnClose = document.getElementById("btn-close-ckgbankot-modal");
    const statusEl = document.getElementById("ckgbankot-modal-status");

    if (!modal) {
      resolve(null);
      return;
    }

    if (statusEl) {
      statusEl.style.display = "none";
      statusEl.textContent = "";
    }

    modal.style.display = "flex";

    const cleanUp = () => {
      modal.style.display = "none";
      btnUmum?.removeEventListener("click", onUmum);
      btnSekolah?.removeEventListener("click", onSekolah);
      btnClose?.removeEventListener("click", onClose);
      modal.removeEventListener("click", onBackdrop);
    };

    const onUmum = () => {
      cleanUp();
      resolve("UMUM");
    };

    const onSekolah = () => {
      cleanUp();
      resolve("SEKOLAH");
    };

    const onClose = () => {
      cleanUp();
      resolve(null);
    };

    const onBackdrop = (e) => {
      if (e.target === modal) {
        cleanUp();
        resolve(null);
      }
    };

    btnUmum?.addEventListener("click", onUmum);
    btnSekolah?.addEventListener("click", onSekolah);
    btnClose?.addEventListener("click", onClose);
    modal.addEventListener("click", onBackdrop);
  });
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPopup);
} else {
  initPopup();
}