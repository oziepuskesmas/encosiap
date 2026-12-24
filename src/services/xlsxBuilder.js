/**
 * xlsxBuilder.js
 * Pure-JS zero-dependency OOXML (.xlsx) generator dengan:
 * - Header berwarna per grup (identik dengan template resmi ENCO)
 * - Format Teks (@) untuk NIK, Tanggal Lahir, No WhatsApp, dan Data Wali
 * - Frozen top row + AutoFilter
 * - Sheet REFERENSI_DROPDOWN + Data Validation dropdown aktif di Excel
 */

export const ASIK_JOBS_UMUM = [
  "Belum/Tidak Bekerja",
  "Mahasiswa",
  "Ibu Rumah Tangga",
  "Pegawai Swasta",
  "Wirausaha/Pekerja Mandiri",
  "ASN (Kantor Pemerintah)",
  "Pensiunan",
  "TNI",
  "POLRI",
  "Pejabat Negara / Pejabat Daerah",
  "Pengusaha",
  "Dokter",
  "Dokter Internship",
  "Bidan",
  "Perawat",
  "Apoteker",
  "Psikolog",
  "Tenaga Kesehatan Lainnya",
  "Dosen",
  "Guru",
  "Peneliti",
  "Pengacara",
  "Notaris",
  "Hakim/Jaksa/Tenaga Peradilan Lainnya",
  "Akuntan",
  "Insinyur",
  "Arsitek",
  "Konsultan",
  "Wartawan",
  "Pedagang",
  "Petani / Pekebun",
  "Nelayan / Perikanan",
  "Peternak",
  "Tokoh Agama",
  "Juru Masak",
  "Pelaut",
  "Sopir",
  "Pilot",
  "Masinis",
  "Atlet",
  "Pekerja Seni",
  "Penjahit / Perancang Busana",
  "Karyawan kantor / Pegawai Administratif",
  "Teknisi / Mekanik",
  "Pekerja Pabrik / Buruh",
  "Pekerja Konstruksi",
  "Pekerja Pertukangan",
  "Pekerja Migran",
  "Lainnya"
];

export const DROPDOWN_LISTS = {
  JENIS_KELAMIN: ["Laki-laki", "Perempuan"],
  PEKERJAAN: ASIK_JOBS_UMUM,
  STATUS_PERNIKAHAN: ["Belum Menikah", "Menikah", "Cerai Hidup", "Cerai Mati"],
  PENYANDANG_DISABILITAS: ["Tidak memiliki disabilitas", "Memiliki disabilitas"],
  YA_TIDAK: ["Tidak", "Ya"],
  TELINGA: ["Normal", "Gangguan"],
  MATA: [
    "Normal",
    "Gangguan penglihatan ringan",
    "Gangguan penglihatan sedang",
    "Gangguan penglihatan berat",
    "Buta"
  ],
  GIGI: ["Normal", "Lubang", "Cabut"],
  KATARAK: ["Normal", "Curiga Katarak"],
  KARIES: ["Tidak ada", "1", "2", "3", ">3"],
  KEBUGARAN: ["Baik Sekali", "Baik", "Cukup", "Kurang", "Kurang Sekali"],
  KELAS: [
    "Kelas 1", "Kelas 2", "Kelas 3", "Kelas 4", "Kelas 5", "Kelas 6",
    "Kelas 7", "Kelas 8", "Kelas 9", "Kelas 10", "Kelas 11", "Kelas 12"
  ]
};

const REF_SHEET_NAME = "REFERENSI_DROPDOWN";
const REF_KEYS = Object.keys(DROPDOWN_LISTS);

