/**
 * tatalaksana-lanjutan.js
 * Modul Tatalaksana Lanjutan (100% Pure API, tanpa DOM)
 * Scan pasien "Selesai Pemeriksaan" berdasarkan rentang tanggal,
 * lalu mengisi & mengirim form Tatalaksana via API dengan aturan Excel opsional.
 */
import { getLocalTodayIso, formatIsoToDmy } from "../services/dateUtils.js";

export function initTatalaksanaLanjutan() {
  const container = document.getElementById("tab-tatalaksana-lanjutan");
  if (!container) return;

  const STATE_KEY = "enco_tatalaksana_state";
  const PAGE_SIZE = 10;

  let patients = [];
  let excelRules = [];
  let excelFileName = "";
  let isRunning = false;
  let currentPage = 1;
  let activeFilter = "all";
  let isSetupCollapsed = false;

  const todayStr = getLocalTodayIso();

  container.innerHTML = `
    <div class="dl-panel">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
        <span id="tl-setup-summary" style="font-size: 10.5px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Pengaturan Scan &amp; Aturan Tatalaksana</span>
        <button id="tl-btn-toggle-setup" class="dl-page-btn" type="button" style="padding: 0 8px; height: 22px; font-size: 10px; color: #38bdf8; border-color: rgba(56, 189, 248, 0.35); white-space: nowrap;">
          ▲ Sembunyikan
        </button>
      </div>

      <div id="tl-setup-section" style="display: flex; flex-direction: column; gap: 8px;">
        <div class="dl-config-card" style="gap: 8px; padding: 10px;">
          <!-- Rentang Tanggal Scan -->
          <div class="dl-config-row" style="gap: 6px;">
            <div class="dl-config-col" style="flex: 1; min-width: 0;">
              <label class="field__label" for="tl-start-date" style="font-size: 10.5px; margin-bottom: 3px; display: block; text-transform: none; letter-spacing: 0;">Dari Tanggal</label>
              <input type="date" id="tl-start-date" class="field__input" value="${todayStr}" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;">
            </div>
            <div class="dl-config-col" style="flex: 1; min-width: 0;">
              <label class="field__label" for="tl-end-date" style="font-size: 10.5px; margin-bottom: 3px; display: block; text-transform: none; letter-spacing: 0;">Sampai Tanggal</label>
              <input type="date" id="tl-end-date" class="field__input" value="${todayStr}" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;">
            </div>
          </div>

          <!-- Jeda, Jumlah Dikerjakan, Paralel -->
          <div class="dl-config-row" style="gap: 6px;">
            <div class="dl-config-col" style="flex: 0.9; min-width: 0;">
              <label class="field__label" for="tl-delay" style="font-size: 10.5px; margin-bottom: 3px; display: block; text-transform: none; letter-spacing: 0; white-space: nowrap;">Jeda (dtk)</label>
              <select id="tl-delay" class="field__input" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;">
                <option value="0.5">0.5</option>
                <option value="1" selected>1</option>
                <option value="1.5">1.5</option>
              </select>
            </div>
            <div class="dl-config-col" style="flex: 1.1; min-width: 0;">
              <label class="field__label" for="tl-limit" style="font-size: 10.5px; margin-bottom: 3px; display: block; text-transform: none; letter-spacing: 0; white-space: nowrap;">Jml Dikerjakan</label>
              <input type="number" id="tl-limit" class="field__input" min="0" step="1" value="0" title="0 = kerjakan semua pasien belum selesai" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;">
            </div>
            <div class="dl-config-col" style="flex: 0.8; min-width: 0;">
              <label class="field__label" for="tl-concurrent" style="font-size: 10.5px; margin-bottom: 3px; display: block; text-transform: none; letter-spacing: 0; white-space: nowrap;">Paralel</label>
              <select id="tl-concurrent" class="field__input" title="Jumlah pasien diproses bersamaan via API (1-5)" style="font-size: 11px; height: 32px; width: 100%; padding: 4px 6px;">
                <option value="1" selected>1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
              </select>
            </div>
          </div>
          <p class="field__hint" style="margin: 0; font-size: 10px; color: #94a3b8;">
            Jml Dikerjakan = <code>0</code> berarti proses semua hasil scan. Jika tanpa Excel, bot otomatis menjawab seolah-olah sudah ditatalaksana.
          </p>

          <!-- Template & Upload Excel Aturan -->
          <div style="display: flex; gap: 6px; align-items: center;">
            <button id="tl-btn-download-template" class="btn dl-btn-subtle" type="button" style="flex: 1; min-width: 0; font-size: 10.5px; padding: 6px 8px; white-space: nowrap; text-transform: none; background: rgba(16, 185, 129, 0.14) !important; color: #34d399 !important; border-color: rgba(52, 211, 153, 0.45) !important;">
              ⬇ Template Excel
            </button>
            <button id="tl-btn-upload-excel" class="btn dl-btn-subtle" type="button" style="flex: 1.2; min-width: 0; font-size: 10.5px; padding: 6px 8px; white-space: nowrap; text-transform: none; color: #f8fafc !important; border-color: rgba(56, 189, 248, 0.35) !important;">
              📁 Upload Excel Jawaban
            </button>
            <button id="tl-btn-clear-excel" class="btn dl-btn-danger-subtle" type="button" hidden title="Hapus aturan Excel (kembali ke mode default)" style="font-size: 10.5px; padding: 6px 8px; white-space: nowrap; text-transform: none;">
              ✕
            </button>
          </div>
          <div id="tl-excel-info" style="font-size: 10.5px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            Mode jawaban: Default (otomatis sudah ditatalaksana)
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <label class="field__toggle-label" style="font-size: 11px; cursor: pointer; display: flex; align-items: center; gap: 6px; color: #cbd5e1;">
              <input type="checkbox" id="tl-dry-run" style="cursor: pointer;">
              <span>Simulasi (Dry Run)</span>
            </label>
            <button id="tl-btn-clear" class="btn dl-btn-danger-subtle" type="button" hidden style="font-size: 10px; padding: 3px 8px; white-space: nowrap; text-transform: none;">
              Hapus List
            </button>
          </div>
        </div>

        <!-- Scan Button -->
        <button id="tl-btn-scan" class="btn dl-btn-subtle" type="button" style="width: 100%; font-size: 11px; padding: 8px 10px; font-weight: 700; text-transform: none; color: #38bdf8 !important; border-color: rgba(56, 189, 248, 0.45) !important;">
          🔍 Scan Pasien Selesai Pemeriksaan (API)
        </button>
      </div>

      <!-- Start / Stop -->
      <div style="display: flex; gap: 6px;">
        <button id="tl-btn-start" class="btn btn--primary dl-btn-start" type="button" disabled style="width: 100%; font-size: 11.5px; padding: 8px 12px; font-weight: 700; white-space: nowrap; display: flex; align-items: center; justify-content: center;">
          ▶ Mulai Tatalaksana Lanjutan
        </button>
        <button id="tl-btn-stop" class="btn btn--danger dl-btn-stop" type="button" hidden style="width: 100%; font-size: 11.5px; padding: 8px 12px; font-weight: 700;">
          ■ Hentikan Proses
        </button>
      </div>

      <input type="file" id="tl-excel-file" accept=".xlsx,.xls,.csv" hidden />

      <!-- Stats Bar -->
      <div id="tl-stats-bar" class="dl-stats-bar" hidden>
        <div class="dl-stat">
          <span class="dl-stat__val" id="tl-stat-total">0</span>
          <span class="dl-stat__lbl">Total</span>
        </div>
        <div class="dl-stat dl-stat--ok">
          <span class="dl-stat__val" id="tl-stat-done">0</span>
          <span class="dl-stat__lbl">Selesai</span>
        </div>
        <div class="dl-stat dl-stat--warn">
          <span class="dl-stat__val" id="tl-stat-already">0</span>
          <span class="dl-stat__lbl">Sudah</span>
        </div>
        <div class="dl-stat dl-stat--err">
          <span class="dl-stat__val" id="tl-stat-err">0</span>
          <span class="dl-stat__lbl">Error</span>
        </div>
      </div>

      <div id="tl-progress-wrap" hidden style="background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 8px; padding: 7px 9px; display: flex; flex-direction: column; gap: 5px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10.5px;">
          <span id="tl-progress-label" style="color: #e2e8f0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Memproses...</span>
          <span id="tl-progress-pct" style="color: #38bdf8; font-weight: 700; flex-shrink: 0;">0%</span>
        </div>
        <div style="width: 100%; height: 6px; background: rgba(148, 163, 184, 0.2); border-radius: 999px; overflow: hidden;">
          <div id="tl-progress-fill" class="enco-progress-fill" style="width: 0%;"></div>
        </div>
      </div>

      <div id="tl-status-msg" class="dl-status-msg">Pilih rentang tanggal lalu klik Scan Pasien Selesai Pemeriksaan.</div>

      <div id="tl-filter-bar" class="dl-filter-bar" hidden></div>
      <ul id="tl-patient-list" class="dl-patient-list"></ul>

      <div id="tl-pagination" class="dl-pagination" style="display: none;">
        <span id="tl-page-info" class="dl-page-info"></span>
        <div id="tl-page-controls" class="dl-page-controls"></div>
      </div>
    </div>
  `;

  const btnToggleSetup = container.querySelector("#tl-btn-toggle-setup");
  const setupSection = container.querySelector("#tl-setup-section");
  const setupSummary = container.querySelector("#tl-setup-summary");
  const inputStartDate = container.querySelector("#tl-start-date");
  const inputEndDate = container.querySelector("#tl-end-date");
  const inputDelay = container.querySelector("#tl-delay");
  const inputLimit = container.querySelector("#tl-limit");
  const inputConcurrent = container.querySelector("#tl-concurrent");
  const chkDryRun = container.querySelector("#tl-dry-run");
  const btnDownloadTemplate = container.querySelector("#tl-btn-download-template");
  const btnUploadExcel = container.querySelector("#tl-btn-upload-excel");
  const btnClearExcel = container.querySelector("#tl-btn-clear-excel");
  const excelInfo = container.querySelector("#tl-excel-info");
  const btnClear = container.querySelector("#tl-btn-clear");
  const btnScan = container.querySelector("#tl-btn-scan");
  const btnStart = container.querySelector("#tl-btn-start");
  const btnStop = container.querySelector("#tl-btn-stop");
  const fileInput = container.querySelector("#tl-excel-file");
  const statsBar = container.querySelector("#tl-stats-bar");
  const statTotal = container.querySelector("#tl-stat-total");
  const statDone = container.querySelector("#tl-stat-done");
  const statAlready = container.querySelector("#tl-stat-already");
  const statErr = container.querySelector("#tl-stat-err");
  const progressWrap = container.querySelector("#tl-progress-wrap");
  const progressLabel = container.querySelector("#tl-progress-label");
  const progressPct = container.querySelector("#tl-progress-pct");
  const progressFill = container.querySelector("#tl-progress-fill");
  const statusMsg = container.querySelector("#tl-status-msg");

  let isScanning = false;
  function setProgressBar(visible, pct = 0, label = "") {
    if (!progressWrap) return;
    progressWrap.hidden = !visible;
    progressWrap.style.display = visible ? "flex" : "none";
    if (!visible) return;
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    progressPct.textContent = `${safePct}%`;
    progressFill.style.width = `${safePct}%`;
    if (label) progressLabel.textContent = label;
  }
  setProgressBar(false);
  const filterBarEl = container.querySelector("#tl-filter-bar");
  const patientListUl = container.querySelector("#tl-patient-list");
  const paginationEl = container.querySelector("#tl-pagination");
  const pageInfoEl = container.querySelector("#tl-page-info");
  const pageControlsEl = container.querySelector("#tl-page-controls");

  [inputStartDate, inputEndDate].forEach(inp => {
    inp.addEventListener("click", () => {
      try { inp.showPicker?.(); } catch (_) {}
    });
  });

  function saveState() {
    chrome.storage.local.set({
      [STATE_KEY]: {
        patients,
        excelRules,
        excelFileName,
        startDate: inputStartDate.value,
        endDate: inputEndDate.value,
        lastSavedDate: getLocalTodayIso(),
        delay: inputDelay.value,
        limit: inputLimit.value,
        concurrent: inputConcurrent.value,
        dryRun: chkDryRun.checked,
        isSetupCollapsed
      }
    }).catch(() => {});
  }

  let saveTimer = null;
  function debouncedSaveState(ms = 1200) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveState();
    }, ms);
  }

  function updateExcelInfoUI() {
    if (excelRules.length > 0) {
      excelInfo.textContent = `Excel aktif: ${excelFileName || "Aturan"} (${excelRules.length} baris aturan)`;
      excelInfo.style.color = "#38bdf8";
      btnClearExcel.hidden = false;
    } else {
      excelInfo.textContent = "Mode jawaban: Default (otomatis sudah ditatalaksana)";
      excelInfo.style.color = "#94a3b8";
      btnClearExcel.hidden = true;
    }
  }

  function applySetupVisibility() {
    setupSection.style.display = isSetupCollapsed ? "none" : "flex";
    btnToggleSetup.textContent = isSetupCollapsed ? "▼ Tampilkan" : "▲ Sembunyikan";
    if (isSetupCollapsed) {
      const lim = parseInt(inputLimit.value || "0", 10);
      const limTxt = lim > 0 ? `Limit ${lim}` : "Semua";
      setupSummary.textContent = `${formatIsoToDmy(inputStartDate.value)} s/d ${formatIsoToDmy(inputEndDate.value)} · Jeda ${inputDelay.value}s · ${limTxt}`;
    } else {
      setupSummary.textContent = "Pengaturan Scan & Aturan Tatalaksana";
    }
  }

  btnToggleSetup.addEventListener("click", () => {
    isSetupCollapsed = !isSetupCollapsed;
    applySetupVisibility();
    saveState();
  });

  [inputStartDate, inputEndDate, inputDelay, inputLimit, inputConcurrent, chkDryRun].forEach(el => {
    el.addEventListener("change", saveState);
  });

  function getCategory(p) {
    if (p._status === "done") return "done";
    if (p._status === "already-done") return "already";
    if (p._status === "skipped") return "skipped";
    if (p._status === "error") return "error";
    if (p._status === "in-progress") return "in-progress";
    return "pending";
  }

  function updateStats() {
    if (!patients.length) {
      statsBar.hidden = true;
      filterBarEl.hidden = true;
      btnClear.hidden = true;
      btnStart.disabled = true;
      return { all: 0, pending: 0, done: 0, already: 0, skipped: 0, error: 0 };
    }
    statsBar.hidden = false;
    filterBarEl.hidden = false;
    btnClear.hidden = isRunning;

    const counts = { all: patients.length, pending: 0, done: 0, already: 0, skipped: 0, error: 0 };
    for (const p of patients) {
      const cat = getCategory(p);
      if (cat === "in-progress" || cat === "pending") counts.pending++;
      else if (counts[cat] !== undefined) counts[cat]++;
    }

    statTotal.textContent = counts.all;
    statDone.textContent = counts.done;
    statAlready.textContent = counts.already;
    statErr.textContent = counts.error;

    const tabs = [
      { key: "all", label: `Semua (${counts.all})` },
      { key: "pending", label: `Belum (${counts.pending})` },
      { key: "done", label: `Selesai (${counts.done})` },
      { key: "already", label: `Sudah (${counts.already})` },
      { key: "skipped", label: `Lewati (${counts.skipped})` },
      { key: "error", label: `Error (${counts.error})` }
    ];
    filterBarEl.innerHTML = tabs
      .map(
        t => `<button type="button" class="dl-filter-chip ${activeFilter === t.key ? "dl-filter-chip--active" : ""}" data-filter="${t.key}">${t.label}</button>`
      )
      .join("");
    filterBarEl.querySelectorAll(".dl-filter-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        activeFilter = btn.dataset.filter;
        currentPage = 1;
        renderList();
      });
    });

    const runnableCount = patients.filter(p => {
      const c = getCategory(p);
      if (activeFilter === "error") return c === "error";
      if (activeFilter === "pending" || activeFilter === "all") return c === "pending" || c === "error";
      return false;
    }).length;
    btnStart.disabled = isRunning || runnableCount === 0;
    return counts;
  }

  function renderList() {
    updateStats();
    if (!patients.length) {
      patientListUl.innerHTML = `<li class="dl-empty">Belum ada data hasil scan.</li>`;
      paginationEl.style.display = "none";
      return;
    }

    const indexed = patients
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => activeFilter === "all" || getCategory(p) === activeFilter || (activeFilter === "pending" && getCategory(p) === "in-progress"));

    if (!indexed.length) {
      patientListUl.innerHTML = `<li class="dl-empty">Tidak ada pasien pada filter ini.</li>`;
      paginationEl.style.display = "none";
      return;
    }

    const totalPages = Math.max(1, Math.ceil(indexed.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = indexed.slice(startIdx, startIdx + PAGE_SIZE);

    patientListUl.innerHTML = pageItems
      .map(({ p, idx }) => {
        const st = p._status || "idle";
        let badgeCls = "dl-badge--idle";
        let badgeTxt = "Menunggu";
        if (st === "in-progress") {
          badgeCls = "dl-badge--run";
          const pctVal = typeof p._progressPct === "number" ? p._progressPct : 0;
          badgeTxt = p._formStep ? `⏳ ${pctVal}% (${p._formStep})` : `⏳ ${pctVal}%`;
        }
        else if (st === "done") { badgeCls = "dl-badge--ok"; badgeTxt = "✓ 100%"; }
        else if (st === "already-done") { badgeCls = "dl-badge--warn"; badgeTxt = "Sudah"; }
        else if (st === "skipped") { badgeCls = "dl-badge--idle"; badgeTxt = "Lewati"; }
        else if (st === "error") { badgeCls = "dl-badge--err"; badgeTxt = "Error"; }

        const subMsg = p._errorMsg || p._progressMsg || `${formatIsoToDmy(p.attendDate) || "-"} · ${p.nomorTiket || "-"}`;
        const rowPct = st === "in-progress" ? Math.max(5, Math.min(100, Number(p._progressPct) || 5)) : 0;
        const rowBarHtml = st === "in-progress"
          ? `<div style="width: 100%; height: 4px; background: rgba(148, 163, 184, 0.22); border-radius: 999px; overflow: hidden; margin-top: 4px;"><div class="enco-progress-fill" style="width: ${rowPct}%;"></div></div>`
          : "";
        const rowStyle = st === "in-progress"
          ? 'style="border-color: rgba(56, 189, 248, 0.55); background: rgba(14, 165, 233, 0.12);"'
          : "";
      return `
          <li class="dl-patient-item" ${rowStyle}>
            <div class="dl-patient-main" style="flex: 1; min-width: 0;">
              <div class="dl-patient-name">${idx + 1}. ${String(p.nama || "-").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}</div>
              <div class="dl-patient-sub">${String(p.nik || "-").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")} · ${String(subMsg || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}</div>
              ${rowBarHtml}
            </div>
            <span class="dl-badge ${badgeCls}" style="flex-shrink: 0;">${String(badgeTxt || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}</span>
          </li>
        `;
      })
      .join("");

    if (totalPages <= 1) {
      paginationEl.style.display = "none";
    } else {
      paginationEl.style.display = "flex";
      pageInfoEl.textContent = `Hal ${currentPage}/${totalPages} (${indexed.length} data)`;
      pageControlsEl.innerHTML = `
        <button type="button" class="dl-page-btn" id="tl-prev-page" ${currentPage <= 1 ? "disabled" : ""}>‹</button>
        <button type="button" class="dl-page-btn" id="tl-next-page" ${currentPage >= totalPages ? "disabled" : ""}>›</button>
      `;
      pageControlsEl.querySelector("#tl-prev-page")?.addEventListener("click", () => {
        if (currentPage > 1) { currentPage--; renderList(); }
      });
      pageControlsEl.querySelector("#tl-next-page")?.addEventListener("click", () => {
        if (currentPage < totalPages) { currentPage++; renderList(); }
      });
    }
  }

  function setRunningUI(running) {
    isRunning = running;
    btnStart.hidden = running;
    btnStop.hidden = !running;
    btnScan.disabled = running;
    btnClear.hidden = running || !patients.length;
    updateStats();
    try {
      chrome.storage?.session?.set?.({ tatalaksanaRunning: !!running }).catch(() => {});
    } catch (_) {}
  }

  // Download Template Excel Tatalaksana
  btnDownloadTemplate.addEventListener("click", () => {
    if (typeof XLSX === "undefined") {
      alert("Library XLSX belum siap.");
      return;
    }
    const rows = [
      {
        Pemeriksaan: "*",
        Hasil: "*",
        Pertanyaan: "Tanggal pelaksanaan",
        Jawaban: todayStr
      },
      {
        Pemeriksaan: "*",
        Hasil: "*",
        Pertanyaan: "Apakah pasien sudah diberikan edukasi",
        Jawaban: "Ya"
      },
      {
        Pemeriksaan: "*",
        Hasil: "*",
        Pertanyaan: "Apakah pasien diberikan konseling",
        Jawaban: "Ya"
      },
      {
        Pemeriksaan: "*",
        Hasil: "*",
        Pertanyaan: "Apakah pasien perlu kontrol rutin atau rujuk FKTL",
        Jawaban: "Tidak"
      },
      {
        Pemeriksaan: "POCT Lipid Panel",
        Hasil: "Dislipidemia",
        Pertanyaan: "Apakah pasien perlu kontrol rutin atau rujuk FKTL",
        Jawaban: "Ya"
      },
      {
        Pemeriksaan: "Tingkat Aktivitas Fisik",
        Hasil: "Kurang",
        Pertanyaan: "Apakah pasien sudah diberikan edukasi",
        Jawaban: "Ya"
      }
    ];
    const guideRows = [
      { Kolom: "Pemeriksaan", Keterangan: "Nama/kode pemeriksaan (misal: POCT Lipid Panel, Tingkat Aktivitas Fisik, FRM000169). Isi * untuk berlaku ke semua pemeriksaan." },
      { Kolom: "Hasil", Keterangan: "Opsional. Klasifikasi hasil (misal: Dislipidemia, Kurang, Prediabetes). Isi * atau kosong untuk semua hasil." },
      { Kolom: "Pertanyaan", Keterangan: "Kata kunci pertanyaan pada form Tatalaksana (misal: edukasi, konseling, kontrol rutin, tanggal pelaksanaan)." },
      { Kolom: "Jawaban", Keterangan: "Jawaban yang ingin diisi bot (misal: Ya, Tidak, atau tanggal YYYY-MM-DD)." }
    ];
    const wb = XLSX.utils.book_new();
    const wsRules = XLSX.utils.json_to_sheet(rows);
    wsRules["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 48 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wsRules, "Aturan Tatalaksana");

    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide["!cols"] = [{ wch: 16 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Panduan");

    XLSX.writeFile(wb, "TEMPLATE_TATALAKSANA_LANJUTAN.xlsx");
  });

  // Upload Excel Aturan
  btnUploadExcel.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async ev => {
    const file = ev.target.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (typeof XLSX === "undefined") {
      alert("Library XLSX belum siap.");
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName = wb.SheetNames.find(n => n.toLowerCase().includes("aturan")) || wb.SheetNames[0];
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

      const parsed = [];
      for (const r of rawRows) {
        const normRow = {};
        for (const [k, v] of Object.entries(r)) {
          normRow[String(k).toLowerCase().trim()] = v;
        }
        const pertanyaan = String(normRow.pertanyaan || normRow.keyword || "").trim();
        let jawaban = normRow.jawaban ?? normRow.answer ?? "";
        if (jawaban instanceof Date) {
          jawaban = jawaban.toISOString().slice(0, 10);
        } else {
          jawaban = String(jawaban).trim();
        }
        if (!pertanyaan || !jawaban) continue;

        parsed.push({
          pemeriksaan: String(normRow.pemeriksaan || normRow.layanan || "*").trim(),
          hasil: String(normRow.hasil || normRow.klasifikasi || "*").trim(),
          pertanyaan,
          jawaban
        });
      }

      if (!parsed.length) {
        alert("File Excel tidak berisi baris aturan yang valid (butuh kolom Pertanyaan dan Jawaban).");
        return;
      }

      excelRules = parsed;
      excelFileName = file.name;
      updateExcelInfoUI();
      saveState();
      statusMsg.textContent = `Berhasil memuat ${parsed.length} aturan jawaban dari ${file.name}.`;
    } catch (err) {
      alert("Gagal membaca file Excel: " + err.message);
    }
  });

  btnClearExcel.addEventListener("click", () => {
    excelRules = [];
    excelFileName = "";
    updateExcelInfoUI();
    saveState();
    statusMsg.textContent = "Aturan Excel dihapus. Bot akan memakai jawaban default (sudah ditatalaksana).";
  });

  // Scan Pasien Selesai Pemeriksaan (100% API)
  btnScan.addEventListener("click", async () => {
    if (isRunning) return;
    const startDate = inputStartDate.value;
    const endDate = inputEndDate.value;
    if (!startDate || !endDate) {
      alert("Dari Tanggal dan Sampai Tanggal wajib diisi.");
      return;
    }
    if (startDate > endDate) {
      alert("Dari Tanggal tidak boleh lebih besar dari Sampai Tanggal.");
      return;
    }

    isScanning = true;
    btnScan.disabled = true;
    btnScan.textContent = "⏳ Sedang Memindai...";
    const rangeLabel = `${formatIsoToDmy(startDate)} s/d ${formatIsoToDmy(endDate)}`;
    setProgressBar(true, 5, `Memindai Selesai Pemeriksaan (${rangeLabel})...`);
    statusMsg.textContent = `Memindai pasien Selesai Pemeriksaan (${rangeLabel}) via API...`;

    try {
      const res = await chrome.runtime.sendMessage({
        type: "SCAN_ASIK_LIVE_API",
        includeBelum: false,
        includeSedang: false,
        includeSelesai: true,
        screeningStartDate: startDate,
        screeningEndDate: endDate
      });

      if (!res?.ok) {
        setProgressBar(false);
        statusMsg.textContent = "Gagal scan: " + (res?.error || "Unknown error");
        return;
      }

      patients = (res.patients || []).map(p => ({
        ...p,
        _status: "idle",
        _progressMsg: "",
        _errorMsg: ""
      }));
      currentPage = 1;
      activeFilter = "all";
      renderList();
      saveState();

      setProgressBar(true, 100, `Scan selesai (${patients.length} pasien)`);
      setTimeout(() => { if (!isRunning && !isScanning) setProgressBar(false); }, 1800);
      statusMsg.textContent = patients.length
        ? `Scan selesai: ditemukan ${patients.length} pasien Selesai Pemeriksaan.`
        : `Tidak ada pasien Selesai Pemeriksaan pada rentang ${rangeLabel}.`;
    } catch (err) {
      setProgressBar(false);
      statusMsg.textContent = "Error scan: " + err.message;
    } finally {
      isScanning = false;
      btnScan.disabled = false;
      btnScan.textContent = "🔍 Scan Pasien Selesai Pemeriksaan (API)";
    }
  });

  btnClear.addEventListener("click", () => {
    if (isRunning) return;
    patients = [];
    currentPage = 1;
    renderList();
    saveState();
    statusMsg.textContent = "Daftar pasien dibersihkan.";
  });

  // Start Batch
  btnStart.addEventListener("click", async () => {
    if (isRunning || !patients.length) return;

    const delayMs = Math.max(500, Math.round(1000 * parseFloat(inputDelay.value || "1.0")));
    const rawLimit = parseInt(inputLimit.value || "0", 10);
    const limitCount = isNaN(rawLimit) || rawLimit < 0 ? 0 : rawLimit;
    const rawConc = parseInt(inputConcurrent.value || "1", 10);
    const concurrentLimit = isNaN(rawConc) || rawConc < 1 ? 1 : rawConc > 5 ? 5 : rawConc;
    inputConcurrent.value = String(concurrentLimit);

    let jobs = patients
      .map((p, index) => ({ index, ...p }))
      .filter(j => {
        const c = getCategory(j);
        if (activeFilter === "error") return c === "error";
        return c === "pending" || c === "error";
      });

    if (limitCount > 0) {
      jobs = jobs.slice(0, limitCount);
    }

    if (!jobs.length) {
      statusMsg.textContent = "Tidak ada pasien yang perlu diproses pada filter aktif.";
      return;
    }

    const dryRun = chkDryRun.checked;
    const modeLabel = excelRules.length > 0 ? `Excel (${excelFileName})` : "Default (Sudah Ditatalaksana)";
    if (!dryRun) {
      const ok = await window.encoConfirm(
        `Jalankan Tatalaksana Lanjutan (100% API) untuk ${jobs.length} pasien?\n\n` +
        `Mode Jawaban: ${modeLabel}\n` +
        `Jeda: ${(delayMs / 1000).toFixed(1)} dtk · Paralel: ${concurrentLimit}`,
        { title: "Konfirmasi Tatalaksana Lanjutan", confirmText: "Ya, Jalankan" }
      );
      if (!ok) return;
    }

    setRunningUI(true);
    setProgressBar(true, 0, `Memulai 0/${jobs.length} pasien...`);
    statusMsg.textContent = `Memproses ${jobs.length} pasien Tatalaksana Lanjutan (${modeLabel})...`;

    try {
      const res = await chrome.runtime.sendMessage({
        type: "RUN_TATALAKSANA_BATCH",
        rows: jobs,
        delayMs,
        concurrentLimit,
        dryRun,
        excelRules
      });
      if (!res?.ok) {
        statusMsg.textContent = "Gagal memulai: " + (res?.error || "Unknown error");
        setRunningUI(false);
      }
    } catch (err) {
      statusMsg.textContent = "Error: " + err.message;
      setRunningUI(false);
    }
  });

  btnStop.addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "TATALAKSANA_STOP" }).catch(() => {});
    statusMsg.textContent = "Menghentikan proses...";
  });

  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.type === "SCAN_ASIK_PROGRESS" && isScanning) {
      const { page = 1, totalPage = 1, fetchedCount = 0, pct = 0 } = msg;
      setProgressBar(true, pct, `Scan hal ${page}/${totalPage} (${fetchedCount} pasien)...`);
      return;
    }

    if (msg?.type !== "TATALAKSANA_PROGRESS") return;
    const { index, status, message, processedCount, totalJobs, pct, itemPct, itemStep, isFinished, wasStopped, error } = msg;

    if (typeof index === "number" && patients[index]) {
      patients[index]._status = status;
      if (typeof itemPct === "number") patients[index]._progressPct = itemPct;
      else if (status === "done") patients[index]._progressPct = 100;
      if (itemStep !== undefined) patients[index]._formStep = itemStep;
      if (status === "error") {
        patients[index]._errorMsg = message || "Gagal";
      } else {
        patients[index]._progressMsg = message || "";
        patients[index]._errorMsg = "";
      }
      renderList();
    }

    if (isFinished) {
      setRunningUI(false);
      if (error) {
        setProgressBar(false);
        statusMsg.textContent = `Berhenti: ${error}`;
      } else if (wasStopped) {
        setProgressBar(false);
        statusMsg.textContent = "Proses Tatalaksana Lanjutan dihentikan.";
      } else {
        setProgressBar(true, 100, "Selesai 100%");
        setTimeout(() => { if (!isRunning && !isScanning) setProgressBar(false); }, 2500);
        statusMsg.textContent = "Semua proses Tatalaksana Lanjutan selesai!";
        if (patients.length > 0) {
          const b = patients.filter(p => p._status === "done").length;
          const g = patients.filter(p => p._status === "error").length;
          window.encoAlert?.(
            `Proses Tatalaksana Lanjutan telah selesai.\n\nSelesai: ${b} · Gagal: ${g}`,
            { title: "Proses Selesai" }
          );
        }
      }
      saveState();
    } else if (typeof index === "number") {
      const pName = patients[index]?.nama || `Pasien ${index + 1}`;
      const countTxt = typeof processedCount === "number" && typeof totalJobs === "number"
        ? `(${processedCount}/${totalJobs}) `
        : "";
      setProgressBar(true, pct ?? 0, `${countTxt}${pName}: ${message || status}`);
      if (status !== "in-progress") {
        statusMsg.textContent = `Pasien ${index + 1}/${patients.length}: ${pName} (${message || status})`;
        debouncedSaveState(1500);
      }
    }
  });

  // Restore saved state
  chrome.storage.local.get(STATE_KEY).then(res => {
    const data = res?.[STATE_KEY];
    if (!data) return;
    if (Array.isArray(data.patients)) {
      patients = data.patients.map(p => ({
        ...p,
        _status: p._status === "in-progress" ? "idle" : (p._status || "idle")
      }));
    }
    if (Array.isArray(data.excelRules)) excelRules = data.excelRules;
    if (data.excelFileName) excelFileName = data.excelFileName;
    const todayNow = getLocalTodayIso();
    if (data.startDate) {
      inputStartDate.value = (data.lastSavedDate && data.startDate === data.lastSavedDate) ? todayNow : data.startDate;
    }
    if (data.endDate) {
      inputEndDate.value = (data.lastSavedDate && data.endDate === data.lastSavedDate) ? todayNow : data.endDate;
    }
    if (data.delay != null) {
      const d = parseFloat(data.delay);
      inputDelay.value = !Number.isFinite(d) || d <= 0 ? "1" : d <= 0.75 ? "0.5" : d <= 1.25 ? "1" : "1.5";
    }
    if (data.limit !== undefined) inputLimit.value = data.limit;
    if (data.concurrent != null) {
      const c = parseInt(data.concurrent, 10);
      inputConcurrent.value = String(isNaN(c) || c < 1 ? 1 : c > 5 ? 5 : c);
    }
    if (typeof data.dryRun === "boolean") chkDryRun.checked = data.dryRun;
    if (typeof data.isSetupCollapsed === "boolean") isSetupCollapsed = data.isSetupCollapsed;

    updateExcelInfoUI();
    applySetupVisibility();
    renderList();
    if (patients.length) {
      statusMsg.textContent = `Data tersimpan dimuat: ${patients.length} pasien.`;
    }
  }).catch(() => {});
}
