/**
 * rapihkan-data.js
 * Tab "Rapihkan Data":
 * - Upload 1 atau banyak file Excel mentah (.xlsx/.xls/.csv) sekaligus (Multi-File Merge)
 * - Deteksi baris header & pemetaan kolom otomatis (Offline) + koreksi manual
 * - Pembersihan NIK, auto-decode Tgl Lahir & JK dari NIK, normalisasi 49 Pekerjaan/Marital/Disabilitas/Kelas ASIK
 * - Default Domisili Massal, Deteksi Anomali Klinis, Popup Laporan Valid/Error/Anomali, Pecah Batch
 * - Export .xlsx identik dengan template ENCO (header berwarna, format Teks @, dropdown ASIK aktif)
 * - 1-Klik Kirim langsung ke tab One-Stop CKG atau Pendaftaran
 */

import { encoToast } from "../utils/dialog.js";
import { formatIsoToDmy } from "../services/dateUtils.js";
import {
  CLEANER_FIELDS,
  detectHeaderRowAndMapping,
  cleanAndSplitDatasets,
  recordsToBotPatients
} from "../services/dataCleanerService.js";
import {
  TEMPLATE_SCHEMAS,
  buildTemplateWorkbookBytes,
  buildErrorReportWorkbookBytes,
  triggerUint8Download
} from "../services/xlsxBuilder.js";

const DEFAULTS_STORAGE_KEY = "enco_rapihkan_defaults_v1";

