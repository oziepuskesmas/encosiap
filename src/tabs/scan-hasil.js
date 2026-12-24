/**
 * scan-hasil.js
 * Scan pasien berstatus "Selesai Pemeriksaan" (valid di ASIK Kemenkes) 100% via API,
 * berfungsi di Chrome Extension, Android APK, maupun Desktop App,
 * lalu sinkronkan hasilnya ke tokozie.web.id (per Puskesmas) atau ckgbankot.web.id (khusus akun bankot).
 */
import { getLocalTodayIso } from "../services/dateUtils.js";
import { getLoggedEncoUser, syncPatientToCkgbankot, flushPendingPatientSync } from "../services/encoSyncService.js";
import { getLoggedEncoWebSession, syncEntriesBatchToEncoWeb } from "../services/encoWebService.js";

function escHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function initScanHasil() {
  const container = document.getElementById("tab-scan-hasil");
  if (!container) return;

  const PAGE_SIZE = 10;
  const todayIso = getLocalTodayIso();
  let scannedList = [];
  let currentPage = 1;
  let searchQuery = "";
  let isScanning = false;
  let cachedSchools = null;

  container.innerHTML = `
    <div class="dl-panel">
      <div class="dl-config-card" style="gap: 8px; padding: 10px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
          <span style="font-size: 12px; font-weight: 700; color: #f8fafc;">Scan Hasil Valid ASIK</span>
          <span id="sh-target-portal-badge" style="font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.35); color: #38bdf8;">Portal ENCO</span>
        </div>

        <div class="dl-config-row" style="gap: 6px;">
          <div class="dl-config-col" style="flex: 1; min-width: 0;">
            <label class="field__label" for="sh-category" style="font-size: 10.5px; margin-bottom: 3px; display: block;">Kategori Layanan</label>
            <select id="sh-category" class="field__input" style="font-size: 11px; height: 32px; width: 100%;">
              <option value="UMUM" selected>CKG Umum</option>
              <option value="SEKOLAH">CKG Sekolah</option>
            </select>
          </div>
          <div class="dl-config-col" style="flex: 1; min-width: 0; display: flex; align-items: flex-end;">
            <label style="display: flex; align-items: center; gap: 6px; font-size: 11px; color: #cbd5e1; cursor: pointer; height: 32px;">
              <input type="checkbox" id="sh-auto-sync" checked style="cursor: pointer;" />
              <span>Auto-simpan ke Portal</span>
            </label>
          </div>
        </div>

        <div id="sh-date-wrap" class="dl-config-row" style="gap: 6px;">
          <div class="dl-config-col" style="flex: 1; min-width: 0;">
            <label class="field__label" for="sh-start-date" style="font-size: 10.5px; margin-bottom: 3px; display: block;">Dari Tanggal</label>
            <input type="date" id="sh-start-date" class="field__input" value="${todayIso}" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;" />
          </div>
          <div class="dl-config-col" style="flex: 1; min-width: 0;">
            <label class="field__label" for="sh-end-date" style="font-size: 10.5px; margin-bottom: 3px; display: block;">Sampai Tanggal</label>
            <input type="date" id="sh-end-date" class="field__input" value="${todayIso}" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;" />
          </div>
        </div>

        <div id="sh-school-wrap" style="display: none; flex-direction: column; gap: 6px;">
          <div>
            <label class="field__label" for="sh-school" style="font-size: 10.5px; margin-bottom: 3px; display: block;">Sekolah</label>
            <select id="sh-school" class="field__input" style="font-size: 11px; height: 32px; width: 100%;">
              <option value="">Memuat daftar sekolah...</option>
            </select>
          </div>
          <div>
            <label class="field__label" for="sh-class" style="font-size: 10.5px; margin-bottom: 3px; display: block;">Kelas</label>
            <select id="sh-class" class="field__input" style="font-size: 11px; height: 32px; width: 100%;">
              <option value="">Semua Kelas</option>
            </select>
          </div>
        </div>
      </div>

      <div style="display: flex; gap: 6px;">
        <button id="sh-btn-scan" class="btn btn--primary" type="button" style="flex: 1.4; font-size: 11.5px; padding: 9px 10px; font-weight: 700;">
          🔍 Scan &amp; Sinkron Hasil Valid
        </button>
        <button id="sh-btn-sync" class="btn dl-btn-subtle" type="button" disabled style="flex: 1; font-size: 11px; padding: 9px 8px; font-weight: 700;">
          ☁ Kirim Ulang
        </button>
      </div>

      <div id="sh-stats-bar" class="dl-stats-bar" hidden>
        <div class="dl-stat dl-stat--ok">
          <span class="dl-stat__val" id="sh-stat-total">0</span>
          <span class="dl-stat__lbl">Valid ASIK</span>
        </div>
        <div class="dl-stat">
          <span class="dl-stat__val" id="sh-stat-inserted">0</span>
          <span class="dl-stat__lbl">Baru</span>
        </div>
        <div class="dl-stat dl-stat--warn">
          <span class="dl-stat__val" id="sh-stat-updated">0</span>
          <span class="dl-stat__lbl">Update</span>
        </div>
      </div>

      <div id="sh-status-msg" class="dl-status-msg">Pilih rentang tanggal lalu klik Scan &amp; Sinkron untuk menarik pasien Selesai Pemeriksaan dari ASIK.</div>

      <div id="sh-search-wrap" hidden>
        <input id="sh-search" type="text" class="field__input" placeholder="Cari NIK, nama, atau no. tiket..." style="width: 100%; height: 32px; font-size: 11.5px;" />
      </div>

      <ul id="sh-patient-list" class="dl-patient-list"></ul>

      <div id="sh-pagination" class="dl-pagination" style="display: none;">
        <span id="sh-page-info" class="dl-page-info"></span>
        <div id="sh-page-controls" class="dl-page-controls"></div>
      </div>
    </div>
  `;

  const catEl = container.querySelector("#sh-category");
  const autoSyncEl = container.querySelector("#sh-auto-sync");
  const dateWrap = container.querySelector("#sh-date-wrap");
  const schoolWrap = container.querySelector("#sh-school-wrap");
  const startEl = container.querySelector("#sh-start-date");
  const endEl = container.querySelector("#sh-end-date");
  const schoolEl = container.querySelector("#sh-school");
  const classEl = container.querySelector("#sh-class");
  const btnScan = container.querySelector("#sh-btn-scan");
  const btnSync = container.querySelector("#sh-btn-sync");
  const portalBadge = container.querySelector("#sh-target-portal-badge");
  const statsBar = container.querySelector("#sh-stats-bar");
  const statTotal = container.querySelector("#sh-stat-total");
  const statInserted = container.querySelector("#sh-stat-inserted");
  const statUpdated = container.querySelector("#sh-stat-updated");
  const statusMsg = container.querySelector("#sh-status-msg");
  const searchWrap = container.querySelector("#sh-search-wrap");
  const searchEl = container.querySelector("#sh-search");
  const listEl = container.querySelector("#sh-patient-list");
  const paginationEl = container.querySelector("#sh-pagination");
  const pageInfoEl = container.querySelector("#sh-page-info");
  const pageCtrlEl = container.querySelector("#sh-page-controls");

  async function refreshPortalBadge() {
    const ckgUser = await getLoggedEncoUser().catch(() => null);
    const webSess = await getLoggedEncoWebSession().catch(() => null);
    if (portalBadge) {
      if (ckgUser?.nama_user) {
        portalBadge.textContent = "ckgbankot.web.id";
      } else if (webSess?.token) {
        portalBadge.textContent = `tokozie.web.id · ${webSess.tenant?.name || "Mitra"}`;
      } else {
        portalBadge.textContent = "Portal ENCO";
      }
    }
  }
  refreshPortalBadge();

  async function loadClassesForSchool(jenjangCode) {
    if (!classEl) return;
    classEl.innerHTML = `<option value="">Semua Kelas</option>`;
    if (!jenjangCode) return;
    try {
      const res = await chrome.runtime.sendMessage({ type: "FETCH_ASIK_CLASSES_API", jenjangCode });
      const classes = res?.ok ? (res.classes || []) : [];
      for (const c of classes) {
        const opt = document.createElement("option");
        opt.value = c.kelas_code;
        opt.textContent = c.kelas_name;
        classEl.appendChild(opt);
      }
    } catch (_) {}
  }

  async function ensureSchoolsLoaded() {
    if (!schoolEl || cachedSchools) return;
    schoolEl.innerHTML = `<option value="">Memuat daftar sekolah...</option>`;
    try {
      const res = await chrome.runtime.sendMessage({ type: "FETCH_ASIK_SCHOOLS_API" });
      cachedSchools = res?.ok ? (res.schools || []) : [];
      if (!cachedSchools.length) {
        schoolEl.innerHTML = `<option value="">${escHtml(res?.error || "Daftar sekolah kosong")}</option>`;
        return;
      }
      schoolEl.innerHTML = `<option value="">-- Pilih Sekolah --</option>`;
      for (const s of cachedSchools) {
        const opt = document.createElement("option");
        opt.value = s.school_code;
        opt.dataset.jenjang = s.jenjang_code || "";
        opt.textContent = s.school_name;
        schoolEl.appendChild(opt);
      }
    } catch (_) {
      schoolEl.innerHTML = `<option value="">Gagal memuat sekolah</option>`;
    }
  }

  catEl?.addEventListener("change", () => {
    const isSchool = catEl.value === "SEKOLAH";
    if (dateWrap) dateWrap.style.display = isSchool ? "none" : "flex";
    if (schoolWrap) schoolWrap.style.display = isSchool ? "flex" : "none";
    if (isSchool) ensureSchoolsLoaded();
  });

  schoolEl?.addEventListener("change", () => {
    const opt = schoolEl.selectedOptions?.[0];
    loadClassesForSchool(opt?.dataset?.jenjang || "");
  });

  function renderList() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? scannedList.filter(p => `${p.nama || ""} ${p.nik || ""} ${p.nomorTiket || ""}`.toLowerCase().includes(q))
      : scannedList;

    if (!filtered.length) {
      listEl.innerHTML = "";
      paginationEl.style.display = "none";
      return;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);

    listEl.innerHTML = pageItems.map(p => {
      const badgeCls = p._synced ? "background:rgba(16,185,129,0.16);color:#34d399;border:1px solid rgba(16,185,129,0.4);" : "background:rgba(56,189,248,0.14);color:#38bdf8;border:1px solid rgba(56,189,248,0.35);";
      return `
        <li class="dl-patient-item" style="flex-direction:column;align-items:stretch;gap:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:11.5px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(p.nama || "-")}</strong>
            <span style="font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;flex-shrink:0;${badgeCls}">${p._synced ? "Tersinkron" : "Valid ASIK"}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:10.5px;color:#94a3b8;">
            <span>NIK: <code style="color:#cbd5e1;">${escHtml(p.nik || "-")}</code></span>
            <span>Tiket: <code style="color:#cbd5e1;">${escHtml(p.nomorTiket || "-")}</code></span>
          </div>
          <div style="font-size:10px;color:#94a3b8;">
            ${escHtml(p.isSchool ? "SEKOLAH" : "UMUM")} · Tgl: ${escHtml(p.attendDate || todayIso)}${p.sekolah ? ` · ${escHtml(p.sekolah)}` : ""}
          </div>
        </li>
      `;
    }).join("");

    paginationEl.style.display = totalPages > 1 ? "flex" : "none";
    pageInfoEl.textContent = `${start + 1}-${Math.min(start + PAGE_SIZE, filtered.length)} dari ${filtered.length}`;
    pageCtrlEl.innerHTML = `
      <button type="button" class="dl-page-btn" ${currentPage <= 1 ? "disabled" : ""} data-sh-page="${currentPage - 1}">‹</button>
      <span style="font-size:10.5px;color:#94a3b8;padding:0 6px;">${currentPage}/${totalPages}</span>
      <button type="button" class="dl-page-btn" ${currentPage >= totalPages ? "disabled" : ""} data-sh-page="${currentPage + 1}">›</button>
    `;
    pageCtrlEl.querySelectorAll("[data-sh-page]").forEach(btn => {
      btn.addEventListener("click", () => {
        const nextP = parseInt(btn.dataset.shPage, 10);
        if (nextP >= 1 && nextP <= totalPages) {
          currentPage = nextP;
          renderList();
        }
      });
    });
  }

  async function syncScannedToPortal() {
    if (!scannedList.length) return;
    await refreshPortalBadge();
    const ckgUser = await getLoggedEncoUser().catch(() => null);
    const webSess = await getLoggedEncoWebSession().catch(() => null);

    btnSync.disabled = true;
    btnSync.textContent = "Menyimpan...";
    try {
      if (ckgUser?.nama_user) {
        let count = 0;
        for (const p of scannedList) {
          await syncPatientToCkgbankot({
            nik: p.nik,
            nama: p.nama,
            tanggal_lahir: p.tanggalLahir,
            jenis_kelamin: p.jenisKelamin,
            no_tiket: p.nomorTiket,
            kategori: p.isSchool ? "SEKOLAH" : "UMUM",
            status_pendaftaran: "Sudah Terdaftar",
            status_pelayanan: "Selesai Pelayanan",
            tanggal_daftar: p.attendDate || todayIso,
            tanggal_pelayanan: p.attendDate || todayIso
          });
          p._synced = true;
          count++;
        }
        await flushPendingPatientSync();
        statInserted.textContent = count;
        statUpdated.textContent = "0";
        statusMsg.textContent = `✓ ${count} hasil valid ASIK berhasil disinkronkan ke ckgbankot.web.id.`;
        renderList();
        return;
      }

      if (webSess?.token) {
        const payload = scannedList.map(p => ({
          nik: p.nik,
          nama: p.nama,
          kategori: p.isSchool ? "SEKOLAH" : "UMUM",
          no_tiket: p.nomorTiket,
          status_pendaftaran: "Sudah Terdaftar",
          status_pelayanan: "Selesai Pelayanan",
          tanggal_daftar: p.attendDate || todayIso,
          tanggal_pelayanan: p.attendDate || todayIso,
          petugas_enco: webSess.user?.full_name || webSess.tenant?.name || "",
          raw_details: {
            source: "SCAN_ASIK_VALID",
            sekolah: p.sekolah || "",
            kelas: p.kelas || "",
            unit_pelayanan: p.unitPelayanan || ""
          }
        }));
        const res = await syncEntriesBatchToEncoWeb(payload);
        if (!res.ok) {
          statusMsg.textContent = `Gagal kirim ke tokozie.web.id: ${res.error}`;
          window.encoToast?.(res.error || "Gagal sinkron ke portal.", "error", 3500);
          return;
        }
        scannedList.forEach(p => { p._synced = true; });
        statInserted.textContent = res.inserted ?? 0;
        statUpdated.textContent = res.updated ?? 0;
        statusMsg.textContent = `✓ Selesai! ${res.inserted} data baru & ${res.updated} pembaruan tersimpan ke tokozie.web.id (${webSess.tenant?.name || "Puskesmas"}).`;
        renderList();
        return;
      }

      statusMsg.textContent = "Belum login akun ENCO. Silakan login terlebih dahulu.";
    } finally {
      btnSync.disabled = scannedList.length === 0;
      btnSync.textContent = "☁ Kirim Ulang";
    }
  }

  btnScan?.addEventListener("click", async () => {
    if (isScanning) return;
    const isSchool = catEl?.value === "SEKOLAH";
    const schoolCode = isSchool ? (schoolEl?.value || "") : "";
    const classCode = isSchool ? (classEl?.value || "") : "";
    if (isSchool && !schoolCode) {
      window.encoToast?.("Pilih Sekolah terlebih dahulu.", "warning");
      return;
    }

    isScanning = true;
    btnScan.disabled = true;
    btnSync.disabled = true;
    btnScan.textContent = "⏳ Memindai ASIK...";
    statusMsg.textContent = "Menghubungi API SehatIndonesiaku (status Selesai Pemeriksaan)...";

    try {
      const apiScan = await chrome.runtime.sendMessage({
        type: "SCAN_ASIK_LIVE_API",
        isSchool,
        includeBelum: false,
        includeSedang: false,
        includeSelesai: true,
        screeningStartDate: startEl?.value || todayIso,
        screeningEndDate: endEl?.value || todayIso,
        schoolCode,
        classCode
      });

      if (!apiScan?.ok || !Array.isArray(apiScan.patients)) {
        statusMsg.textContent = `Scan gagal: ${apiScan?.error || "Pastikan sesi ASIK aktif"}`;
        window.encoToast?.(apiScan?.error || "Scan API ASIK gagal.", "error", 3800);
        return;
      }

      scannedList = apiScan.patients.map(p => ({ ...p, _synced: false }));
      currentPage = 1;
      statsBar.hidden = false;
      statTotal.textContent = scannedList.length;
      statInserted.textContent = "0";
      statUpdated.textContent = "0";
      searchWrap.hidden = scannedList.length === 0;
      btnSync.disabled = scannedList.length === 0;

      if (!scannedList.length) {
        statusMsg.textContent = "Tidak ditemukan pasien berstatus Selesai Pemeriksaan pada filter tanggal tersebut.";
        renderList();
        return;
      }

      statusMsg.textContent = `Ditemukan ${scannedList.length} pasien valid (Selesai Pemeriksaan).`;
      renderList();

      if (autoSyncEl?.checked) {
        await syncScannedToPortal();
      }
    } finally {
      isScanning = false;
      btnScan.disabled = false;
      btnScan.textContent = "🔍 Scan & Sinkron Hasil Valid";
    }
  });

  btnSync?.addEventListener("click", () => syncScannedToPortal());
  searchEl?.addEventListener("input", () => {
    searchQuery = searchEl.value || "";
    currentPage = 1;
    renderList();
  });

  return { refreshPortalBadge };
}
