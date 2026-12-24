/**
 * desktop-boot.js (Tauri v2 Native Rust Edition)
 * 1. Muat background.js & popup.js secara paralel agar startup cepat.
 * 2. Cek pembaruan ke Cloudflare R2 di latar belakang.
 * 3. Jika ada versi baru -> tampilkan notifikasi + popup rapi Download Versi Terbaru.
 * 4. Jika user menolak -> aplikasi langsung keluar.
 */
const SPLASH_MIN_MS = 200;
const bootStartMs = Date.now();
let desktopUpdatePromptShown = false;

function setSplashText(msg) {
  const el = document.querySelector("#enco-desktop-splash .enco-splash__text");
  if (el) el.textContent = msg;
}

function hideDesktopSplash(immediate = false) {
  const el = document.getElementById("enco-desktop-splash");
  if (!el) return;
  const elapsed = Date.now() - bootStartMs;
  const wait = immediate ? 0 : Math.max(0, SPLASH_MIN_MS - elapsed);
  setTimeout(() => {
    el.classList.add("enco-splash--hide");
    setTimeout(() => el.remove(), 260);
  }, wait);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildUpdatePopupHtml(upd) {
  const items = Array.isArray(upd.changelog) && upd.changelog.length
    ? upd.changelog
    : [`Pembaruan aplikasi ENCO Desktop ke versi v${upd.remoteVersion}`];
  const listHtml = items
    .map(
      (line) =>
        `<li style="margin:0 0 6px;padding:0;line-height:1.45;color:#e2e8f0;">${escapeHtml(line)}</li>`
    )
    .join("");

  const sameVersion = String(upd.localVersion || "").trim() === String(upd.remoteVersion || "").trim();
  const versionBadgeHtml = sameVersion && Number(upd.remoteBuild || 0) > 0
    ? `<span>v${escapeHtml(upd.remoteVersion)}</span><span style="opacity:0.75;">&bull;</span><span>Update #${escapeHtml(upd.remoteBuild)}</span>`
    : `<span>v${escapeHtml(upd.localVersion)}</span><span style="opacity:0.75;">&rarr;</span><span>v${escapeHtml(upd.remoteVersion)}</span>`;

  return `
    <div style="text-align:center;font-family:inherit;padding:2px 0 0;">
      <div style="width:48px;height:48px;margin:0 auto 12px;border-radius:14px;background:rgba(14,165,233,0.14);border:1px solid rgba(56,189,248,0.35);display:flex;align-items:center;justify-content:center;color:#38bdf8;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
      </div>
      <div style="font-size:18px;font-weight:800;color:#f8fafc;line-height:1.25;margin:0 0 8px;">Update ENCO Desktop</div>
      <div style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:5px 12px;border-radius:999px;background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.38);color:#6ee7b7;font-size:12px;font-weight:700;line-height:1.15;margin:0 auto 14px;">
        ${versionBadgeHtml}
      </div>
      <div style="text-align:left;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:12px 14px 8px;margin:0 0 12px;">
        <div style="font-size:11.5px;font-weight:700;color:#93c5fd;text-transform:uppercase;letter-spacing:0.04em;margin:0 0 8px;">Pembaruan Tersedia</div>
        <ul style="margin:0;padding-left:18px;font-size:12.5px;list-style:disc;">${listHtml}</ul>
      </div>
      <div style="font-size:11.5px;color:#94a3b8;line-height:1.45;margin:0;">
        Klik <strong style="color:#e2e8f0;">Download Versi Terbaru</strong> untuk membuka halaman download di browser dan menutup aplikasi secara otomatis.
      </div>
    </div>
  `;
}

async function fetchDesktopUpdateMeta(bridge) {
  if (!bridge?.checkDesktopUpdate) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upd = await Promise.race([
        bridge.checkDesktopUpdate(),
        new Promise((resolve) => setTimeout(() => resolve(null), 8500))
      ]);
      if (upd) return upd;
    } catch (_) {}
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

function showFallbackUpdateModal(upd, bridge) {
  return new Promise((resolve) => {
    const existing = document.getElementById("enco-dsk-update-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "enco-dsk-update-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:999999;background:rgba(2,6,23,0.84);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;";

    const card = document.createElement("div");
    card.style.cssText = "width:100%;max-width:390px;background:#0f172a;color:#e2e8f0;border:1px solid rgba(148,163,184,0.26);border-radius:16px;padding:20px 18px 16px;box-shadow:0 24px 60px rgba(0,0,0,0.75);font-family:inherit;box-sizing:border-box;";
    card.innerHTML = `
      ${buildUpdatePopupHtml(upd)}
      <div style="display:flex;gap:10px;margin-top:16px;">
        <button id="dsk-fb-reject" type="button" style="flex:1;height:40px;border-radius:10px;border:1px solid rgba(248,113,113,0.45);background:#ef4444;color:#fff;font-weight:700;font-size:12.5px;cursor:pointer;">Tolak &amp; Keluar</button>
        <button id="dsk-fb-download" type="button" style="flex:1.25;height:40px;border-radius:10px;border:0;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;font-weight:700;font-size:12.5px;cursor:pointer;">Download Versi Terbaru</button>
      </div>
    `;
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    card.querySelector("#dsk-fb-reject").addEventListener("click", async () => {
      overlay.remove();
      await bridge.windowForceClose?.();
      resolve(false);
    });
    card.querySelector("#dsk-fb-download").addEventListener("click", async () => {
      overlay.remove();
      const baseUrl = String(upd.exeUrl || "").trim();
      const sep = baseUrl.includes("?") ? "&" : "?";
      const downloadUrl = baseUrl ? `${baseUrl}${sep}b=${encodeURIComponent(upd.remoteBuild || Date.now())}` : baseUrl;
      await bridge.openExternal?.(downloadUrl);
      await new Promise((r) => setTimeout(r, 250));
      await bridge.windowForceClose?.();
      resolve(false);
    });
  });
}

async function promptDesktopUpdateIfAvailable() {
  const bridge = window.encoDesktop;
  if (!bridge?.checkDesktopUpdate || desktopUpdatePromptShown) return true;

  const upd = await fetchDesktopUpdateMeta(bridge);
  if (!upd?.hasUpdate || !upd?.exeUrl) {
    return true;
  }

  desktopUpdatePromptShown = true;
  hideDesktopSplash(true);

  bridge.showNotification?.({
    title: `Update ENCO Desktop v${upd.remoteVersion} Tersedia`,
    body: `Versi Anda v${upd.localVersion}. Silakan download versi terbaru.`
  })?.catch?.(() => {});

  for (let i = 0; i < 10 && typeof window.Swal?.fire !== "function"; i++) {
    await new Promise((r) => setTimeout(r, 150));
  }

  if (typeof window.Swal?.fire !== "function") {
    return showFallbackUpdateModal(upd, bridge);
  }

  const html = buildUpdatePopupHtml(upd);

  while (true) {
    const res = await window.Swal.fire({
      html,
      showCancelButton: true,
      confirmButtonText: "Download Versi Terbaru",
      cancelButtonText: "Tolak & Keluar",
      reverseButtons: true,
      allowOutsideClick: false,
      allowEscapeKey: false,
      padding: "20px 18px 18px",
      customClass: {
        popup: "enco-swal-popup",
        confirmButton: "enco-swal-btn-primary",
        cancelButton: "enco-swal-btn-danger"
      }
    });

    if (!res.isConfirmed) {
      await bridge.windowForceClose?.();
      return false;
    }

    const baseUrl = String(upd.exeUrl || "").trim();
    const sep = baseUrl.includes("?") ? "&" : "?";
    const downloadUrl = baseUrl ? `${baseUrl}${sep}b=${encodeURIComponent(upd.remoteBuild || Date.now())}` : baseUrl;
    await bridge.openExternal?.(downloadUrl);
    await new Promise((r) => setTimeout(r, 250));
    await bridge.windowForceClose?.();
    return false;
  }
}

async function bootEncoDesktop() {
  const bgUpdatePromise = promptDesktopUpdateIfAvailable().catch(() => true);

  setSplashText("Menyiapkan aplikasi...");
  try {
    await chrome.storage.local.set({
      asik_api_mode: "auto",
      asik_login_no_tab: true
    }).catch(() => {});

    try {
      await import("./src/background.js");
    } catch (err) {
      console.error("[ENCO Desktop Boot] background.js warning:", err);
    }

    await import("./src/popup.js");

    if (typeof window.__initEncoDesktopShell === "function") {
      window.__initEncoDesktopShell();
    }
  } catch (err) {
    console.error("[ENCO Desktop Boot] error:", err);
  } finally {
    hideDesktopSplash();
  }

  await bgUpdatePromise;
}

bootEncoDesktop();