function loadSavedDefaults() {
  try {
    const raw = localStorage.getItem(DEFAULTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveDefaults(obj) {
  try {
    localStorage.setItem(DEFAULTS_STORAGE_KEY, JSON.stringify(obj));
  } catch {}
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function chunkArray(arr, size) {
  if (!size || size <= 0 || arr.length <= size) return [arr];
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export function initRapihkanData({ onSendToTab = null } = {}) {
  const container = document.getElementById("tab-rapihkan-data");
  if (!container) return;

  let loadedFiles = []; // [{ fileName, raw2DRows, headerRowIndex, headers, mapping, hasSchoolCols }]
  let lastResult = null;
  let mappingOpen = false;
  let defaultsOpen = false;

  const savedDef = loadSavedDefaults();

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 8px; padding: 10px 12px 14px; box-sizing: border-box;">

      <!-- Card 1: Upload Multi-File & Mode -->
      <div class="dl-config-card" style="padding: 10px; gap: 8px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
          <label class="field__label" for="rd-mode" style="font-size: 10.5px; text-transform: none; letter-spacing: 0;">Mode Target Template</label>
          <span id="rd-file-count-badge" style="font-size: 10px; font-weight: 700; color: #94a3b8;">Belum ada file</span>
        </div>
        <select id="rd-mode" class="field__input" style="font-size: 11.5px; height: 32px; width: 100%;">
          <option value="UMUM" selected>CKG Umum (Otomatis Pisah 5 Kategori Usia)</option>
          <option value="SEKOLAH">CKG Sekolah (Format SD / SMP / SMA)</option>
        </select>

        <div style="display: flex; gap: 6px; align-items: center;">
          <button id="rd-btn-pick-files" class="btn btn--primary" type="button" style="flex: 1.5; min-height: 36px; font-size: 11.5px;">
            📁 Pilih File Excel (Bisa Banyak)
          </button>
          <button id="rd-btn-clear-files" class="btn btn--ghost-danger" type="button" hidden style="min-height: 36px; padding: 6px 10px !important; font-size: 11px !important;">
            Reset
          </button>
        </div>
        <input type="file" id="rd-file-input" accept=".xlsx,.xls,.csv" multiple hidden />

        <div id="rd-file-list" hidden style="display: flex; flex-direction: column; gap: 4px; max-height: 110px; overflow-y: auto; padding-top: 2px;"></div>
      </div>

      <!-- Card 2: Default Domisili & Opsi Pemrosesan (Collapsible) -->
      <div class="dl-config-card" style="padding: 8px 10px; gap: 6px;">
        <button id="rd-toggle-defaults" type="button" style="width: 100%; display: flex; align-items: center; justify-content: space-between; background: transparent; border: none; color: #e2e8f0; font-size: 11px; font-weight: 700; cursor: pointer; padding: 2px 0; text-align: left;">
          <span>⚙ Default Domisili Massal &amp; Opsi Batch</span>
          <span id="rd-defaults-arrow" style="color: #7dd3fc; font-size: 10px;">▼ Buka</span>
        </button>

        <div id="rd-defaults-body" hidden style="display: flex; flex-direction: column; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(148, 163, 184, 0.14);">
          <p style="margin: 0; font-size: 10px; color: #94a3b8; line-height: 1.35;">
            Hanya mengisi kolom yang <b>kosong</b> di Excel mentah (tidak menimpa data yang sudah ada).
          </p>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
            <input id="rd-def-prov" class="field__input" type="text" placeholder="Provinsi default" value="${escapeHtml(savedDef.provinsi || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
            <input id="rd-def-kab" class="field__input" type="text" placeholder="Kab/Kota default" value="${escapeHtml(savedDef.kabKota || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
            <input id="rd-def-kec" class="field__input" type="text" placeholder="Kecamatan default" value="${escapeHtml(savedDef.kecamatan || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
            <input id="rd-def-kel" class="field__input" type="text" placeholder="Kelurahan/Desa" value="${escapeHtml(savedDef.kelurahan || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
          </div>
          <div style="display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 6px;">
            <input id="rd-def-alamat" class="field__input" type="text" placeholder="Alamat default (opsional)" value="${escapeHtml(savedDef.alamat || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
            <input id="rd-def-wa" class="field__input" type="text" placeholder="WA default (08...)" value="${escapeHtml(savedDef.wa || "081225566666")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
          </div>
          <div id="rd-def-sekolah-wrap" hidden style="display: grid; grid-template-columns: 1.4fr 0.6fr; gap: 6px;">
            <input id="rd-def-sekolah" class="field__input" type="text" placeholder="Nama Sekolah default" value="${escapeHtml(savedDef.sekolah || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
            <input id="rd-def-kelas" class="field__input" type="text" placeholder="Kelas" value="${escapeHtml(savedDef.kelas || "")}" style="height: 30px; font-size: 11px; padding: 4px 8px;" />
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; align-items: center; margin-top: 2px;">
            <div>
              <label for="rd-batch-size" style="display: block; font-size: 10px; color: #94a3b8; margin-bottom: 2px;">Pecah Batch (baris/file, 0=Utuh)</label>
              <input id="rd-batch-size" class="field__input" type="number" min="0" max="5000" step="50" value="0" style="height: 30px; font-size: 11px; width: 100%; padding: 4px 8px;" />
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px; padding-top: 10px;">
              <label style="display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: #cbd5e1; cursor: pointer;">
                <input id="rd-opt-dedupe" type="checkbox" checked />
                <span>Hapus Duplikat NIK</span>
              </label>
              <label style="display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: #cbd5e1; cursor: pointer;">
                <input id="rd-opt-meter" type="checkbox" checked />
                <span>Auto TB m → cm</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Card 3: Preview & Koreksi Pemetaan Kolom (muncul setelah file dimuat) -->
      <div id="rd-mapping-card" class="dl-config-card" hidden style="padding: 8px 10px; gap: 6px;">
        <button id="rd-toggle-mapping" type="button" style="width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 6px; background: transparent; border: none; color: #e2e8f0; font-size: 11px; font-weight: 700; cursor: pointer; padding: 2px 0; text-align: left;">
          <span style="display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap;">
            <span>🔗 Pemetaan Kolom</span>
            <span id="rd-mapping-summary" style="font-size: 10px; font-weight: 600; color: #34d399;"></span>
          </span>
          <span id="rd-mapping-arrow" style="color: #7dd3fc; font-size: 10px; flex-shrink: 0;">▼ Buka</span>
        </button>
        <div id="rd-mapping-body" hidden style="display: flex; flex-direction: column; gap: 5px; max-height: 210px; overflow-y: auto; padding-top: 6px; border-top: 1px solid rgba(148, 163, 184, 0.14);"></div>
      </div>

      <!-- Tombol Proses Utama -->
      <button id="rd-btn-process" class="btn btn--primary" type="button" disabled style="width: 100%; min-height: 38px; font-size: 12px;">
        ✨ Proses &amp; Rapihkan Data
      </button>

      <!-- Section Hasil -->
      <div id="rd-result-section" hidden style="display: flex; flex-direction: column; gap: 8px;">
        <!-- Ringkasan Statistik -->
        <div id="rd-stats-box" style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;"></div>
        <div id="rd-auto-notes" hidden style="font-size: 10px; color: #7dd3fc; background: rgba(14, 165, 233, 0.1); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 8px; padding: 6px 8px; line-height: 1.4;"></div>

        <!-- Daftar Kartu Kategori Usia -->
        <div id="rd-buckets-list" style="display: flex; flex-direction: column; gap: 6px;"></div>

        <!-- Aksi Massal: Unduh Semua + Data Bermasalah -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
          <button id="rd-btn-download-all" class="btn btn-download-template-instan" type="button" style="min-height: 36px; font-size: 11px;">
            ⬇ Unduh Semua
          </button>
          <button id="rd-btn-download-errors" class="btn dl-btn-danger-subtle" type="button" hidden style="min-height: 36px; font-size: 11px;">
            ⚠ Data Bermasalah (0)
          </button>
        </div>

        <!-- Panel Peringatan Klinis -->
        <div id="rd-warnings-card" class="dl-config-card" hidden style="padding: 8px 10px; border-color: rgba(251, 191, 36, 0.4) !important;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <div id="rd-warnings-title" style="font-size: 11px; font-weight: 700; color: #fbbf24;">⚠ Peringatan Anomali</div>
            <button id="rd-btn-open-anomali" type="button" style="background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.4); color: #fde68a; border-radius: 6px; padding: 2px 7px; font-size: 9.5px; font-weight: 700; cursor: pointer; flex-shrink: 0;">Detail ↗</button>
          </div>
          <div id="rd-warnings-list" style="display: flex; flex-direction: column; gap: 3px; max-height: 120px; overflow-y: auto; font-size: 10px; color: #fde68a; margin-top: 4px;"></div>
        </div>
      </div>

    </div>
  `;

  // Element refs
  const selMode = container.querySelector("#rd-mode");
  const fileCountBadge = container.querySelector("#rd-file-count-badge");
  const btnPickFiles = container.querySelector("#rd-btn-pick-files");
  const btnClearFiles = container.querySelector("#rd-btn-clear-files");
  const fileInput = container.querySelector("#rd-file-input");
  const fileListEl = container.querySelector("#rd-file-list");

  const btnToggleDefaults = container.querySelector("#rd-toggle-defaults");
  const defaultsArrow = container.querySelector("#rd-defaults-arrow");
  const defaultsBody = container.querySelector("#rd-defaults-body");
  const defProv = container.querySelector("#rd-def-prov");
  const defKab = container.querySelector("#rd-def-kab");
  const defKec = container.querySelector("#rd-def-kec");
  const defKel = container.querySelector("#rd-def-kel");
  const defAlamat = container.querySelector("#rd-def-alamat");
  const defWa = container.querySelector("#rd-def-wa");
  const defSekolahWrap = container.querySelector("#rd-def-sekolah-wrap");
  const defSekolah = container.querySelector("#rd-def-sekolah");
  const defKelas = container.querySelector("#rd-def-kelas");
  const inputBatchSize = container.querySelector("#rd-batch-size");
  const optDedupe = container.querySelector("#rd-opt-dedupe");
  const optMeter = container.querySelector("#rd-opt-meter");

  const mappingCard = container.querySelector("#rd-mapping-card");
  const btnToggleMapping = container.querySelector("#rd-toggle-mapping");
  const mappingSummary = container.querySelector("#rd-mapping-summary");
  const mappingArrow = container.querySelector("#rd-mapping-arrow");
  const mappingBody = container.querySelector("#rd-mapping-body");

  const btnProcess = container.querySelector("#rd-btn-process");
  const resultSection = container.querySelector("#rd-result-section");
  const statsBox = container.querySelector("#rd-stats-box");
  const autoNotes = container.querySelector("#rd-auto-notes");
  const bucketsList = container.querySelector("#rd-buckets-list");
  const btnDownloadAll = container.querySelector("#rd-btn-download-all");
  const btnDownloadErrors = container.querySelector("#rd-btn-download-errors");
  const warningsCard = container.querySelector("#rd-warnings-card");
  const warningsTitle = container.querySelector("#rd-warnings-title");
  const warningsList = container.querySelector("#rd-warnings-list");
  const btnOpenAnomali = container.querySelector("#rd-btn-open-anomali");

  const syncModeUI = () => {
    const isSek = selMode.value === "SEKOLAH";
    defSekolahWrap.hidden = !isSek;
    defSekolahWrap.style.display = isSek ? "grid" : "none";
  };
  selMode.addEventListener("change", () => {
    syncModeUI();
    if (loadedFiles.length > 0 && lastResult) runProcess();
  });
  syncModeUI();

  btnToggleDefaults.addEventListener("click", () => {
    defaultsOpen = !defaultsOpen;
    defaultsBody.hidden = !defaultsOpen;
    defaultsBody.style.display = defaultsOpen ? "flex" : "none";
    defaultsArrow.textContent = defaultsOpen ? "▲ Tutup" : "▼ Buka";
  });

  btnToggleMapping.addEventListener("click", () => {
    mappingOpen = !mappingOpen;
    mappingBody.hidden = !mappingOpen;
    mappingBody.style.display = mappingOpen ? "flex" : "none";
    if (mappingArrow) mappingArrow.textContent = mappingOpen ? "▲ Tutup" : "▼ Buka";
  });

  const persistDefaultsFromInputs = () => {
    const d = {
      provinsi: defProv.value.trim(),
      kabKota: defKab.value.trim(),
      kecamatan: defKec.value.trim(),
      kelurahan: defKel.value.trim(),
      alamat: defAlamat.value.trim(),
      wa: defWa.value.trim(),
      sekolah: defSekolah.value.trim(),
      kelas: defKelas.value.trim()
    };
    saveDefaults(d);
    return d;
  };

  function renderFileList() {
    if (!loadedFiles.length) {
      fileCountBadge.textContent = "Belum ada file";
      fileCountBadge.style.color = "#94a3b8";
      fileListEl.hidden = true;
      fileListEl.innerHTML = "";
      btnClearFiles.hidden = true;
      mappingCard.hidden = true;
      btnProcess.disabled = true;
      resultSection.hidden = true;
      lastResult = null;
      return;
    }

    const totalRows = loadedFiles.reduce((a, f) => a + Math.max(0, f.raw2DRows.length - f.headerRowIndex - 1), 0);
    fileCountBadge.textContent = `${loadedFiles.length} file · ~${totalRows} baris`;
    fileCountBadge.style.color = "#34d399";
    fileListEl.hidden = false;
    fileListEl.style.display = "flex";
    btnClearFiles.hidden = false;
    mappingCard.hidden = false;
    btnProcess.disabled = false;

    fileListEl.innerHTML = loadedFiles.map((f, idx) => {
      const rowCnt = Math.max(0, f.raw2DRows.length - f.headerRowIndex - 1);
      const mappedCnt = Object.keys(f.mapping).length;
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; border-radius: 7px; background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(56, 189, 248, 0.22); font-size: 10.5px;">
          <div style="min-width: 0; flex: 1;">
            <div style="font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">📄 ${escapeHtml(f.fileName)}</div>
            <div style="font-size: 9.5px; color: #94a3b8;">~${rowCnt} baris · header baris #${f.headerRowIndex + 1} · ${mappedCnt} kolom cocok</div>
          </div>
          <button type="button" class="rd-remove-file" data-idx="${idx}" title="Hapus file ini" style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(248, 113, 113, 0.35); color: #fca5a5; border-radius: 6px; width: 22px; height: 22px; cursor: pointer; font-size: 10px; flex-shrink: 0;">✕</button>
        </div>
      `;
    }).join("");

    fileListEl.querySelectorAll(".rd-remove-file").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        loadedFiles.splice(idx, 1);
        renderFileList();
        if (loadedFiles.length) renderMappingEditor();
      });
    });
  }

  function renderMappingEditor() {
    if (!loadedFiles.length) return;
    const primary = loadedFiles[0];
    const mappedCount = Object.keys(primary.mapping).length;
    mappingSummary.textContent = `(${mappedCount} kolom cocok)`;

    const headerOptionsHtml = (selectedIdx) => {
      let opts = `<option value="-1"${selectedIdx === undefined || selectedIdx === -1 ? " selected" : ""}>— Tidak dipetakan —</option>`;
      primary.headers.forEach((h, i) => {
        opts += `<option value="${i}"${selectedIdx === i ? " selected" : ""}>Kolom ${i + 1}: ${escapeHtml(h)}</option>`;
      });
      return opts;
    };

    // Urutkan: kolom yang sudah terpetakan + identitas wajib dulu
    const orderedFields = [...CLEANER_FIELDS].sort((a, b) => {
      const aMapped = primary.mapping[a.key] !== undefined ? 0 : 1;
      const bMapped = primary.mapping[b.key] !== undefined ? 0 : 1;
      if (aMapped !== bMapped) return aMapped - bMapped;
      return 0;
    });

    mappingBody.innerHTML = orderedFields.map(f => {
      const curIdx = primary.mapping[f.key];
      const badgeColor = curIdx !== undefined ? "#34d399" : "#64748b";
      return `
        <div style="display: grid; grid-template-columns: 1.05fr 1.25fr; gap: 6px; align-items: center;">
          <div style="font-size: 10.5px; color: ${curIdx !== undefined ? "#f8fafc" : "#94a3b8"}; font-weight: ${curIdx !== undefined ? "700" : "500"}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            <span style="display: inline-block; width: 6px; height: 6px; border-radius: 99px; background: ${badgeColor}; margin-right: 4px;"></span>${escapeHtml(f.label)}
          </div>
          <select class="field__input rd-map-select" data-field="${escapeHtml(f.key)}" style="height: 26px; font-size: 10px; padding: 2px 6px;">
            ${headerOptionsHtml(curIdx)}
          </select>
        </div>
      `;
    }).join("");

    mappingBody.querySelectorAll(".rd-map-select").forEach(sel => {
      sel.addEventListener("change", () => {
        const key = sel.dataset.field;
        const val = Number(sel.value);
        // Terapkan perubahan ke semua file yang memiliki indeks kolom sama
        for (const f of loadedFiles) {
          if (val >= 0 && val < f.headers.length) f.mapping[key] = val;
          else delete f.mapping[key];
        }
        mappingSummary.textContent = `(${Object.keys(primary.mapping).length} kolom cocok)`;
      });
    });
  }

  btnPickFiles.addEventListener("click", () => fileInput.click());

  btnClearFiles.addEventListener("click", () => {
    loadedFiles = [];
    lastResult = null;
    fileInput.value = "";
    renderFileList();
  });

  fileInput.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    e.target.value = "";

    const XLSX = window.XLSX;
    if (!XLSX) {
      encoToast("Library XLSX belum siap.", "error");
      return;
    }

    let schoolHintCount = 0;
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const raw2DRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
        const det = detectHeaderRowAndMapping(raw2DRows);
        if (det.hasSchoolCols) schoolHintCount++;
        loadedFiles.push({
          fileName: file.name,
          raw2DRows,
          headerRowIndex: det.headerRowIndex,
          headers: det.headers,
          mapping: det.mapping,
          hasSchoolCols: det.hasSchoolCols
        });
      } catch (err) {
        encoToast(`Gagal membaca ${file.name}: ${err.message}`, "error");
      }
    }

    if (schoolHintCount > 0 && selMode.value === "UMUM") {
      selMode.value = "SEKOLAH";
      syncModeUI();
      encoToast("Terdeteksi kolom Sekolah/Kelas — mode otomatis dialihkan ke CKG Sekolah.", "info", 3200);
    }

    renderFileList();
    renderMappingEditor();
    runProcess();
  });

  function classifyErrorReason(reason) {
    const r = String(reason || "").toLowerCase();
    if (r.includes("duplikat nik")) return "Duplikat NIK";
    if (r.includes("ilmiah") || r.includes("e+")) return "NIK Rusak (E+)";
    if (r.includes("16 digit")) return "NIK ≠ 16 Digit";
    if (r.includes("nik kosong")) return "NIK Kosong";
    if (r.includes("tanggal lahir")) return "Tgl Lahir Invalid";
    if (r.includes("nama")) return "Nama Kosong/Pendek";
    if (r.includes("jenis kelamin")) return "JK Kosong";
    return "Lainnya";
  }

  function closeReportModal() {
    const existing = document.getElementById("rd-report-modal-backdrop");
    if (existing) existing.remove();
  }

  function openReportModal(reportType) {
    if (!lastResult) return;
    closeReportModal();

    const { buckets, errorRows, clinicalWarnings, stats } = lastResult;
    const isError = reportType === "error";
    const isAnomali = reportType === "anomali";
    const isValid = reportType === "valid";

    const accent = isError ? "#f87171" : isAnomali ? "#fbbf24" : "#34d399";
    const title = isError
      ? `Laporan Data Error (${errorRows.length})`
      : isAnomali
        ? `Laporan Anomali (${clinicalWarnings.length})`
        : `Data Valid (${stats.totalValid})`;
    const subtitle = isError
      ? "Baris di bawah tidak ikut ke Excel hasil agar tidak gagal saat upload ke ASIK."
      : isAnomali
        ? "Data tetap masuk Excel hasil dengan sorotan kuning agar mudah dicek ulang."
        : "Preview pasien yang lolos validasi & siap diunduh atau dikirim ke bot.";

    const backdrop = document.createElement("div");
    backdrop.id = "rd-report-modal-backdrop";
    backdrop.className = "rd-modal-backdrop";

    backdrop.innerHTML = `
      <div class="rd-modal" role="dialog" aria-modal="true" style="border-color: ${accent}66;">
        <div class="rd-modal__header">
          <div style="min-width: 0;">
            <div class="rd-modal__title" style="color: ${accent};">${title}</div>
            <div class="rd-modal__subtitle">${subtitle}</div>
          </div>
          <button type="button" class="rd-modal__close" id="rd-modal-close" title="Tutup">✕</button>
        </div>
        <div class="rd-modal__toolbar">
          <input id="rd-modal-search" class="field__input rd-modal__search" type="text" placeholder="${isError ? "Cari nama, NIK, file, atau alasan error..." : isAnomali ? "Cari nama, NIK, kolom, atau pesan anomali..." : "Cari nama, NIK, sekolah, kelas, atau pekerjaan..."}" />
          <div id="rd-modal-chips" class="rd-modal__chips"></div>
        </div>
        <div id="rd-modal-list" class="rd-modal__list"></div>
        <div class="rd-modal__footer">
          ${isError && errorRows.length > 0 ? `<button type="button" id="rd-modal-action" class="btn dl-btn-danger-subtle" style="flex: 1; min-height: 32px; font-size: 11px;">⬇ Unduh Laporan Error (.xlsx)</button>` : ""}
          ${isValid && stats.totalValid > 0 ? `<button type="button" id="rd-modal-action" class="btn btn-download-template-instan" style="flex: 1; min-height: 32px; font-size: 11px;">⬇ Unduh Semua Excel</button>` : ""}
          ${isAnomali ? `<span style="font-size: 9.5px; color: #94a3b8; flex: 1;">💡 Sel anomali disorot kuning di file Excel.</span>` : ""}
          <button type="button" id="rd-modal-close-btn" class="btn btn--secondary" style="min-height: 32px; padding: 4px 12px; font-size: 11px;">Tutup</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const searchInput = backdrop.querySelector("#rd-modal-search");
    const chipsWrap = backdrop.querySelector("#rd-modal-chips");
    const listWrap = backdrop.querySelector("#rd-modal-list");
    const btnAction = backdrop.querySelector("#rd-modal-action");

    let activeFilter = "ALL";
    let pageLimit = 100;

    // Build filter chips
    const chipItems = [];
    if (isError) {
      const catCounts = new Map();
      for (const err of errorRows) {
        const seenCats = new Set((err.reasons || []).map(classifyErrorReason));
        for (const cat of seenCats) {
          catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
        }
      }
      chipItems.push({ key: "ALL", label: `Semua (${errorRows.length})` });
      for (const [cat, cnt] of [...catCounts.entries()].sort((a, b) => b[1] - a[1])) {
        chipItems.push({ key: cat, label: `${cat} (${cnt})` });
      }
    } else if (isAnomali) {
      const colCounts = new Map();
      for (const w of clinicalWarnings) {
        colCounts.set(w.col, (colCounts.get(w.col) || 0) + 1);
      }
      chipItems.push({ key: "ALL", label: `Semua (${clinicalWarnings.length})` });
      for (const [col, cnt] of [...colCounts.entries()].sort((a, b) => b[1] - a[1])) {
        chipItems.push({ key: col, label: `${col} (${cnt})` });
      }
    } else {
      chipItems.push({ key: "ALL", label: `Semua (${stats.totalValid})` });
      for (const bk of Object.keys(buckets)) {
        if (buckets[bk].length > 0) {
          chipItems.push({ key: bk, label: `${TEMPLATE_SCHEMAS[bk].badge} (${buckets[bk].length})` });
        }
      }
    }

    const renderChips = () => {
      chipsWrap.innerHTML = chipItems.map(c => `
        <button type="button" class="rd-chip${activeFilter === c.key ? " rd-chip--active" : ""}" data-key="${escapeHtml(c.key)}">${escapeHtml(c.label)}</button>
      `).join("");
      chipsWrap.querySelectorAll(".rd-chip").forEach(btn => {
        btn.addEventListener("click", () => {
          activeFilter = btn.dataset.key;
          pageLimit = 100;
          renderChips();
          renderList();
        });
      });
    };

    // Flatten valid entries once if needed
    const allValidEntries = isValid
      ? Object.entries(buckets).flatMap(([bk, recs]) => recs.map(rec => ({ bk, schema: TEMPLATE_SCHEMAS[bk], rec })))
      : [];

    const renderList = () => {
      const q = (searchInput.value || "").trim().toLowerCase();

      if (isError) {
        const filtered = errorRows.filter(e => {
          if (activeFilter !== "ALL") {
            const cats = (e.reasons || []).map(classifyErrorReason);
            if (!cats.includes(activeFilter)) return false;
          }
          if (!q) return true;
          const hay = `${e.sourceFile} baris ${e.sourceRow} ${e.rawNik} ${e.rawNama} ${(e.reasons || []).join(" ")}`.toLowerCase();
          return hay.includes(q);
        });

        if (!filtered.length) {
          listWrap.innerHTML = `<div class="rd-modal__empty">${errorRows.length === 0 ? "🎉 Tidak ada data error!" : "Tidak ada data error yang cocok dengan filter."}</div>`;
          return;
        }

        const shown = filtered.slice(0, pageLimit);
        listWrap.innerHTML = shown.map((e, idx) => `
          <div class="rd-report-item rd-report-item--error">
            <div class="rd-report-item__top">
              <div class="rd-report-item__name">${idx + 1}. ${escapeHtml(e.rawNama || "(Tanpa Nama)")}</div>
              <span class="rd-badge rd-badge--row">Baris #${escapeHtml(e.sourceRow)}</span>
            </div>
            <div class="rd-report-item__meta">
              <span>📄 ${escapeHtml(e.sourceFile || "Excel")}</span>
              <span>NIK: <b>${escapeHtml(e.rawNik || "(kosong)")}</b></span>
              ${e.rawDob ? `<span>Tgl: ${escapeHtml(e.rawDob)}</span>` : ""}
              ${e.rawGender ? `<span>JK: ${escapeHtml(e.rawGender)}</span>` : ""}
            </div>
            <div class="rd-report-item__reasons">
              ${(e.reasons || []).map(r => `<div class="rd-reason-pill rd-reason-pill--error">⚠ ${escapeHtml(r)}</div>`).join("")}
            </div>
          </div>
        `).join("") + (filtered.length > shown.length
          ? `<button type="button" id="rd-modal-more" class="btn btn--secondary" style="width: 100%; min-height: 30px; font-size: 10.5px;">Tampilkan +100 lagi (sisa ${filtered.length - shown.length})</button>`
          : "");
      } else if (isAnomali) {
        const filtered = clinicalWarnings.filter(w => {
          if (activeFilter !== "ALL" && w.col !== activeFilter) return false;
          if (!q) return true;
          const hay = `${w.nama} ${w.nik} ${w.col} ${w.val} ${w.msg} ${w.sourceFile} baris ${w.sourceRow}`.toLowerCase();
          return hay.includes(q);
        });

        if (!filtered.length) {
          listWrap.innerHTML = `<div class="rd-modal__empty">${clinicalWarnings.length === 0 ? "✅ Tidak ada anomali terdeteksi." : "Tidak ada anomali yang cocok dengan filter."}</div>`;
          return;
        }

        const shown = filtered.slice(0, pageLimit);
        listWrap.innerHTML = shown.map((w, idx) => {
          const badge = TEMPLATE_SCHEMAS[w.bucket]?.badge || w.bucket;
          return `
            <div class="rd-report-item rd-report-item--warn">
              <div class="rd-report-item__top">
                <div class="rd-report-item__name">${idx + 1}. ${escapeHtml(w.nama || "(Tanpa Nama)")}</div>
                <div style="display: flex; gap: 4px; flex-shrink: 0;">
                  <span class="rd-badge">${escapeHtml(badge)}</span>
                  <span class="rd-badge rd-badge--row">Baris #${escapeHtml(w.sourceRow)}</span>
                </div>
              </div>
              <div class="rd-report-item__meta">
                <span>📄 ${escapeHtml(w.sourceFile || "Excel")}</span>
                <span>NIK: <b>${escapeHtml(w.nik || "(kosong)")}</b></span>
              </div>
              <div class="rd-reason-pill rd-reason-pill--warn">
                <b>[${escapeHtml(w.col)}${w.val ? ` = ${escapeHtml(w.val)}` : ""}]</b> ${escapeHtml(w.msg)}
              </div>
            </div>
          `;
        }).join("") + (filtered.length > shown.length
          ? `<button type="button" id="rd-modal-more" class="btn btn--secondary" style="width: 100%; min-height: 30px; font-size: 10.5px;">Tampilkan +100 lagi (sisa ${filtered.length - shown.length})</button>`
          : "");
      } else {
        const filtered = allValidEntries.filter(({ bk, rec }) => {
          if (activeFilter !== "ALL" && bk !== activeFilter) return false;
          if (!q) return true;
          const hay = `${rec["NAMA LENGKAP"]} ${rec.NIK} ${rec.SEKOLAH} ${rec.KELAS} ${rec.PEKERJAAN} ${rec["KAB/KOTA"]} ${rec.KELURAHAN}`.toLowerCase();
          return hay.includes(q);
        });

        if (!filtered.length) {
          listWrap.innerHTML = `<div class="rd-modal__empty">Tidak ada data valid yang cocok dengan filter.</div>`;
          return;
        }

        const shown = filtered.slice(0, pageLimit);
        listWrap.innerHTML = shown.map(({ schema, rec }, idx) => {
          const jkShort = rec["JENIS KELAMIN"] === "Perempuan" ? "P" : "L";
          const ageTxt = rec._age !== null && rec._age !== undefined ? `${rec._age} thn` : "";
          const extraLine = lastResult.mode === "SEKOLAH"
            ? [rec.SEKOLAH, rec.KELAS].filter(Boolean).join(" · ")
            : [rec.PEKERJAAN, rec.KELURAHAN || rec["KAB/KOTA"]].filter(Boolean).join(" · ");
          return `
            <div class="rd-report-item rd-report-item--valid">
              <div class="rd-report-item__top">
                <div class="rd-report-item__name">${idx + 1}. ${escapeHtml(rec["NAMA LENGKAP"])}</div>
                <div style="display: flex; gap: 4px; flex-shrink: 0;">
                  <span class="rd-badge" style="color: ${schema.accent}; border-color: ${schema.accent}55;">${escapeHtml(schema.badge)}</span>
                  <span class="rd-badge">${jkShort}</span>
                </div>
              </div>
              <div class="rd-report-item__meta">
                <span>NIK: <b>${escapeHtml(rec.NIK || "—")}</b></span>
                <span>Tgl: ${escapeHtml(formatIsoToDmy(rec["TANGGAL LAHIR"]))}${ageTxt ? ` (${ageTxt})` : ""}</span>
                <span>Baris #${escapeHtml(rec._sourceRow)}</span>
              </div>
              ${extraLine ? `<div style="font-size: 9.5px; color: #94a3b8; margin-top: 2px;">${escapeHtml(extraLine)}</div>` : ""}
            </div>
          `;
        }).join("") + (filtered.length > shown.length
          ? `<button type="button" id="rd-modal-more" class="btn btn--secondary" style="width: 100%; min-height: 30px; font-size: 10.5px;">Tampilkan +100 lagi (sisa ${filtered.length - shown.length})</button>`
          : "");
      }

      const moreBtn = listWrap.querySelector("#rd-modal-more");
      if (moreBtn) {
        moreBtn.addEventListener("click", () => {
          pageLimit += 100;
          renderList();
        });
      }
    };

    const onEsc = (ev) => {
      if (ev.key === "Escape") cleanup();
    };
    const cleanup = () => {
      document.removeEventListener("keydown", onEsc);
      closeReportModal();
    };

    document.addEventListener("keydown", onEsc);
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) cleanup();
    });
    backdrop.querySelector("#rd-modal-close")?.addEventListener("click", cleanup);
    backdrop.querySelector("#rd-modal-close-btn")?.addEventListener("click", cleanup);
    searchInput.addEventListener("input", () => {
      pageLimit = 100;
      renderList();
    });

    if (btnAction) {
      btnAction.addEventListener("click", () => {
        if (isError) {
          const bytes = buildErrorReportWorkbookBytes(lastResult.errorRows);
          triggerUint8Download(bytes, "DATA_BERMASALAH_CKG.xlsx");
          encoToast(`Mengunduh ${lastResult.errorRows.length} baris data bermasalah.`, "warning", 2400);
        } else if (isValid) {
          const nonEmptyKeys = Object.keys(lastResult.buckets).filter(k => lastResult.buckets[k].length > 0);
          nonEmptyKeys.forEach((bk, idx) => setTimeout(() => downloadBucket(bk), idx * 400));
        }
      });
    }

    renderChips();
    renderList();
  }

  btnOpenAnomali?.addEventListener("click", () => openReportModal("anomali"));

  function downloadBucket(bucketKey) {
    if (!lastResult) return;
    const records = lastResult.buckets[bucketKey] || [];
    if (!records.length) return;
    const schema = TEMPLATE_SCHEMAS[bucketKey];
    const batchSize = Math.max(0, parseInt(inputBatchSize.value, 10) || 0);
    const chunks = chunkArray(records, batchSize);
    const fullWarns = lastResult.warnCellsByBucket[bucketKey] || new Set();

    chunks.forEach((part, idx) => {
      // Re-index warnCells for this batch chunk
      const offset = idx * (batchSize || records.length);
      const partWarns = new Set();
      for (const cellKey of fullWarns) {
        const [rStr, cStr] = cellKey.split(":");
        const r = Number(rStr);
        if (r >= offset && r < offset + part.length) {
          partWarns.add(`${r - offset}:${cStr}`);
        }
      }
      const bytes = buildTemplateWorkbookBytes(bucketKey, part, partWarns);
      const suffix = chunks.length > 1 ? `_BATCH_${idx + 1}` : "";
      const fileName = `${schema.filePrefix}${suffix}.xlsx`;
      setTimeout(() => triggerUint8Download(bytes, fileName), idx * 240);
    });
    encoToast(
      chunks.length > 1
        ? `Mengunduh ${chunks.length} file batch untuk ${schema.label}`
        : `Mengunduh ${schema.label} (${records.length} pasien)`,
      "success",
      2400
    );
  }

  function sendBucketToTab(bucketKey, targetTab) {
    if (!lastResult) return;
    const records = lastResult.buckets[bucketKey] || [];
    if (!records.length) return;
    const schema = TEMPLATE_SCHEMAS[bucketKey];
    const category = bucketKey === "sekolah" ? "SEKOLAH" : "UMUM";
    const botPatients = recordsToBotPatients(records, category);
    const label = `[Rapihkan Data] ${schema.label} (${records.length} pasien)`;

    if (typeof onSendToTab === "function") {
      onSendToTab({ targetTab, category, patients: botPatients, fileName: label });
    } else {
      window.dispatchEvent(
        new CustomEvent("enco:import-cleaned-patients", {
          detail: { targetTab, category, patients: botPatients, fileName: label }
        })
      );
    }
  }

  function runProcess() {
    if (!loadedFiles.length) return;
    const defaults = persistDefaultsFromInputs();
    lastResult = cleanAndSplitDatasets(loadedFiles, {
      mode: selMode.value,
      defaults,
      autoFixMeterToCm: !!optMeter.checked,
      dedupeNik: !!optDedupe.checked
    });

    const { stats, buckets, errorRows, clinicalWarnings } = lastResult;
    resultSection.hidden = false;
    resultSection.style.display = "flex";

    // Stats cards (Valid, Error, Anomali dapat diklik untuk membuka popup laporan detail)
    const statItems = [
      { key: "total", label: "Total", val: stats.totalRawRows, color: "#e2e8f0", clickable: false, hint: "" },
      { key: "valid", label: "Valid", val: stats.totalValid, color: "#34d399", clickable: true, hint: "Lihat ↗" },
      { key: "error", label: "Error", val: stats.totalErrors, color: stats.totalErrors ? "#f87171" : "#64748b", clickable: true, hint: "Laporan ↗" },
      { key: "anomali", label: "Anomali", val: stats.clinicalWarningCount, color: stats.clinicalWarningCount ? "#fbbf24" : "#64748b", clickable: true, hint: "Detail ↗" }
    ];
    statsBox.innerHTML = statItems.map(s => {
      if (!s.clickable) {
        return `
          <div class="rd-stat-card">
            <div class="rd-stat-card__val" style="color: ${s.color};">${s.val}</div>
            <div class="rd-stat-card__label">${s.label}</div>
          </div>
        `;
      }
      return `
        <button type="button" class="rd-stat-card rd-stat-card--clickable rd-stat-card--${s.key}" data-report="${s.key}" title="Klik untuk melihat laporan ${s.label}">
          <div class="rd-stat-card__val" style="color: ${s.color};">${s.val}</div>
          <div class="rd-stat-card__label">${s.label}</div>
          <div class="rd-stat-card__hint">${s.hint}</div>
        </button>
      `;
    }).join("");

    statsBox.querySelectorAll(".rd-stat-card--clickable").forEach(btn => {
      btn.addEventListener("click", () => openReportModal(btn.dataset.report));
    });

    // Auto-fix notes
    const notes = [];
    if (stats.autoDecodedDobCount > 0) notes.push(`• ${stats.autoDecodedDobCount} tanggal lahir terisi otomatis dari NIK`);
    if (stats.autoDecodedGenderCount > 0) notes.push(`• ${stats.autoDecodedGenderCount} jenis kelamin terisi otomatis dari NIK`);
    if (stats.autoConvertedMeterCount > 0) notes.push(`• ${stats.autoConvertedMeterCount} tinggi badan dikonversi m → cm`);
    if (stats.autoNormalizedKelasCount > 0) notes.push(`• ${stats.autoNormalizedKelasCount} kolom kelas dinormalisasi ke format Kelas 1–12`);
    if (stats.duplicateNikCount > 0) notes.push(`• ${stats.duplicateNikCount} duplikat NIK dipisahkan ke Data Bermasalah`);
    if (notes.length) {
      autoNotes.hidden = false;
      autoNotes.innerHTML = notes.join("<br>");
    } else {
      autoNotes.hidden = true;
    }

    // Bucket cards
    const batchSize = Math.max(0, parseInt(inputBatchSize.value, 10) || 0);
    const bucketKeys = Object.keys(buckets);
    bucketsList.innerHTML = bucketKeys.map(bk => {
      const schema = TEMPLATE_SCHEMAS[bk];
      const rows = buckets[bk];
      const countL = rows.filter(r => r["JENIS KELAMIN"] === "Laki-laki").length;
      const countP = rows.length - countL;
      const warnCnt = (lastResult.warnCellsByBucket[bk] || new Set()).size;
      const batchCnt = batchSize > 0 && rows.length > batchSize ? Math.ceil(rows.length / batchSize) : 1;
      const disabled = rows.length === 0;

      return `
        <div style="padding: 9px 10px; border-radius: 10px; background: rgba(15, 23, 42, 0.82); border: 1px solid ${disabled ? "rgba(148, 163, 184, 0.14)" : `${schema.accent}55`}; opacity: ${disabled ? "0.55" : "1"}; display: flex; flex-direction: column; gap: 7px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 7px; min-width: 0;">
              <span style="padding: 2px 6px; border-radius: 6px; font-size: 9.5px; font-weight: 800; color: ${schema.accent}; background: rgba(15, 23, 42, 0.95); border: 1px solid ${schema.accent}55; flex-shrink: 0;">${schema.badge}</span>
              <div style="min-width: 0;">
                <div style="font-size: 11.5px; font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${schema.label}</div>
                <div style="font-size: 10px; color: #94a3b8;">
                  ${rows.length} pasien (${countL} L · ${countP} P)${batchCnt > 1 ? ` · ${batchCnt} batch` : ""}${warnCnt ? ` · <span style="color:#fbbf24">⚠ ${warnCnt} sel</span>` : ""}
                </div>
              </div>
            </div>
          </div>
          ${disabled ? "" : `
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px;">
            <button type="button" class="btn btn-download-template-instan rd-dl-bucket" data-bucket="${bk}" style="min-height: 30px; padding: 4px 6px; font-size: 10.5px;">⬇ Excel</button>
            <button type="button" class="btn btn--primary rd-send-bucket" data-bucket="${bk}" data-target="daftar-layani" style="min-height: 30px; padding: 4px 6px; font-size: 10.5px;">→ One-Stop</button>
            <button type="button" class="btn btn--secondary rd-send-bucket" data-bucket="${bk}" data-target="pendaftaran" style="min-height: 30px; padding: 4px 6px; font-size: 10.5px;">→ Daftar</button>
          </div>`}
        </div>
      `;
    }).join("");

    bucketsList.querySelectorAll(".rd-dl-bucket").forEach(btn => {
      btn.addEventListener("click", () => downloadBucket(btn.dataset.bucket));
    });
    bucketsList.querySelectorAll(".rd-send-bucket").forEach(btn => {
      btn.addEventListener("click", () => sendBucketToTab(btn.dataset.bucket, btn.dataset.target));
    });

    // Bottom mass buttons
    btnDownloadAll.disabled = stats.totalValid === 0;
    if (errorRows.length > 0) {
      btnDownloadErrors.hidden = false;
      btnDownloadErrors.textContent = `⚠ Data Bermasalah (${errorRows.length})`;
      btnDownloadAll.style.gridColumn = "span 1";
    } else {
      btnDownloadErrors.hidden = true;
      btnDownloadAll.style.gridColumn = "1 / -1";
    }

    // Clinical warnings panel
    if (clinicalWarnings.length > 0) {
      warningsCard.hidden = false;
      warningsTitle.textContent = `⚠ ${clinicalWarnings.length} Peringatan Anomali (ditandai kuning di Excel)`;
      warningsList.innerHTML = clinicalWarnings.slice(0, 15).map(w => `
        <div style="padding: 3px 6px; border-radius: 5px; background: rgba(245, 158, 11, 0.1);">
          <b>${escapeHtml(w.nama)}</b> (baris ${w.sourceRow}): ${escapeHtml(w.msg)}
        </div>
      `).join("") + (clinicalWarnings.length > 15 ? `<div style="color:#94a3b8;padding:2px 6px;">...klik tombol Detail ↗ di atas untuk melihat seluruh ${clinicalWarnings.length} anomali.</div>` : "");
    } else {
      warningsCard.hidden = true;
    }
  }

  btnProcess.addEventListener("click", () => {
    runProcess();
    if (lastResult) {
      encoToast(
        `Selesai! ${lastResult.stats.totalValid} data rapi, ${lastResult.stats.totalErrors} bermasalah.`,
        lastResult.stats.totalValid > 0 ? "success" : "warning",
        2800
      );
    }
  });

  btnDownloadAll.addEventListener("click", () => {
    if (!lastResult) return;
    const nonEmptyKeys = Object.keys(lastResult.buckets).filter(k => lastResult.buckets[k].length > 0);
    if (!nonEmptyKeys.length) return;
    nonEmptyKeys.forEach((bk, idx) => {
      setTimeout(() => downloadBucket(bk), idx * 400);
    });
  });

  btnDownloadErrors.addEventListener("click", () => {
    if (!lastResult?.errorRows?.length) return;
    const bytes = buildErrorReportWorkbookBytes(lastResult.errorRows);
    triggerUint8Download(bytes, "DATA_BERMASALAH_CKG.xlsx");
    encoToast(`Mengunduh ${lastResult.errorRows.length} baris data bermasalah.`, "warning", 2400);
  });
}
