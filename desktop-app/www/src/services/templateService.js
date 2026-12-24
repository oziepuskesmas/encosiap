/**
 * templateService.js
 * Modul untuk mendownload file template Excel CKG dari folder template/
 * (5 template CKG Umum per kategori usia + 1 template CKG Sekolah).
 */
import { encoToast } from "../utils/dialog.js";
import { saveBytesWithPicker } from "./xlsxBuilder.js";

export const UMUM_TEMPLATES = [
  {
    id: "bayi-balita",
    badge: "0–6 thn",
    label: "Bayi & Balita (0–6 Tahun)",
    desc: "Data Wali wajib, Berat Lahir, BB, TB, GDS, HB, Telinga, Mata, Gigi",
    path: "template/TEMPLATE CKG UMUM - 1. BAYI & BALITA (0-6 THN).xlsx",
    fileName: "TEMPLATE CKG UMUM - 1. BAYI & BALITA (0-6 THN).xlsx",
    accent: "#38bdf8"
  },
  {
    id: "anak-remaja",
    badge: "7–17 thn",
    label: "Anak & Remaja (7–17 Tahun)",
    desc: "BB, TB, TD, GDS, HB, Merokok, Karies, Kacamata, Kebugaran, Menstruasi",
    path: "template/TEMPLATE CKG UMUM - 2. ANAK & REMAJA (7-17 THN).xlsx",
    fileName: "TEMPLATE CKG UMUM - 2. ANAK & REMAJA (7-17 THN).xlsx",
    accent: "#a78bfa"
  },
  {
    id: "dewasa-18-39",
    badge: "18–39 thn",
    label: "Dewasa Muda (18–39 Tahun)",
    desc: "Identitas ASIK, BB, TB, LP, TD, GDS, HB & Hamil (P), Indera, Gigi",
    path: "template/TEMPLATE CKG UMUM - 3. DEWASA (18-39 THN).xlsx",
    fileName: "TEMPLATE CKG UMUM - 3. DEWASA (18-39 THN).xlsx",
    accent: "#34d399"
  },
  {
    id: "dewasa-40-59",
    badge: "40–59 thn",
    label: "Dewasa (40–59 Tahun)",
    desc: "Lengkap + Katarak, Hamil/HB (P), Lab Ginjal (e-LFG) & Profil Lipid",
    path: "template/TEMPLATE CKG UMUM - 4. DEWASA (40-59 THN).xlsx",
    fileName: "TEMPLATE CKG UMUM - 4. DEWASA (40-59 THN).xlsx",
    accent: "#fbbf24"
  },
  {
    id: "lansia-60plus",
    badge: "60+ thn",
    label: "Lansia (60+ Tahun)",
    desc: "Data Wali opsional, Katarak, Lab Ginjal & Profil Lipid (SKILAS auto)",
    path: "template/TEMPLATE CKG UMUM - 5. LANSIA (60+ THN).xlsx",
    fileName: "TEMPLATE CKG UMUM - 5. LANSIA (60+ THN).xlsx",
    accent: "#fb923c"
  }
];

export const SEKOLAH_TEMPLATE = {
  id: "sekolah",
  badge: "SD–SMA",
  label: "CKG Sekolah (SD / SMP / SMA)",
  desc: "Sekolah, Kelas, BB, TB, LP, TD, GDS, HB, Karies, Kacamata, Kebugaran, Menstruasi",
  path: "template/TEMPLATE BOT CKG SEKOLAH.xlsx",
  fileName: "TEMPLATE BOT CKG SEKOLAH.xlsx",
  accent: "#2dd4bf"
};

