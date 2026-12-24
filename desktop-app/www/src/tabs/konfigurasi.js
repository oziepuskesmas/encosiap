import { invalidateRemoteConfigCache, warmRemoteConfigCache } from "../remoteConfig.js";
import { getAiConfig, saveAiConfig, testAiConnection } from "../services/aiService.js";
import { AGE_CATEGORIES, QUESTION_TOGGLES_KEY, getDefaultQuestionEnabled, isQuestionEnabled } from "../questionCatalog.js";

export async function init() {
  const panel = document.getElementById("settings-panel");
  if (!panel) return { getDelay: () => 1200, getPendaftaranDelay: () => 1, testMode: false, fillNakesSkrining: false, getRangeData: () => ({}) };

  panel.innerHTML = "";

  // ── Refresh Config Button ─────────────────────────────────
  const fieldBtn = document.createElement("div");
  fieldBtn.className = "field field--button";

  const hintBtn = document.createElement("p");
  hintBtn.className = "field__hint";
  hintBtn.textContent = "Muat ulang konfigurasi field dan uncheck dari server.";
  fieldBtn.appendChild(hintBtn);

  const btnRefresh = document.createElement("button");
  btnRefresh.type = "button";
  btnRefresh.className = "btn btn--secondary";
  btnRefresh.textContent = "Refresh Config";
  fieldBtn.appendChild(btnRefresh);

  const hintStatus = document.createElement("p");
  hintStatus.className = "field__hint";
  hintStatus.hidden = true;
  fieldBtn.appendChild(hintStatus);

  panel.appendChild(fieldBtn);

  const div1 = document.createElement("hr");
  div1.className = "form__divider";
  panel.appendChild(div1);

  btnRefresh.addEventListener("click", async () => {
    btnRefresh.disabled = true;
    btnRefresh.textContent = "Memuat…";
    hintStatus.hidden = true;
    try {
      await invalidateRemoteConfigCache();
      await warmRemoteConfigCache();
      hintStatus.textContent = "Config berhasil diperbarui.";
    } catch (err) {
      hintStatus.textContent = `Gagal memperbarui config: ${err.message}`;
    } finally {
      btnRefresh.disabled = false;
      btnRefresh.textContent = "Refresh Config";
      hintStatus.hidden = false;
    }
  });

  const DELAY_OPTIONS = [
    { value: "0.5", label: "0.5 detik" },
    { value: "1", label: "1 detik" },
    { value: "1.5", label: "1.5 detik" }
  ];

  function normalizeDelayChoice(raw, fallback = "1") {
    const n = parseFloat(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    if (n <= 0.75) return "0.5";
    if (n <= 1.25) return "1";
    return "1.5";
  }

  function createDelaySelectField({ id, labelText, hintText, initialValue }) {
    const field = document.createElement("div");
    field.className = "field";

    const lbl = document.createElement("label");
    lbl.className = "field__label";
    lbl.setAttribute("for", id);
    lbl.textContent = labelText;
    field.appendChild(lbl);

    if (hintText) {
      const hint = document.createElement("p");
      hint.className = "field__hint";
      hint.textContent = hintText;
      field.appendChild(hint);
    }

    const wrap = document.createElement("div");
    wrap.className = "select__wrapper";

    const select = document.createElement("select");
    select.id = id;
    select.className = "field__select";
    for (const optData of DELAY_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = optData.value;
      opt.textContent = optData.label;
      if (optData.value === initialValue) opt.selected = true;
      select.appendChild(opt);
    }
    select.value = initialValue;

    const arrow = document.createElement("span");
    arrow.className = "select__arrow";
    arrow.textContent = "▾";

    wrap.appendChild(select);
    wrap.appendChild(arrow);
    field.appendChild(wrap);
    panel.appendChild(field);
    return select;
  }

  const { ckg_config: savedConfig, ckg_ranges: savedRanges } = await chrome.storage.local.get([
    "ckg_config",
    "ckg_ranges"
  ]);

  // ── Delay per form ────────────────────────────────────────
  const inputDelay = createDelaySelectField({
    id: "delay-per-form",
    labelText: "Delay per form (detik)",
    initialValue: normalizeDelayChoice(savedConfig?.delay, "1")
  });

  // ── Testing mode toggle ───────────────────────────────────
  const fieldTest = document.createElement("div");
  fieldTest.className = "field field--toggle";

  const inputTest = document.createElement("input");
  inputTest.type = "checkbox";
  inputTest.id = "test-mode";
  inputTest.className = "field__toggle";

  const lblTest = document.createElement("label");
  lblTest.className = "field__toggle-label";
  lblTest.setAttribute("for", "test-mode");
  lblTest.textContent = "Testing mode";

  fieldTest.appendChild(inputTest);
  fieldTest.appendChild(lblTest);
  panel.appendChild(fieldTest);

  const hintTest = document.createElement("p");
  hintTest.className = "field__hint";
  hintTest.textContent = "Jalankan otomasi meskipun item sudah selesai.";
  panel.appendChild(hintTest);

  if (savedConfig?.testMode != null) {
    inputTest.checked = savedConfig.testMode;
  }

  // ── Isi Pertanyaan Skrining (Pelayanan oleh Nakes) toggle ─
  const fieldFillNakesSkrining = document.createElement("div");
  fieldFillNakesSkrining.className = "field field--toggle";

  const inputFillNakesSkrining = document.createElement("input");
  inputFillNakesSkrining.type = "checkbox";
  inputFillNakesSkrining.id = "fill-nakes-skrining";
  inputFillNakesSkrining.className = "field__toggle";

  const lblFillNakesSkrining = document.createElement("label");
  lblFillNakesSkrining.className = "field__toggle-label";
  lblFillNakesSkrining.setAttribute("for", "fill-nakes-skrining");
  lblFillNakesSkrining.textContent = "Isi pertanyaan skrining (Pelayanan Nakes)";

  fieldFillNakesSkrining.appendChild(inputFillNakesSkrining);
  fieldFillNakesSkrining.appendChild(lblFillNakesSkrining);
  panel.appendChild(fieldFillNakesSkrining);

  const hintFillNakesSkrining = document.createElement("p");
  hintFillNakesSkrining.className = "field__hint";
  hintFillNakesSkrining.textContent =
    "ON: semua layanan/pertanyaan bertuliskan 'skrining' pada Pelayanan oleh Nakes diisi. OFF (default): semua pertanyaan skrining di Pelayanan Nakes dilewati.";
  panel.appendChild(hintFillNakesSkrining);

  inputFillNakesSkrining.checked = savedConfig?.fillNakesSkrining === true;

  // ── Sub-Menu: Kelola Pertanyaan CKG (ON/OFF per kode PPM) ─
  function ensureQuestionCatalogStyles() {
    if (document.getElementById("enco-qcatalog-styles")) return;
    const style = document.createElement("style");
    style.id = "enco-qcatalog-styles";
    style.textContent = `
      .qc-entry-card {
        margin: 8px 0 12px;
        padding: 12px;
        border-radius: 12px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(15, 23, 42, 0.5);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        box-sizing: border-box;
      }
      .qc-entry-info {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        flex: 1;
      }
      .qc-entry-title {
        font-size: 12.5px;
        font-weight: 700;
        color: var(--text-primary, #f8fafc);
        line-height: 1.3;
      }
      .qc-entry-sub {
        font-size: 11px;
        color: #94a3b8;
        line-height: 1.3;
      }
      #enco-qcatalog-overlay,
      #enco-qcatalog-overlay * {
        box-sizing: border-box;
      }
      #enco-qcatalog-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(2, 6, 23, 0.8);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
      }
      .qc-modal {
        width: 100%;
        max-width: 520px;
        max-height: 88vh;
        display: flex;
        flex-direction: column;
        background: #0f172a;
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.26);
        border-radius: 16px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
        overflow: hidden;
      }
      .qc-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        background: #111c33;
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
        flex-shrink: 0;
      }
      .qc-title {
        font-size: 14.5px;
        font-weight: 700;
        color: #f8fafc;
        line-height: 1.25;
      }
      .qc-counter {
        font-size: 11px;
        color: #94a3b8;
        margin-top: 2px;
      }
      .qc-close-btn {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.24);
        background: rgba(30, 41, 59, 0.85);
        color: #cbd5e1;
        font-size: 18px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        padding: 0;
      }
      .qc-toolbar {
        padding: 12px 14px;
        background: #0b1324;
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        display: flex;
        flex-direction: column;
        gap: 9px;
        flex-shrink: 0;
      }
      .qc-note {
        font-size: 11px;
        color: #7dd3fc;
        background: rgba(14, 165, 233, 0.1);
        border: 1px solid rgba(56, 189, 248, 0.22);
        border-radius: 9px;
        padding: 7px 10px;
        line-height: 1.4;
      }
      .qc-select,
      .qc-search {
        width: 100%;
        height: 36px;
        border-radius: 9px;
        border: 1px solid #334155;
        background: #0f172a;
        color: #f8fafc;
        padding: 0 11px;
        font-size: 12px;
        font-family: inherit;
        outline: none;
        margin: 0;
      }
      .qc-select:focus,
      .qc-search:focus {
        border-color: #38bdf8;
      }
      .qc-seg-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
      }
      .qc-src-btn {
        height: 31px;
        border-radius: 8px;
        border: 1px solid #334155;
        background: #162238;
        color: #cbd5e1;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.16s ease;
        padding: 0;
      }
      .qc-src-btn.is-active {
        border-color: #38bdf8;
        background: rgba(56, 189, 248, 0.2);
        color: #e0f2fe;
      }
      .qc-bulk-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .qc-bulk-btn {
        height: 31px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        padding: 0 8px;
      }
      .qc-bulk-btn--on {
        border: 1px solid rgba(16, 185, 129, 0.42);
        background: rgba(16, 185, 129, 0.14);
        color: #6ee7b7;
      }
      .qc-bulk-btn--off {
        border: 1px solid rgba(248, 113, 113, 0.4);
        background: rgba(248, 113, 113, 0.12);
        color: #fca5a5;
      }
      .qc-list {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 12px 14px 18px;
        display: block;
      }
      .qc-card {
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 12px;
        background: #111c33;
        overflow: hidden;
        margin-bottom: 12px;
        flex-shrink: 0;
      }
      .qc-card:last-child {
        margin-bottom: 0;
      }
      .qc-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        background: rgba(30, 41, 59, 0.72);
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      }
      .qc-card-meta {
        min-width: 0;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .qc-card-tags {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .qc-cat-tag {
        font-size: 9.5px;
        color: #94a3b8;
        font-weight: 500;
      }
      .qc-src-tag {
        font-size: 9.5px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 999px;
      }
      .qc-src-tag--mandiri {
        background: rgba(56, 189, 248, 0.16);
        color: #7dd3fc;
      }
      .qc-src-tag--nakes {
        background: rgba(167, 139, 250, 0.18);
        color: #c4b5fd;
      }
      .qc-form-name {
        font-size: 12px;
        font-weight: 700;
        color: #f8fafc;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }
      .qc-card-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .qc-mini-btn {
        height: 24px;
        min-width: 34px;
        padding: 0 7px;
        border-radius: 6px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }
      .qc-mini-btn--on {
        border: 1px solid rgba(16, 185, 129, 0.42);
        background: rgba(16, 185, 129, 0.14);
        color: #6ee7b7;
      }
      .qc-mini-btn--off {
        border: 1px solid rgba(248, 113, 113, 0.4);
        background: rgba(248, 113, 113, 0.12);
        color: #fca5a5;
      }
      .qc-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        margin: 0;
        width: 100%;
        cursor: pointer;
        border-top: 1px solid rgba(148, 163, 184, 0.1);
        transition: background 0.14s ease;
      }
      .qc-row:first-child {
        border-top: 0;
      }
      .qc-row:hover {
        background: rgba(30, 41, 59, 0.38);
      }
      .qc-row-left {
        min-width: 0;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .qc-badges {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .qc-code-badge {
        font-size: 10px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        padding: 1px 6px;
        border-radius: 5px;
        background: rgba(56, 189, 248, 0.14);
        color: #7dd3fc;
      }
      .qc-req-badge {
        font-size: 9.5px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 5px;
      }
      .qc-req-badge--req {
        background: rgba(245, 158, 11, 0.16);
        color: #fcd34d;
      }
      .qc-req-badge--opt {
        background: rgba(148, 163, 184, 0.14);
        color: #94a3b8;
      }
      .qc-qtext {
        font-size: 11.5px;
        line-height: 1.4;
        color: #e2e8f0;
        overflow-wrap: anywhere;
      }
      .qc-qtext.is-off {
        color: #64748b;
      }
      .qc-switch {
        position: relative;
        width: 64px;
        height: 28px;
        flex-shrink: 0;
        display: inline-block;
      }
      .qc-switch input {
        position: absolute;
        opacity: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        cursor: pointer;
        z-index: 3;
      }
      .qc-slider {
        position: absolute;
        inset: 0;
        border-radius: 999px;
        background: #dc2626;
        border: 2px solid rgba(255, 255, 255, 0.72);
        box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.28);
        transition: background 0.2s ease, border-color 0.2s ease;
        pointer-events: none;
        display: flex;
        align-items: center;
      }
      .qc-slider::after {
        content: "OFF";
        position: absolute;
        right: 9px;
        top: 50%;
        transform: translateY(-50%);
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.04em;
        line-height: 1;
      }
      .qc-slider::before {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 20px;
        height: 20px;
        border-radius: 999px;
        background: #ffffff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 2;
      }
      .qc-switch input:checked + .qc-slider {
        background: #16a34a;
        border-color: rgba(255, 255, 255, 0.8);
      }
      .qc-switch input:checked + .qc-slider::after {
        content: "ON";
        left: 11px;
        right: auto;
      }
      .qc-switch input:checked + .qc-slider::before {
        transform: translateX(36px);
      }
      .qc-empty {
        text-align: center;
        color: #94a3b8;
        font-size: 12px;
        padding: 28px 12px;
      }
    `;
    document.head.appendChild(style);
  }
  ensureQuestionCatalogStyles();

  const qCatalogBox = document.createElement("div");
  qCatalogBox.className = "qc-entry-card";

  const qCatalogInfo = document.createElement("div");
  qCatalogInfo.className = "qc-entry-info";
  const qCatalogTitle = document.createElement("strong");
  qCatalogTitle.className = "qc-entry-title";
  qCatalogTitle.textContent = "Kelola Pertanyaan CKG";
  const qCatalogSub = document.createElement("span");
  qCatalogSub.className = "qc-entry-sub";
  qCatalogInfo.appendChild(qCatalogTitle);
  qCatalogInfo.appendChild(qCatalogSub);

  const btnOpenQCatalog = document.createElement("button");
  btnOpenQCatalog.type = "button";
  btnOpenQCatalog.id = "btn-open-question-catalog";
  btnOpenQCatalog.className = "btn btn--secondary";
  btnOpenQCatalog.style.cssText = "height: 32px; padding: 0 12px; font-size: 11.5px; flex-shrink: 0; white-space: nowrap;";
  btnOpenQCatalog.textContent = "Atur Pertanyaan";

  qCatalogBox.appendChild(qCatalogInfo);
  qCatalogBox.appendChild(btnOpenQCatalog);
  panel.appendChild(qCatalogBox);

  let questionToggles = {};
  try {
    const tRes = await chrome.storage.local.get(QUESTION_TOGGLES_KEY);
    if (tRes && typeof tRes[QUESTION_TOGGLES_KEY] === "object" && tRes[QUESTION_TOGGLES_KEY]) {
      questionToggles = { ...tRes[QUESTION_TOGGLES_KEY] };
    }
  } catch (_) {}

  function countActiveQuestions() {
    const codeSourceMap = new Map();
    for (const cat of AGE_CATEGORIES) {
      for (const form of cat.forms) {
        for (const item of form.questions) {
          const prev = codeSourceMap.get(item.code);
          if (!prev || form.source === "Mandiri") {
            codeSourceMap.set(item.code, form.source);
          }
        }
      }
    }
    let onCount = 0;
    for (const [code, src] of codeSourceMap.entries()) {
      if (isQuestionEnabled(code, questionToggles, src)) onCount++;
    }
    return { onCount, total: codeSourceMap.size };
  }

  function updateQCatalogSummary() {
    const { onCount, total } = countActiveQuestions();
    qCatalogSub.textContent = `${onCount}/${total} ON · Mandiri ON, Nakes OFF (kecuali Gizi/Antro)`;
  }
  updateQCatalogSummary();

  async function saveQuestionToggles() {
    await chrome.storage.local.set({ [QUESTION_TOGGLES_KEY]: questionToggles }).catch(() => {});
    updateQCatalogSummary();
  }

  function openQuestionCatalogModal() {
    ensureQuestionCatalogStyles();
    const existing = document.getElementById("enco-qcatalog-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "enco-qcatalog-overlay";

    const modal = document.createElement("div");
    modal.className = "qc-modal";

    modal.innerHTML = `
      <div class="qc-header">
        <div>
          <div class="qc-title">Kelola Pertanyaan CKG</div>
          <div id="qc-counter" class="qc-counter"></div>
        </div>
        <button type="button" id="qc-close" class="qc-close-btn" aria-label="Tutup">×</button>
      </div>
      <div class="qc-toolbar">
        <div class="qc-note">
          <strong>OFF</strong> = pertanyaan dilewati otomatis. Jika data pertanyaan ada di <strong>Excel</strong>, bot tetap wajib mengisi sesuai Excel.
        </div>
        <select id="qc-age-select" class="qc-select">
          <option value="ALL">Semua Kategori Usia</option>
          ${AGE_CATEGORIES.map(c => `<option value="${c.id}">${c.label}</option>`).join("")}
        </select>
        <input id="qc-search" type="search" class="qc-search" placeholder="Cari nama form / pertanyaan..." />
        <div class="qc-seg-row">
          <button type="button" class="qc-src-btn is-active" data-src="ALL">Semua</button>
          <button type="button" class="qc-src-btn" data-src="Mandiri">Mandiri</button>
          <button type="button" class="qc-src-btn" data-src="Nakes">Nakes</button>
        </div>
      </div>
      <div id="qc-list" class="qc-list"></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const ageSelect = modal.querySelector("#qc-age-select");
    const searchInput = modal.querySelector("#qc-search");
    const listEl = modal.querySelector("#qc-list");
    const counterEl = modal.querySelector("#qc-counter");
    const srcBtns = Array.from(modal.querySelectorAll(".qc-src-btn"));
    let activeSrc = "ALL";

    const close = () => overlay.remove();
    modal.querySelector("#qc-close").addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });

    function getFilteredForms() {
      const catId = ageSelect.value;
      const q = searchInput.value.trim().toLowerCase();
      const cats = catId === "ALL" ? AGE_CATEGORIES : AGE_CATEGORIES.filter(c => c.id === catId);
      const groups = [];
      for (const cat of cats) {
        for (const form of cat.forms) {
          if (activeSrc !== "ALL" && form.source !== activeSrc) continue;
          const formMatches = q && form.name.toLowerCase().includes(q);
          const matchedQs = form.questions.filter(item => {
            if (!q || formMatches) return true;
            return item.code.toLowerCase().includes(q) || item.text.toLowerCase().includes(q);
          });
          if (matchedQs.length > 0) {
            groups.push({ catLabel: cat.label, form, questions: matchedQs });
          }
        }
      }
      return groups;
    }

    function updateCounter() {
      const { onCount, total } = countActiveQuestions();
      counterEl.textContent = `${onCount}/${total} ON · Mandiri ON, Nakes OFF (kecuali Gizi/Antro)`;
    }

    function renderCatalog() {
      updateCounter();
      const groups = getFilteredForms();
      if (!groups.length) {
        listEl.innerHTML = `<div class="qc-empty">Tidak ada pertanyaan yang cocok dengan filter.</div>`;
        return;
      }

      listEl.innerHTML = "";
      for (const g of groups) {
        const card = document.createElement("div");
        card.className = "qc-card";

        const head = document.createElement("div");
        head.className = "qc-card-head";

        const headLeft = document.createElement("div");
        headLeft.className = "qc-card-meta";

        const tagsRow = document.createElement("div");
        tagsRow.className = "qc-card-tags";
        const catSpan = document.createElement("span");
        catSpan.className = "qc-cat-tag";
        catSpan.textContent = g.catLabel;
        const srcTag = document.createElement("span");
        srcTag.className = `qc-src-tag ${g.form.source === "Mandiri" ? "qc-src-tag--mandiri" : "qc-src-tag--nakes"}`;
        srcTag.textContent = g.form.source;
        tagsRow.appendChild(catSpan);
        tagsRow.appendChild(srcTag);

        const formSpan = document.createElement("strong");
        formSpan.className = "qc-form-name";
        formSpan.textContent = g.form.name;
        headLeft.appendChild(tagsRow);
        headLeft.appendChild(formSpan);

        head.appendChild(headLeft);
        card.appendChild(head);

        const rowsWrap = document.createElement("div");
        g.questions.forEach((item) => {
          const isOn = isQuestionEnabled(item.code, questionToggles, g.form.source);
          const row = document.createElement("label");
          row.className = "qc-row";

          const left = document.createElement("div");
          left.className = "qc-row-left";

          const txt = document.createElement("span");
          txt.className = `qc-qtext${isOn ? "" : " is-off"}`;
          txt.textContent = item.text;
          left.appendChild(txt);

          const switchWrap = document.createElement("span");
          switchWrap.className = "qc-switch";
          const chk = document.createElement("input");
          chk.type = "checkbox";
          chk.checked = isOn;
          chk.dataset.qcode = item.code;
          const slider = document.createElement("span");
          slider.className = "qc-slider";
          switchWrap.appendChild(chk);
          switchWrap.appendChild(slider);

          chk.addEventListener("change", async () => {
            const defaultOn = getDefaultQuestionEnabled(item.code, g.form.source);
            if (chk.checked === defaultOn) {
              delete questionToggles[item.code];
            } else {
              questionToggles[item.code] = chk.checked;
            }
            await saveQuestionToggles();
            updateCounter();
            listEl.querySelectorAll(`input[data-qcode="${item.code}"]`).forEach(el => {
              el.checked = chk.checked;
              const qText = el.closest(".qc-row")?.querySelector(".qc-qtext");
              if (qText) qText.classList.toggle("is-off", !chk.checked);
            });
          });

          row.appendChild(left);
          row.appendChild(switchWrap);
          rowsWrap.appendChild(row);
        });
        card.appendChild(rowsWrap);
        listEl.appendChild(card);
      }
    }

    ageSelect.addEventListener("change", renderCatalog);
    searchInput.addEventListener("input", renderCatalog);
    srcBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        activeSrc = btn.dataset.src;
        srcBtns.forEach(b => b.classList.toggle("is-active", b === btn));
        renderCatalog();
      });
    });

    renderCatalog();
  }

  btnOpenQCatalog.addEventListener("click", openQuestionCatalogModal);

  // ── Delay otomasi pendaftaran ─────────────────────────────
  const inputPendaftaran = createDelaySelectField({
    id: "pendaftaran-delay",
    labelText: "Delay otomasi pendaftaran (detik)",
    hintText: "Tambah jeda antar langkah jika koneksi lambat. Default: 1",
    initialValue: normalizeDelayChoice(savedConfig?.pendaftaranDelay, "1")
  });

  async function saveBaseConfig() {
    const { ckg_config: cur = {} } = await chrome.storage.local.get("ckg_config");
    await chrome.storage.local.set({
      ckg_config: {
        ...cur,
        delay: parseFloat(inputDelay.value) || 1,
        testMode: inputTest.checked,
        fillNakesSkrining: inputFillNakesSkrining.checked,
        pendaftaranDelay: parseFloat(inputPendaftaran.value) || 1
      }
    });
  }

  inputDelay.addEventListener("change", saveBaseConfig);
  inputTest.addEventListener("change", saveBaseConfig);
  inputFillNakesSkrining.addEventListener("change", saveBaseConfig);
  inputPendaftaran.addEventListener("change", saveBaseConfig);

  // ── Session Keep-Alive (Heartbeat Ping) Section ───────────
  const divHeartbeat = document.createElement("hr");
  divHeartbeat.className = "form__divider";
  panel.appendChild(divHeartbeat);

  const headingHeartbeat = document.createElement("p");
  headingHeartbeat.className = "range-section__heading";
  headingHeartbeat.textContent = "Session Keep-Alive (ASIK)";
  panel.appendChild(headingHeartbeat);

  const hintHeartbeat = document.createElement("p");
  hintHeartbeat.className = "field__hint";
  hintHeartbeat.style.marginTop = "0";
  hintHeartbeat.textContent = "Mencegah auto-logout saat entry lama dengan ping berkala ke sesi Sehat Indonesiaku di latar belakang.";
  panel.appendChild(hintHeartbeat);

  // Toggle Keep-Alive
  const fieldHeartbeatToggle = document.createElement("div");
  fieldHeartbeatToggle.className = "field field--toggle";

  const inputHeartbeat = document.createElement("input");
  inputHeartbeat.type = "checkbox";
  inputHeartbeat.id = "heartbeat-toggle";
  inputHeartbeat.className = "field__toggle";
  inputHeartbeat.checked = savedConfig?.heartbeatEnabled !== false; // Default: true

  const lblHeartbeat = document.createElement("label");
  lblHeartbeat.className = "field__toggle-label";
  lblHeartbeat.setAttribute("for", "heartbeat-toggle");
  lblHeartbeat.textContent = "Aktifkan Keep-Alive Sesi ASIK";

  fieldHeartbeatToggle.appendChild(inputHeartbeat);
  fieldHeartbeatToggle.appendChild(lblHeartbeat);
  panel.appendChild(fieldHeartbeatToggle);

  // Interval dropdown
  const fieldInterval = document.createElement("div");
  fieldInterval.className = "field";

  const lblInterval = document.createElement("label");
  lblInterval.className = "field__label";
  lblInterval.textContent = "Interval Ping Sesi";

  const wrapInterval = document.createElement("div");
  wrapInterval.className = "select__wrapper";

  const selectInterval = document.createElement("select");
  selectInterval.className = "field__select";
  const intervalOptions = [
    { value: "1", label: "1 Menit (Paling Agresif)" },
    { value: "2", label: "2 Menit (Direkomendasikan)" },
    { value: "3", label: "3 Menit" },
    { value: "5", label: "5 Menit" }
  ];
  const activeInterval = String(savedConfig?.heartbeatInterval || "2");
  for (const optData of intervalOptions) {
    const opt = document.createElement("option");
    opt.value = optData.value;
    opt.textContent = optData.label;
    if (optData.value === activeInterval) opt.selected = true;
    selectInterval.appendChild(opt);
  }

  const arrowInterval = document.createElement("span");
  arrowInterval.className = "select__arrow";
  arrowInterval.textContent = "▾";

  wrapInterval.appendChild(selectInterval);
  wrapInterval.appendChild(arrowInterval);
  fieldInterval.appendChild(lblInterval);
  fieldInterval.appendChild(wrapInterval);
  panel.appendChild(fieldInterval);

  // Live Test Button & Status Hint
  const fieldHeartbeatAction = document.createElement("div");
  fieldHeartbeatAction.className = "field field--button";
  fieldHeartbeatAction.style.marginTop = "6px";

  const btnHeartbeatTest = document.createElement("button");
  btnHeartbeatTest.type = "button";
  btnHeartbeatTest.className = "btn btn--secondary";
  btnHeartbeatTest.textContent = "Test Ping Sesi Sekarang";

  const hintHeartbeatFeedback = document.createElement("p");
  hintHeartbeatFeedback.className = "field__hint";
  hintHeartbeatFeedback.textContent = "Klik untuk memeriksa koneksi dan status sesi ASIK saat ini.";

  fieldHeartbeatAction.appendChild(btnHeartbeatTest);
  fieldHeartbeatAction.appendChild(hintHeartbeatFeedback);
  panel.appendChild(fieldHeartbeatAction);

  async function updateHeartbeatConfig() {
    const enabled = inputHeartbeat.checked;
    const interval = parseInt(selectInterval.value, 10) || 2;
    await chrome.runtime.sendMessage({
      type: "CKG_HEARTBEAT_CONFIG",
      enabled,
      interval
    }).catch(() => {});
  }

  inputHeartbeat.addEventListener("change", updateHeartbeatConfig);
  selectInterval.addEventListener("change", updateHeartbeatConfig);

  btnHeartbeatTest.addEventListener("click", async () => {
    btnHeartbeatTest.disabled = true;
    btnHeartbeatTest.textContent = "Memeriksa sesi...";
    try {
      const res = await chrome.runtime.sendMessage({ type: "CKG_HEARTBEAT_PING" });
      const st = res?.status;
      if (st?.ok) {
        hintHeartbeatFeedback.textContent = `✅ Sesi Aktif: ${st.user || "User"} (${st.faskes || ""})`;
        hintHeartbeatFeedback.style.color = "#34d399";
      } else if (st?.state === "expired") {
        hintHeartbeatFeedback.textContent = "❌ Sesi Kedaluwarsa (401)! Silakan login ulang di tab ASIK.";
        hintHeartbeatFeedback.style.color = "#f87171";
      } else if (st?.state === "no_tab") {
        hintHeartbeatFeedback.textContent = "⚠️ Tab Sehat Indonesiaku belum dibuka di browser.";
        hintHeartbeatFeedback.style.color = "#fbbf24";
      } else {
        hintHeartbeatFeedback.textContent = `Status: ${st?.message || "Tidak terhubung"}`;
        hintHeartbeatFeedback.style.color = "#cbd5e1";
      }
    } catch (err) {
      hintHeartbeatFeedback.textContent = `Error: ${err.message}`;
      hintHeartbeatFeedback.style.color = "#f87171";
    } finally {
      btnHeartbeatTest.disabled = false;
      btnHeartbeatTest.textContent = "Test Ping Sesi Sekarang";
    }
  });

  // ── AI Smart Assistant (Gemini) Section (Admin & Superadmin Only) ──
  const aiSectionWrap = document.createElement("div");
  aiSectionWrap.className = "ai-admin-only-feature";

  const divAi = document.createElement("hr");
  divAi.className = "form__divider";
  aiSectionWrap.appendChild(divAi);

  const headingAi = document.createElement("p");
  headingAi.className = "range-section__heading";
  headingAi.textContent = "🤖 AI Smart Assistant (Gemini)";
  aiSectionWrap.appendChild(headingAi);

  const hintAi = document.createElement("p");
  hintAi.className = "field__hint";
  hintAi.style.marginTop = "0";
  hintAi.textContent = "Membaca & memetakan file Excel secara cerdas tanpa harus mengikuti template baku (Zero-Template Ingestion).";
  aiSectionWrap.appendChild(hintAi);

  // Toggle AI
  const fieldAiToggle = document.createElement("div");
  fieldAiToggle.className = "field field--toggle";

  const inputAiToggle = document.createElement("input");
  inputAiToggle.type = "checkbox";
  inputAiToggle.id = "ai-toggle";
  inputAiToggle.className = "field__toggle";

  const lblAiToggle = document.createElement("label");
  lblAiToggle.className = "field__toggle-label";
  lblAiToggle.setAttribute("for", "ai-toggle");
  lblAiToggle.textContent = "Aktifkan AI Smart Excel Parser";

  fieldAiToggle.appendChild(inputAiToggle);
  fieldAiToggle.appendChild(lblAiToggle);
  aiSectionWrap.appendChild(fieldAiToggle);

  // Input API Key
  const fieldAiKey = document.createElement("div");
  fieldAiKey.className = "field field--text";
  fieldAiKey.style.marginTop = "6px";

  const lblAiKey = document.createElement("label");
  lblAiKey.className = "field__label";
  lblAiKey.setAttribute("for", "ai-api-key");
  lblAiKey.textContent = "AI API Key (RelayRouter / Gemini)";

  const inputAiKey = document.createElement("input");
  inputAiKey.type = "password";
  inputAiKey.id = "ai-api-key";
  inputAiKey.className = "field__input";
  inputAiKey.placeholder = "sk-...";

  fieldAiKey.appendChild(lblAiKey);
  fieldAiKey.appendChild(inputAiKey);
  aiSectionWrap.appendChild(fieldAiKey);

  // Test AI Button & Feedback Hint
  const fieldAiAction = document.createElement("div");
  fieldAiAction.className = "field field--button";
  fieldAiAction.style.marginTop = "6px";

  const btnAiTest = document.createElement("button");
  btnAiTest.type = "button";
  btnAiTest.className = "btn btn--secondary";
  btnAiTest.textContent = "⚡ Tes Koneksi AI";

  const hintAiFeedback = document.createElement("p");
  hintAiFeedback.className = "field__hint";
  hintAiFeedback.style.marginTop = "6px";
  hintAiFeedback.hidden = true;

  fieldAiAction.appendChild(btnAiTest);
  fieldAiAction.appendChild(hintAiFeedback);
  aiSectionWrap.appendChild(fieldAiAction);
  panel.appendChild(aiSectionWrap);

  // Load saved AI config
  getAiConfig().then(cfg => {
    inputAiToggle.checked = cfg.enabled !== false;
    inputAiKey.value = cfg.apiKey || "";
  });

  const saveAiSettings = async () => {
    const cur = await getAiConfig();
    await saveAiConfig({
      ...cur,
      enabled: inputAiToggle.checked,
      apiKey: inputAiKey.value.trim() || cur.apiKey
    });
  };

  inputAiToggle.addEventListener("change", saveAiSettings);
  inputAiKey.addEventListener("change", saveAiSettings);

  btnAiTest.addEventListener("click", async () => {
    btnAiTest.disabled = true;
    btnAiTest.textContent = "Memeriksa AI…";
    hintAiFeedback.hidden = false;
    hintAiFeedback.textContent = "Menghubungkan ke Gemini API...";
    hintAiFeedback.style.color = "#38bdf8";

    const cur = await getAiConfig();
    const testRes = await testAiConnection({
      ...cur,
      apiKey: inputAiKey.value.trim() || cur.apiKey
    });

    if (testRes.success) {
      hintAiFeedback.textContent = `✅ AI Terhubung! Model: ${testRes.model} (${testRes.latency} ms)`;
      hintAiFeedback.style.color = "#34d399";
    } else {
      hintAiFeedback.textContent = `❌ Gagal koneksi AI: ${testRes.error}`;
      hintAiFeedback.style.color = "#f87171";
    }
    btnAiTest.disabled = false;
    btnAiTest.textContent = "⚡ Tes Koneksi AI";
  });

  // ── Rentang Nilai Otomatis ────────────────────────────────
  const divRanges = document.createElement("hr");
  divRanges.className = "form__divider";
  panel.appendChild(divRanges);

  const headingRanges = document.createElement("p");
  headingRanges.className = "range-section__heading";
  headingRanges.textContent = "Rentang Nilai Otomatis";
  panel.appendChild(headingRanges);

  const hintRanges = document.createElement("p");
  hintRanges.className = "field__hint";
  hintRanges.style.marginTop = "0";
  hintRanges.textContent = "Digunakan jika field dibiarkan kosong saat otomasi berjalan.";
  panel.appendChild(hintRanges);

  const fieldCategory = document.createElement("div");
  fieldCategory.className = "field";

  const lblCategory = document.createElement("label");
  lblCategory.className = "field__label";
  lblCategory.setAttribute("for", "range-combo");
  lblCategory.textContent = "Kategori & Jenis Kelamin";

  const wrapCategory = document.createElement("div");
  wrapCategory.className = "select__wrapper";

  const selectCategory = document.createElement("select");
  selectCategory.id = "range-combo";
  selectCategory.className = "field__select";

  const CATEGORIES = [
    { key: "dewasa-laki-laki", label: "Dewasa – Laki-laki", defaults: { beratBadan: [55, 85], tinggiBadan: [158, 175], lingkarPerut: [75, 100], sistolik: [110, 130], diastolik: [70, 85], gulaDarah: [80, 150] } },
    { key: "dewasa-perempuan", label: "Dewasa – Perempuan", defaults: { beratBadan: [45, 70], tinggiBadan: [148, 165], lingkarPerut: [65, 95], sistolik: [105, 125], diastolik: [65, 82], gulaDarah: [80, 150] } },
    { key: "remaja-laki-laki", label: "Remaja – Laki-laki", defaults: { beratBadan: [40, 70], tinggiBadan: [150, 175], lingkarPerut: [60, 85], sistolik: [100, 120], diastolik: [65, 80], gulaDarah: [80, 150] } },
    { key: "remaja-perempuan", label: "Remaja – Perempuan", defaults: { beratBadan: [38, 60], tinggiBadan: [145, 163], lingkarPerut: [58, 80], sistolik: [100, 118], diastolik: [63, 78], gulaDarah: [80, 150] } },
    { key: "lansia-laki-laki", label: "Lansia – Laki-laki", defaults: { beratBadan: [50, 80], tinggiBadan: [155, 170], lingkarPerut: [75, 100], sistolik: [120, 145], diastolik: [75, 90], gulaDarah: [80, 150] } },
    { key: "lansia-perempuan", label: "Lansia – Perempuan", defaults: { beratBadan: [45, 70], tinggiBadan: [145, 163], lingkarPerut: [68, 92], sistolik: [115, 140], diastolik: [72, 88], gulaDarah: [80, 150] } }
  ];

  for (const cat of CATEGORIES) {
    const opt = document.createElement("option");
    opt.value = cat.key;
    opt.textContent = cat.label;
    selectCategory.appendChild(opt);
  }

  const arrowCategory = document.createElement("span");
  arrowCategory.className = "select__arrow";
  arrowCategory.textContent = "▾";

  wrapCategory.appendChild(selectCategory);
  wrapCategory.appendChild(arrowCategory);
  fieldCategory.appendChild(lblCategory);
  fieldCategory.appendChild(wrapCategory);
  panel.appendChild(fieldCategory);

  const FIELDS = [
    { key: "beratBadan", label: "Berat Badan", unit: "kg" },
    { key: "tinggiBadan", label: "Tinggi Badan", unit: "cm" },
    { key: "lingkarPerut", label: "Lingkar Perut", unit: "cm" },
    { key: "sistolik", label: "TD Sistolik", unit: "mmHg" },
    { key: "diastolik", label: "TD Diastolik", unit: "mmHg" },
    { key: "gulaDarah", label: "Gula Darah", unit: "mg/dL" }
  ];

  const rangesState = {};
  for (const cat of CATEGORIES) {
    rangesState[cat.key] = Object.fromEntries(FIELDS.map(f => [f.key, [...cat.defaults[f.key]]]));
  }

  if (savedRanges) {
    for (const [catKey, fieldsObj] of Object.entries(savedRanges)) {
      if (rangesState[catKey]) {
        for (const f of FIELDS) {
          if (Array.isArray(fieldsObj[f.key]) && fieldsObj[f.key].length === 2) {
            rangesState[catKey][f.key] = fieldsObj[f.key];
          }
        }
      }
    }
  }

  function saveRanges() {
    chrome.storage.local.set({ ckg_ranges: rangesState });
  }

  const inputMap = {};
  for (const cat of CATEGORIES) {
    inputMap[cat.key] = {};
    for (const f of FIELDS) {
      const minInp = document.createElement("input");
      minInp.type = "number";
      minInp.className = "field__input range-input";
      minInp.value = rangesState[cat.key][f.key][0];
      minInp.min = "0";

      const maxInp = document.createElement("input");
      maxInp.type = "number";
      maxInp.className = "field__input range-input";
      maxInp.value = rangesState[cat.key][f.key][1];
      maxInp.min = "0";

      minInp.addEventListener("change", () => {
        rangesState[cat.key][f.key][0] = parseFloat(minInp.value) || 0;
        saveRanges();
      });

      maxInp.addEventListener("change", () => {
        rangesState[cat.key][f.key][1] = parseFloat(maxInp.value) || 0;
        saveRanges();
      });

      inputMap[cat.key][f.key] = { minEl: minInp, maxEl: maxInp };
    }
  }

  const containerRows = document.createElement("div");
  containerRows.className = "range-rows";
  panel.appendChild(containerRows);

  function renderCategoryRows(catKey) {
    containerRows.innerHTML = "";
    for (const f of FIELDS) {
      const row = document.createElement("div");
      row.className = "range-row";

      const lbl = document.createElement("span");
      lbl.className = "range-row__label";
      lbl.textContent = `${f.label} (${f.unit})`;

      const inputsWrap = document.createElement("div");
      inputsWrap.className = "range-row__inputs";

      const { minEl, maxEl } = inputMap[catKey][f.key];
      const dash = document.createElement("span");
      dash.className = "range-row__dash";
      dash.textContent = "–";

      inputsWrap.appendChild(minEl);
      inputsWrap.appendChild(dash);
      inputsWrap.appendChild(maxEl);

      row.appendChild(lbl);
      row.appendChild(inputsWrap);
      containerRows.appendChild(row);
    }
  }

  renderCategoryRows(CATEGORIES[0].key);
  selectCategory.addEventListener("change", () => renderCategoryRows(selectCategory.value));

  return {
    getDelay() {
      const val = parseFloat(inputDelay.value);
      return Number.isFinite(val) && val > 0 ? Math.round(val * 1000) : 1000;
    },
    getPendaftaranDelay() {
      const val = parseFloat(inputPendaftaran.value);
      return Number.isFinite(val) && val >= 0.5 ? val : 1;
    },
    get testMode() {
      return inputTest.checked;
    },
    get fillNakesSkrining() {
      return inputFillNakesSkrining.checked === true;
    },
    getRangeData() {
      return rangesState;
    }
  };
}