// Katalog kolom identik dengan template resmi ENCO
// style: 1=Identitas(Navy), 12=Wali(Indigo), 2=Utama(Green), 3=Indera(Teal), 4=Perempuan(Rose), 5=Anak/Remaja(Purple), 6=Lab>=40(Amber)
export const COL_META = {
  NIK: { style: 1, width: 20, text: true },
  "NAMA LENGKAP": { style: 1, width: 24 },
  SEKOLAH: { style: 1, width: 28 },
  KELAS: { style: 1, width: 13, refKey: "KELAS", text: true },
  "TANGGAL LAHIR": { style: 1, width: 15, text: true },
  "JENIS KELAMIN": { style: 1, width: 15, refKey: "JENIS_KELAMIN" },
  "NO WHATSAPP AKTIF": { style: 1, width: 18, text: true },
  "STATUS PERNIKAHAN": { style: 1, width: 19, refKey: "STATUS_PERNIKAHAN" },
  "PENYANDANG DISABILITAS": { style: 1, width: 25, refKey: "PENYANDANG_DISABILITAS" },
  PEKERJAAN: { style: 1, width: 28, refKey: "PEKERJAAN" },
  PROVINSI: { style: 1, width: 16 },
  "KAB/KOTA": { style: 1, width: 18 },
  KECAMATAN: { style: 1, width: 16 },
  KELURAHAN: { style: 1, width: 18 },
  "DETAIL ALAMAT DOMISILI": { style: 1, width: 30 },
  "NIK WALI": { style: 12, width: 20, text: true },
  "NAMA LENGKAP WALI": { style: 12, width: 24 },
  "TANGGAL LAHIR WALI": { style: 12, width: 17, text: true },
  "JENIS KELAMIN WALI": { style: 12, width: 18, refKey: "JENIS_KELAMIN" },
  "NO WHATSAPP WALI": { style: 12, width: 18, text: true },
  "BERAT LAHIR": { style: 2, width: 13 },
  BB: { style: 2, width: 10 },
  TB: { style: 2, width: 10 },
  LP: { style: 2, width: 10 },
  "TD SISTOLIK": { style: 2, width: 13 },
  "TD DIASTOLIK": { style: 2, width: 13 },
  "GULA DARAH": { style: 2, width: 13 },
  HB: { style: 2, width: 10 },
  MEROKOK: { style: 2, width: 12, refKey: "YA_TIDAK" },
  TELINGA: { style: 3, width: 13, refKey: "TELINGA" },
  MATA: { style: 3, width: 25, refKey: "MATA" },
  GIGI: { style: 3, width: 13, refKey: "GIGI" },
  KATARAK: { style: 3, width: 16, refKey: "KATARAK" },
  HAMIL: { style: 4, width: 12, refKey: "YA_TIDAK" },
  MENSTRUASI: { style: 4, width: 13, refKey: "YA_TIDAK" },
  KARIES: { style: 5, width: 13, refKey: "KARIES" },
  KACAMATA: { style: 5, width: 13, refKey: "YA_TIDAK" },
  KEBUGARAN: { style: 5, width: 15, refKey: "KEBUGARAN" },
  KREATININ: { style: 6, width: 12 },
  UREUM: { style: 6, width: 10 },
  "e-LFG": { style: 6, width: 10 },
  "KOLESTEROL TOTAL": { style: 6, width: 17 },
  HDL: { style: 6, width: 10 },
  LDL: { style: 6, width: 10 },
  TRIGLISERIDA: { style: 6, width: 14 },
  "ALBUMIN URIN": { style: 6, width: 14 },
  "KREATININ URIN": { style: 6, width: 15 }
};

export const IDENTITAS_UMUM_COLS = [
  "NIK", "NAMA LENGKAP", "TANGGAL LAHIR", "JENIS KELAMIN", "NO WHATSAPP AKTIF",
  "STATUS PERNIKAHAN", "PENYANDANG DISABILITAS", "PEKERJAAN",
  "PROVINSI", "KAB/KOTA", "KECAMATAN", "KELURAHAN", "DETAIL ALAMAT DOMISILI"
];

export const DATA_WALI_COLS = [
  "NIK WALI", "NAMA LENGKAP WALI", "TANGGAL LAHIR WALI", "JENIS KELAMIN WALI", "NO WHATSAPP WALI"
];