async function triggerFileDownload(relativePath, downloadName) {
  const fileUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL(relativePath)
      : relativePath;

  try {
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}`);
    }
    const buf = await response.arrayBuffer();
    const res = await saveBytesWithPicker(new Uint8Array(buf), downloadName);
    if (res?.canceled) {
      encoToast("Unduhan dibatalkan.", "info");
      return false;
    }
    return !!res?.saved;
  } catch (err) {
    console.warn("[templateService] Gagal simpan file dengan picker:", err);
    encoToast("Gagal menyimpan file. Silakan coba lagi.", "error");
    return false;
  }
}

function showTemplatePickerModal({ includeSekolah = false } = {}) {
  const existing = document.getElementById("enco-template-picker-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "enco-template-picker-overlay";
  overlay.style.cssText = [
    "position: fixed",
    "inset: 0",
    "background: rgba(2, 6, 23, 0.74)",
    "backdrop-filter: blur(6px)",
    "display: flex",
    "align-items: center",
    "justify-content: center",
    "padding: 14px",
    "z-index: 100000",
    "transition: opacity 0.16s ease"
  ].join(";");

  const card = document.createElement("div");
  card.style.cssText = [
    "width: 100%",
    "max-width: 340px",
    "max-height: 88vh",
    "overflow-y: auto",
    "background: linear-gradient(160deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.99))",
    "border: 1px solid rgba(56, 189, 248, 0.38)",
    "border-radius: 14px",
    "padding: 14px",
    "box-shadow: 0 20px 44px rgba(2, 6, 23, 0.85)",
    "color: #f8fafc",
    "font-family: var(--font, system-ui, sans-serif)"
  ].join(";");

  const closeModal = () => {
    document.removeEventListener("keydown", onKey);
    overlay.style.opacity = "0";
    setTimeout(() => overlay.remove(), 140);
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      closeModal();
    }
  };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) closeModal();
  });

  // Header
  const header = document.createElement("div");
  header.style.cssText = "display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px;";

  const titleWrap = document.createElement("div");
  const titleEl = document.createElement("div");
  titleEl.textContent = "Pilih Template CKG";
  titleEl.style.cssText = "font-size: 13.5px; font-weight: 800; color: #f8fafc;";
  const subEl = document.createElement("div");
  subEl.textContent = "Pilih kategori usia sesuai peserta (dropdown ASIK aktif)";
  subEl.style.cssText = "font-size: 10.5px; color: #94a3b8; margin-top: 2px;";
  titleWrap.appendChild(titleEl);
  titleWrap.appendChild(subEl);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "✕";
  closeBtn.title = "Tutup";
  closeBtn.style.cssText = "width: 26px; height: 26px; border-radius: 7px; border: 1px solid rgba(148, 163, 184, 0.25); background: rgba(30, 41, 59, 0.7); color: #cbd5e1; font-size: 12px; cursor: pointer; flex-shrink: 0;";
  closeBtn.addEventListener("click", closeModal);

  header.appendChild(titleWrap);
  header.appendChild(closeBtn);
  card.appendChild(header);

  // List container
  const listEl = document.createElement("div");
  listEl.style.cssText = "display: flex; flex-direction: column; gap: 7px;";

  const items = includeSekolah ? [...UMUM_TEMPLATES, SEKOLAH_TEMPLATE] : [...UMUM_TEMPLATES];
  for (const tpl of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText = [
      "width: 100%",
      "text-align: left",
      "padding: 9px 10px",
      "border-radius: 10px",
      "border: 1px solid rgba(148, 163, 184, 0.22)",
      "background: rgba(15, 23, 42, 0.75)",
      "color: #f8fafc",
      "cursor: pointer",
      "display: flex",
      "align-items: center",
      "gap: 9px",
      "transition: border-color 0.15s ease, background 0.15s ease"
    ].join(";");
    btn.addEventListener("mouseenter", () => {
      btn.style.borderColor = tpl.accent;
      btn.style.background = "rgba(30, 41, 59, 0.92)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.borderColor = "rgba(148, 163, 184, 0.22)";
      btn.style.background = "rgba(15, 23, 42, 0.75)";
    });

    const badge = document.createElement("span");
    badge.textContent = tpl.badge;
    badge.style.cssText = `min-width: 56px; text-align: center; padding: 3px 6px; border-radius: 6px; font-size: 10px; font-weight: 800; color: ${tpl.accent}; background: rgba(15, 23, 42, 0.95); border: 1px solid ${tpl.accent}55; flex-shrink: 0;`;

    const info = document.createElement("div");
    info.style.cssText = "flex: 1; min-width: 0;";
    const nameEl = document.createElement("div");
    nameEl.textContent = tpl.label;
    nameEl.style.cssText = "font-size: 11.5px; font-weight: 700; color: #f8fafc; line-height: 1.25;";
    const descEl = document.createElement("div");
    descEl.textContent = tpl.desc;
    descEl.style.cssText = "font-size: 10px; color: #94a3b8; line-height: 1.3; margin-top: 2px;";
    info.appendChild(nameEl);
    info.appendChild(descEl);

    btn.appendChild(badge);
    btn.appendChild(info);

    btn.addEventListener("click", async () => {
      await triggerFileDownload(tpl.path, tpl.fileName);
      encoToast(`Mengunduh ${tpl.label}`, "success", 2400);
      closeModal();
    });
    listEl.appendChild(btn);
  }
  card.appendChild(listEl);

  // Footer
  const footer = document.createElement("div");
  footer.style.cssText = "display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 11px; padding-top: 10px; border-top: 1px solid rgba(148, 163, 184, 0.16);";

  const dlAllBtn = document.createElement("button");
  dlAllBtn.type = "button";
  dlAllBtn.textContent = "Unduh Semua Umum (5)";
  dlAllBtn.style.cssText = "padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.45); background: rgba(14, 165, 233, 0.16); color: #7dd3fc; font-size: 11px; font-weight: 700; cursor: pointer;";
  dlAllBtn.addEventListener("click", async () => {
    dlAllBtn.disabled = true;
    for (const tpl of UMUM_TEMPLATES) {
      await triggerFileDownload(tpl.path, tpl.fileName);
      await new Promise(r => setTimeout(r, 250));
    }
    encoToast("5 template CKG Umum berhasil diunduh.", "success", 2800);
    closeModal();
  });

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Tutup";
  cancelBtn.style.cssText = "padding: 6px 12px; border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.28); background: rgba(30, 41, 59, 0.85); color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer;";
  cancelBtn.addEventListener("click", closeModal);

  footer.appendChild(dlAllBtn);
  footer.appendChild(cancelBtn);
  card.appendChild(footer);

  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

export async function downloadTemplateFile(category = "UMUM") {
  const normCat = String(category || "UMUM").toUpperCase().trim();

  if (normCat === "SEKOLAH" || normCat.includes("SEKOLAH")) {
    await triggerFileDownload(SEKOLAH_TEMPLATE.path, SEKOLAH_TEMPLATE.fileName);
    encoToast(`Mengunduh ${SEKOLAH_TEMPLATE.label}`, "success", 2400);
    return;
  }

  // Izinkan unduh langsung berdasarkan id kategori usia jika dipanggil spesifik
  const directMatch = UMUM_TEMPLATES.find(t => t.id.toUpperCase() === normCat);
  if (directMatch) {
    await triggerFileDownload(directMatch.path, directMatch.fileName);
    encoToast(`Mengunduh ${directMatch.label}`, "success", 2400);
    return;
  }

  // Untuk CKG Umum / ALL, tampilkan pemilih kategori usia (5 template Umum + opsional Sekolah)
  showTemplatePickerModal({ includeSekolah: normCat === "ALL" });
}