export const TEMPLATE_SCHEMAS = {
  "bayi-balita": {
    id: "bayi-balita",
    badge: "0–6 thn",
    label: "Bayi & Balita (0–6 Tahun)",
    sheetName: "BAYI & BALITA",
    filePrefix: "CKG_UMUM_1_BAYI_BALITA_0-6_THN",
    accent: "#38bdf8",
    columns: [
      ...IDENTITAS_UMUM_COLS,
      ...DATA_WALI_COLS,
      "BERAT LAHIR", "BB", "TB", "GULA DARAH", "HB", "TELINGA", "MATA", "GIGI"
    ]
  },
  "anak-remaja": {
    id: "anak-remaja",
    badge: "7–17 thn",
    label: "Anak & Remaja (7–17 Tahun)",
    sheetName: "ANAK & REMAJA",
    filePrefix: "CKG_UMUM_2_ANAK_REMAJA_7-17_THN",
    accent: "#a78bfa",
    columns: [
      ...IDENTITAS_UMUM_COLS,
      "BB", "TB", "TD SISTOLIK", "TD DIASTOLIK", "GULA DARAH", "HB", "MEROKOK",
      "TELINGA", "MATA", "GIGI", "KARIES", "KACAMATA", "KEBUGARAN", "MENSTRUASI"
    ]
  },
  "dewasa-18-39": {
    id: "dewasa-18-39",
    badge: "18–39 thn",
    label: "Dewasa Muda (18–39 Tahun)",
    sheetName: "DEWASA 18-39",
    filePrefix: "CKG_UMUM_3_DEWASA_18-39_THN",
    accent: "#34d399",
    columns: [
      ...IDENTITAS_UMUM_COLS,
      "BB", "TB", "LP", "TD SISTOLIK", "TD DIASTOLIK", "GULA DARAH", "HB", "MEROKOK",
      "TELINGA", "MATA", "GIGI", "HAMIL"
    ]
  },
  "dewasa-40-59": {
    id: "dewasa-40-59",
    badge: "40–59 thn",
    label: "Dewasa (40–59 Tahun)",
    sheetName: "DEWASA 40-59",
    filePrefix: "CKG_UMUM_4_DEWASA_40-59_THN",
    accent: "#fbbf24",
    columns: [
      ...IDENTITAS_UMUM_COLS,
      "BB", "TB", "LP", "TD SISTOLIK", "TD DIASTOLIK", "GULA DARAH", "HB", "MEROKOK",
      "TELINGA", "MATA", "GIGI", "KATARAK", "HAMIL",
      "KREATININ", "UREUM", "e-LFG", "KOLESTEROL TOTAL", "HDL", "LDL", "TRIGLISERIDA", "ALBUMIN URIN", "KREATININ URIN"
    ]
  },
  "lansia-60plus": {
    id: "lansia-60plus",
    badge: "60+ thn",
    label: "Lansia (60+ Tahun)",
    sheetName: "LANSIA 60+",
    filePrefix: "CKG_UMUM_5_LANSIA_60PLUS_THN",
    accent: "#fb923c",
    columns: [
      ...IDENTITAS_UMUM_COLS,
      ...DATA_WALI_COLS,
      "BB", "TB", "LP", "TD SISTOLIK", "TD DIASTOLIK", "GULA DARAH", "MEROKOK",
      "TELINGA", "MATA", "GIGI", "KATARAK",
      "KREATININ", "UREUM", "e-LFG", "KOLESTEROL TOTAL", "HDL", "LDL", "TRIGLISERIDA", "ALBUMIN URIN", "KREATININ URIN"
    ]
  },
  sekolah: {
    id: "sekolah",
    badge: "SD–SMA",
    label: "CKG Sekolah (SD / SMP / SMA)",
    sheetName: "SEKOLAH",
    filePrefix: "CKG_SEKOLAH_RAPIH",
    accent: "#2dd4bf",
    columns: [
      "NIK", "NAMA LENGKAP", "SEKOLAH", "KELAS", "TANGGAL LAHIR", "JENIS KELAMIN", "NO WHATSAPP AKTIF",
      "PENYANDANG DISABILITAS",
      "PROVINSI", "KAB/KOTA", "KECAMATAN", "KELURAHAN", "DETAIL ALAMAT DOMISILI",
      "BB", "TB", "LP", "TD SISTOLIK", "TD DIASTOLIK", "GULA DARAH", "HB", "MEROKOK",
      "TELINGA", "MATA", "GIGI", "KARIES", "KACAMATA", "KEBUGARAN", "MENSTRUASI"
    ]
  }
};

function colLetter(idx) {
  let s = "";
  let n = idx;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function refFormula(listKey) {
  const colIdx = REF_KEYS.indexOf(listKey) + 1;
  const cl = colLetter(colIdx);
  const len = DROPDOWN_LISTS[listKey].length;
  return `${REF_SHEET_NAME}!$${cl}$2:$${cl}$${len + 1}`;
}

function xmlEscape(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// IEEE CRC-32 table for valid ZIP archives
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function createZipUint8Array(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBytes = encoder.encode(name);
    const dataBytes = typeof content === "string" ? encoder.encode(content) : content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true); // version needed
    lhv.setUint16(6, 0x0800, true); // UTF-8 flag
    lhv.setUint16(8, 0, true); // store (no compression)
    lhv.setUint16(10, 0, true);
    lhv.setUint16(12, 0, true);
    lhv.setUint32(14, crc, true);
    lhv.setUint32(18, size, true);
    lhv.setUint32(22, size, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const chv = new DataView(ch.buffer);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true);
    chv.setUint16(6, 20, true);
    chv.setUint16(8, 0x0800, true);
    chv.setUint16(10, 0, true);
    chv.setUint16(12, 0, true);
    chv.setUint16(14, 0, true);
    chv.setUint32(16, crc, true);
    chv.setUint32(20, size, true);
    chv.setUint32(24, size, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint16(30, 0, true);
    chv.setUint16(32, 0, true);
    chv.setUint16(34, 0, true);
    chv.setUint16(36, 0, true);
    chv.setUint32(38, 0, true);
    chv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((a, p) => a + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="@"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="12">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF166534"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF9D174D"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF5B21B6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFB45309"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF334155"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF3730A3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="14">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="8" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="11" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

function buildSheetXml({ headers, rows, headerStyles, colWidths, textCols, validations, warnCells = null, freezeRow = 1, autoFilter = true }) {
  const ncols = headers.length;
  const nrows = rows.length + 1;
  const lastCol = colLetter(ncols);
  const textSet = new Set(textCols || []);

  const widths = headers.map((h, ci) => {
    if (colWidths && colWidths[ci]) return colWidths[ci];
    let maxLen = String(h).length;
    for (let r = 0; r < Math.min(rows.length, 60); r++) {
      const v = rows[r]?.[ci];
      if (v !== null && v !== undefined && v !== "") {
        maxLen = Math.max(maxLen, Math.min(String(v).length, 46));
      }
    }
    return Math.max(12, Math.min(maxLen + 4, 48));
  });

  const parts = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`,
    `<dimension ref="A1:${lastCol}${nrows}"/>`,
    freezeRow
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRow}" topLeftCell="A${freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`,
    `<sheetFormatPr defaultRowHeight="18"/>`,
    `<cols>`,
    ...widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`),
    `</cols>`,
    `<sheetData>`,
    `<row r="1" ht="28" customHeight="1">`,
    ...headers.map((h, ci) => {
      const ref = `${colLetter(ci + 1)}1`;
      const st = headerStyles?.[ci] ?? 11;
      return `<c r="${ref}" s="${st}" t="inlineStr"><is><t>${xmlEscape(h)}</t></is></c>`;
    }),
    `</row>`
  ];

  for (let ri = 0; ri < rows.length; ri++) {
    const excelRow = ri + 2;
    const zebra = (excelRow % 2 === 1);
    const row = rows[ri];
    parts.push(`<row r="${excelRow}">`);
    for (let ci = 0; ci < ncols; ci++) {
      const val = row[ci] ?? "";
      const ref = `${colLetter(ci + 1)}${excelRow}`;
      const isWarn = warnCells && warnCells.has(`${ri}:${ci}`);
      const isText = textSet.has(ci);
      const st = isWarn ? 13 : isText ? 9 : (zebra ? 8 : 7);

      if (val === "" || val === null || val === undefined) {
        parts.push(`<c r="${ref}" s="${st}"/>`);
      } else if (!isText && typeof val === "number" && Number.isFinite(val)) {
        parts.push(`<c r="${ref}" s="${st}"><v>${val}</v></c>`);
      } else {
        parts.push(`<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`);
      }
    }
    parts.push(`</row>`);
  }

  parts.push(`</sheetData>`);

  if (autoFilter && ncols > 0) {
    parts.push(`<autoFilter ref="A1:${lastCol}${Math.max(nrows, 2)}"/>`);
  }

  if (validations && validations.length > 0) {
    const maxRow = Math.max(1000, rows.length + 200);
    parts.push(`<dataValidations count="${validations.length}">`);
    for (const v of validations) {
      const cl = colLetter(v.colIdx + 1);
      const sqref = `${cl}2:${cl}${maxRow}`;
      const formula = refFormula(v.refKey);
      parts.push(
        `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="0" sqref="${sqref}">` +
        `<formula1>${xmlEscape(formula)}</formula1>` +
        `</dataValidation>`
      );
    }
    parts.push(`</dataValidations>`);
  }

  parts.push(`</worksheet>`);
  return parts.join("\n");
}

function buildReferenceSheet() {
  const maxLen = Math.max(...REF_KEYS.map(k => DROPDOWN_LISTS[k].length));
  const rows = [];
  for (let r = 0; r < maxLen; r++) {
    rows.push(REF_KEYS.map(k => DROPDOWN_LISTS[k][r] || ""));
  }
  return {
    name: REF_SHEET_NAME,
    headers: REF_KEYS,
    rows,
    headerStyles: REF_KEYS.map(() => 11),
    colWidths: [16, 40, 20, 28, 12, 14, 30, 14, 18, 14, 18, 14],
    textCols: [],
    validations: [],
    autoFilter: false
  };
}

export function buildXlsxBytes(sheets, { includeReferenceSheet = true } = {}) {
  const allSheets = includeReferenceSheet ? [...sheets, buildReferenceSheet()] : [...sheets];
  const entries = [];
  const ctOverrides = [
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
  ];
  const wbSheets = [];
  const wbRels = [
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  ];

  allSheets.forEach((sh, i) => {
    const idx = i + 1;
    const safeName = String(sh.name || `Sheet${idx}`).slice(0, 31);
    ctOverrides.push(
      `<Override PartName="/xl/worksheets/sheet${idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    );
    wbSheets.push(`<sheet name="${xmlEscape(safeName)}" sheetId="${idx}" r:id="rId${idx}"/>`);
    wbRels.push(
      `<Relationship Id="rId${idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx}.xml"/>`
    );
    entries.push({
      name: `xl/worksheets/sheet${idx}.xml`,
      content: buildSheetXml(sh)
    });
  });

  entries.push({
    name: "[Content_Types].xml",
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      ctOverrides.join("") +
      `</Types>`
  });
  entries.push({
    name: "_rels/.rels",
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`
  });
  entries.push({
    name: "xl/workbook.xml",
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${wbSheets.join("")}</sheets></workbook>`
  });
  entries.push({
    name: "xl/_rels/workbook.xml.rels",
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels.join("")}</Relationships>`
  });
  entries.push({
    name: "xl/styles.xml",
    content: STYLES_XML
  });

  return createZipUint8Array(entries);
}

/**
 * Bangun file .xlsx lengkap untuk salah satu schema template (bayi-balita, anak-remaja, dewasa-18-39, dewasa-40-59, lansia-60plus, sekolah).
 * @param {string} schemaId
 * @param {Array<Object>} records - array objek hasil rapihan dengan key sesuai nama kolom header
 * @param {Set<string>} [warnCells] - optional set "rowIndex:colIndex" untuk highlight kuning
 */
export function buildTemplateWorkbookBytes(schemaId, records, warnCells = null) {
  const schema = TEMPLATE_SCHEMAS[schemaId];
  if (!schema) throw new Error(`Schema template tidak dikenal: ${schemaId}`);
  const cols = schema.columns;

  const headerStyles = cols.map(c => COL_META[c]?.style ?? 11);
  const colWidths = cols.map(c => COL_META[c]?.width ?? 14);
  const textCols = [];
  const validations = [];

  cols.forEach((c, idx) => {
    const meta = COL_META[c] || {};
    if (meta.text) textCols.push(idx);
    if (meta.refKey) validations.push({ colIdx: idx, refKey: meta.refKey });
  });

  const rows = records.map(rec =>
    cols.map(c => {
      const v = rec[c];
      if (v === null || v === undefined) return "";
      return v;
    })
  );

  return buildXlsxBytes(
    [
      {
        name: schema.sheetName,
        headers: cols,
        rows,
        headerStyles,
        colWidths,
        textCols,
        validations,
        warnCells
      }
    ],
    { includeReferenceSheet: true }
  );
}

/**
 * Bangun 1 file .xlsx berisi beberapa sheet sesuai schema template masing-masing.
 * @param {Array<{schemaId: string, records: Array<Object>}>} sheetItems
 */
export function buildMultiTemplateWorkbookBytes(sheetItems) {
  const sheets = [];
  for (const item of sheetItems || []) {
    const schema = TEMPLATE_SCHEMAS[item.schemaId];
    if (!schema || !Array.isArray(item.records) || !item.records.length) continue;
    const cols = schema.columns;
    const headerStyles = cols.map(c => COL_META[c]?.style ?? 11);
    const colWidths = cols.map(c => COL_META[c]?.width ?? 14);
    const textCols = [];
    const validations = [];
    cols.forEach((c, idx) => {
      const meta = COL_META[c] || {};
      if (meta.text) textCols.push(idx);
      if (meta.refKey) validations.push({ colIdx: idx, refKey: meta.refKey });
    });
    const rows = item.records.map(rec =>
      cols.map(c => {
        const v = rec[c];
        return v === null || v === undefined ? "" : v;
      })
    );
    sheets.push({
      name: schema.sheetName,
      headers: cols,
      rows,
      headerStyles,
      colWidths,
      textCols,
      validations
    });
  }
  if (!sheets.length) throw new Error("Tidak ada data untuk diexport.");
  return buildXlsxBytes(sheets, { includeReferenceSheet: true });
}

/**
 * Bangun file .xlsx laporan Data Bermasalah (Error Report) agar petugas mudah memperbaiki.
 */
export function buildErrorReportWorkbookBytes(errorRows) {
  const headers = [
    "FILE SUMBER",
    "BARIS ASAL",
    "ALASAN ERROR",
    "NIK MENTAH",
    "NAMA MENTAH",
    "TGL LAHIR MENTAH",
    "JK MENTAH",
    "NO WA MENTAH",
    "ALAMAT MENTAH"
  ];
  const rows = errorRows.map(e => [
    e.sourceFile || "",
    e.sourceRow || "",
    (e.reasons || []).join("; "),
    e.rawNik || "",
    e.rawNama || "",
    e.rawDob || "",
    e.rawGender || "",
    e.rawWa || "",
    e.rawAlamat || ""
  ]);

  return buildXlsxBytes(
    [
      {
        name: "DATA BERMASALAH",
        headers,
        rows,
        headerStyles: [11, 11, 4, 1, 1, 1, 1, 1, 1],
        colWidths: [24, 11, 42, 20, 24, 16, 12, 16, 30],
        textCols: [3, 5, 7],
        validations: []
      }
    ],
    { includeReferenceSheet: false }
  );
}

function uint8ToBase64(uint8Bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < uint8Bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, uint8Bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Simpan file .xlsx dengan mewajibkan pengguna memilih lokasi simpan:
 * - Desktop (Tauri): dialog Save As native Windows
 * - Android (Capacitor): Share/Save picker native Android
 * - Browser modern: showSaveFilePicker
 * - Fallback: download standar browser
 */
export async function saveBytesWithPicker(uint8Bytes, fileName) {
  const safeName = String(fileName || "ENCO_Export.xlsx");
  const bytes = uint8Bytes instanceof Uint8Array ? uint8Bytes : new Uint8Array(uint8Bytes);

  // 1. Desktop (Tauri native Save As dialog)
  if (typeof window !== "undefined" && window.encoDesktop?.saveFile) {
    const res = await window.encoDesktop.saveFile({
      fileName: safeName,
      base64Data: uint8ToBase64(bytes)
    });
    return {
      saved: !!res?.saved,
      canceled: !!res?.canceled,
      filePath: res?.filePath || ""
    };
  }

  // 2. Android APK (Capacitor Filesystem + Share picker)
  const capPlugins = typeof window !== "undefined" ? window.Capacitor?.Plugins : null;
  if (capPlugins?.Filesystem && capPlugins?.Share) {
    try {
      const base64Data = uint8ToBase64(bytes);
      const savedFile = await capPlugins.Filesystem.writeFile({
        path: safeName,
        data: base64Data,
        directory: "CACHE",
        recursive: true
      });
      await capPlugins.Share.share({
        title: safeName,
        text: "Pilih lokasi untuk menyimpan file Excel ENCO.",
        url: savedFile.uri,
        dialogTitle: "Pilih Lokasi Simpan File"
      });
      return { saved: true, canceled: false, filePath: savedFile.uri || "" };
    } catch (err) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("cancel") || msg.includes("dismiss")) {
        return { saved: false, canceled: true, filePath: "" };
      }
      throw err;
    }
  }

  // 3. Modern Browser File System Access API
  if (typeof window !== "undefined" && typeof window.showSaveFilePicker === "function") {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: safeName,
        types: [
          {
            description: "Excel Workbook (*.xlsx)",
            accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return { saved: true, canceled: false, filePath: handle.name || safeName };
    } catch (err) {
      if (err?.name === "AbortError") {
        return { saved: false, canceled: true, filePath: "" };
      }
    }
  }

  // 4. Fallback standar browser
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return { saved: true, canceled: false, filePath: safeName };
}

export function triggerUint8Download(uint8Bytes, fileName) {
  saveBytesWithPicker(uint8Bytes, fileName).catch(err => {
    console.error("[xlsxBuilder] saveBytesWithPicker error:", err);
  });
}
