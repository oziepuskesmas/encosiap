/**
 * dataCleanerService.js
 * Mesin pembersihan, pemetaan kolom, normalisasi standar ASIK, validasi klinis,
 * dan pemisahan otomatis per kategori usia untuk fitur "Rapihkan Data".
 */

import { sanitizeDate, sanitizeGender, sanitizeName } from "./aiService.js";
import { ASIK_JOBS_UMUM, TEMPLATE_SCHEMAS } from "./xlsxBuilder.js";

// Semua target field yang dapat dipetakan dari Excel mentah
export const CLEANER_FIELDS = [
  { key: "NIK", label: "NIK (16 digit)", group: "Identitas", required: true },
  { key: "NAMA LENGKAP", label: "Nama Lengkap", group: "Identitas", required: true },
  { key: "TANGGAL LAHIR", label: "Tanggal Lahir", group: "Identitas" },
  { key: "JENIS KELAMIN", label: "Jenis Kelamin", group: "Identitas" },
  { key: "NO WHATSAPP AKTIF", label: "No. WhatsApp", group: "Identitas" },
  { key: "STATUS PERNIKAHAN", label: "Status Pernikahan", group: "Identitas" },
  { key: "PENYANDANG DISABILITAS", label: "Penyandang Disabilitas", group: "Identitas" },
  { key: "PEKERJAAN", label: "Pekerjaan", group: "Identitas" },
  { key: "PROVINSI", label: "Provinsi", group: "Domisili" },
  { key: "KAB/KOTA", label: "Kab/Kota", group: "Domisili" },
  { key: "KECAMATAN", label: "Kecamatan", group: "Domisili" },
  { key: "KELURAHAN", label: "Kelurahan / Desa", group: "Domisili" },
  { key: "DETAIL ALAMAT DOMISILI", label: "Detail Alamat", group: "Domisili" },
  { key: "SEKOLAH", label: "Nama Sekolah", group: "Sekolah" },
  { key: "KELAS", label: "Kelas", group: "Sekolah" },
  { key: "NIK WALI", label: "NIK Wali", group: "Data Wali" },
  { key: "NAMA LENGKAP WALI", label: "Nama Wali", group: "Data Wali" },
  { key: "TANGGAL LAHIR WALI", label: "Tgl Lahir Wali", group: "Data Wali" },
  { key: "JENIS KELAMIN WALI", label: "JK Wali", group: "Data Wali" },
  { key: "NO WHATSAPP WALI", label: "No WA Wali", group: "Data Wali" },
  { key: "BERAT LAHIR", label: "Berat Lahir (g)", group: "Klinis" },
  { key: "BB", label: "Berat Badan (kg)", group: "Klinis" },
  { key: "TB", label: "Tinggi Badan (cm)", group: "Klinis" },
  { key: "LP", label: "Lingkar Perut (cm)", group: "Klinis" },
  { key: "TD SISTOLIK", label: "TD Sistolik", group: "Klinis" },
  { key: "TD DIASTOLIK", label: "TD Diastolik", group: "Klinis" },
  { key: "GULA DARAH", label: "Gula Darah (GDS)", group: "Klinis" },
  { key: "HB", label: "Hemoglobin (HB)", group: "Klinis" },
  { key: "MEROKOK", label: "Merokok", group: "Klinis" },
  { key: "TELINGA", label: "Telinga", group: "Indera & Gigi" },
  { key: "MATA", label: "Mata", group: "Indera & Gigi" },
  { key: "GIGI", label: "Gigi", group: "Indera & Gigi" },
  { key: "KATARAK", label: "Katarak", group: "Indera & Gigi" },
  { key: "HAMIL", label: "Hamil (P)", group: "Khusus" },
  { key: "MENSTRUASI", label: "Menstruasi (P)", group: "Khusus" },
  { key: "KARIES", label: "Karies", group: "Khusus" },
  { key: "KACAMATA", label: "Kacamata", group: "Khusus" },
  { key: "KEBUGARAN", label: "Kebugaran", group: "Khusus" },
  { key: "KREATININ", label: "Kreatinin", group: "Lab >=40" },
  { key: "UREUM", label: "Ureum", group: "Lab >=40" },
  { key: "e-LFG", label: "e-LFG", group: "Lab >=40" },
  { key: "KOLESTEROL TOTAL", label: "Kolesterol Total", group: "Lab >=40" },
  { key: "HDL", label: "HDL", group: "Lab >=40" },
  { key: "LDL", label: "LDL", group: "Lab >=40" },
  { key: "TRIGLISERIDA", label: "Trigliserida", group: "Lab >=40" },
  { key: "ALBUMIN URIN", label: "Albumin Urin", group: "Lab >=40" },
  { key: "KREATININ URIN", label: "Kreatinin Urin", group: "Lab >=40" }
];

// Kamus sinonim header -> key standar (exact normalized key tanpa spasi/simbol)
const HEADER_SYNONYMS = {
  // Identitas
  nik: "NIK", nonik: "NIK", noktp: "NIK", ktp: "NIK", nikpasien: "NIK", nomoridentitas: "NIK", nomornik: "NIK", nikpeserta: "NIK",
  nama: "NAMA LENGKAP", namalengkap: "NAMA LENGKAP", namapasien: "NAMA LENGKAP", namapeserta: "NAMA LENGKAP", namasiswa: "NAMA LENGKAP", namawarga: "NAMA LENGKAP", name: "NAMA LENGKAP", fullname: "NAMA LENGKAP",
  tanggallahir: "TANGGAL LAHIR", tgllahir: "TANGGAL LAHIR", tgllhr: "TANGGAL LAHIR", tanggallhr: "TANGGAL LAHIR", ttl: "TANGGAL LAHIR", dob: "TANGGAL LAHIR", birthdate: "TANGGAL LAHIR", dateofbirth: "TANGGAL LAHIR", lahir: "TANGGAL LAHIR",
  jeniskelamin: "JENIS KELAMIN", jk: "JENIS KELAMIN", gender: "JENIS KELAMIN", sex: "JENIS KELAMIN", kelamin: "JENIS KELAMIN", lp: null, // disambiguate below
  nowhatsapp: "NO WHATSAPP AKTIF", nowhatsappaktif: "NO WHATSAPP AKTIF", nowa: "NO WHATSAPP AKTIF", nomorwa: "NO WHATSAPP AKTIF", nomorwhatsapp: "NO WHATSAPP AKTIF", nohp: "NO WHATSAPP AKTIF", nomorhp: "NO WHATSAPP AKTIF", hp: "NO WHATSAPP AKTIF", wa: "NO WHATSAPP AKTIF", telp: "NO WHATSAPP AKTIF", notelp: "NO WHATSAPP AKTIF", notelepon: "NO WHATSAPP AKTIF", handphone: "NO WHATSAPP AKTIF",
  statuspernikahan: "STATUS PERNIKAHAN", statusperkawinan: "STATUS PERNIKAHAN", statusnikah: "STATUS PERNIKAHAN", statuskawin: "STATUS PERNIKAHAN", statusmenikah: "STATUS PERNIKAHAN", nikah: "STATUS PERNIKAHAN", maritalstatus: "STATUS PERNIKAHAN",
  penyandangdisabilitas: "PENYANDANG DISABILITAS", disabilitas: "PENYANDANG DISABILITAS", statusdisabilitas: "PENYANDANG DISABILITAS", disability: "PENYANDANG DISABILITAS", hasdisability: "PENYANDANG DISABILITAS",
  pekerjaan: "PEKERJAAN", jenispekerjaan: "PEKERJAAN", job: "PEKERJAAN", profesi: "PEKERJAAN",
  // Domisili
  provinsi: "PROVINSI", propinsi: "PROVINSI", province: "PROVINSI",
  kabkota: "KAB/KOTA", kabupatenkota: "KAB/KOTA", kabupaten: "KAB/KOTA", kota: "KAB/KOTA", kab: "KAB/KOTA", city: "KAB/KOTA",
  kecamatan: "KECAMATAN", kec: "KECAMATAN", district: "KECAMATAN",
  kelurahan: "KELURAHAN", desa: "KELURAHAN", kelurahandesa: "KELURAHAN", desakelurahan: "KELURAHAN", desaataukelurahan: "KELURAHAN", kel: "KELURAHAN", subdistrict: "KELURAHAN",
  alamat: "DETAIL ALAMAT DOMISILI", detailalamat: "DETAIL ALAMAT DOMISILI", detailalamatdomisili: "DETAIL ALAMAT DOMISILI", detaildomisili: "DETAIL ALAMAT DOMISILI", alamatdomisili: "DETAIL ALAMAT DOMISILI", alamatlengkap: "DETAIL ALAMAT DOMISILI", address: "DETAIL ALAMAT DOMISILI", domisili: "DETAIL ALAMAT DOMISILI",
  // Sekolah
  sekolah: "SEKOLAH", namasekolah: "SEKOLAH", asalsekolah: "SEKOLAH", sekolahmadrasah: "SEKOLAH", namamadrasah: "SEKOLAH",
  kelas: "KELAS", tingkat: "KELAS", rombel: "KELAS", jenjang: "KELAS",
  // Wali
  nikwali: "NIK WALI", walinik: "NIK WALI", nikibu: "NIK WALI", nikortu: "NIK WALI", nikorangtua: "NIK WALI",
  namawali: "NAMA LENGKAP WALI", namalengkapwali: "NAMA LENGKAP WALI", walifullname: "NAMA LENGKAP WALI", namaibu: "NAMA LENGKAP WALI", namaortu: "NAMA LENGKAP WALI", namaorangtua: "NAMA LENGKAP WALI",
  tanggallahirwali: "TANGGAL LAHIR WALI", tgllahirwali: "TANGGAL LAHIR WALI", walibirthdate: "TANGGAL LAHIR WALI",
  jeniskelaminwali: "JENIS KELAMIN WALI", jkwali: "JENIS KELAMIN WALI", waligender: "JENIS KELAMIN WALI",
  nowhatsappwali: "NO WHATSAPP WALI", nowawali: "NO WHATSAPP WALI", nohpwali: "NO WHATSAPP WALI", waliphonenumber: "NO WHATSAPP WALI",
  // Klinis
  beratlahir: "BERAT LAHIR", bbl: "BERAT LAHIR", beratbadanlahir: "BERAT LAHIR",
  bb: "BB", beratbadan: "BB", beratbadankg: "BB", bbkg: "BB", berat: "BB",
  tb: "TB", tinggibadan: "TB", tinggibadancm: "TB", tbcm: "TB", tinggi: "TB", pb: "TB", panjangbadan: "TB",
  lingkarperut: "LP", lingkarperutcm: "LP", lpcm: "LP",
  tdsistolik: "TD SISTOLIK", tekanandarahsistolik: "TD SISTOLIK", tekanandarahsistol: "TD SISTOLIK", sistolik: "TD SISTOLIK", sistol: "TD SISTOLIK", sistole: "TD SISTOLIK", tdsistol: "TD SISTOLIK",
  tddiastolik: "TD DIASTOLIK", tekanandarahdiastolik: "TD DIASTOLIK", tekanandarahdiastol: "TD DIASTOLIK", diastolik: "TD DIASTOLIK", diastol: "TD DIASTOLIK", diastole: "TD DIASTOLIK", tddiastol: "TD DIASTOLIK",
  guladarah: "GULA DARAH", guladarahsewaktu: "GULA DARAH", gds: "GULA DARAH", gd: "GULA DARAH", guladarahmgdl: "GULA DARAH",
  hb: "HB", kadarhb: "HB", hemoglobin: "HB", kadarhemoglobin: "HB", hasilpemeriksaanhemoglobin: "HB", hbgdl: "HB",
  merokok: "MEROKOK", statusmerokok: "MEROKOK", perilakumerokok: "MEROKOK", riwayatmerokok: "MEROKOK", rokok: "MEROKOK",
  telinga: "TELINGA", pemeriksaantelinga: "TELINGA", serumentelinga: "TELINGA",
  mata: "MATA", pemeriksaanmata: "MATA", visus: "MATA",
  gigi: "GIGI", pemeriksaangigi: "GIGI",
  katarak: "KATARAK", pupil: "KATARAK",
  hamil: "HAMIL", sedanghamil: "HAMIL", statushamil: "HAMIL", kehamilan: "HAMIL",
  menstruasi: "MENSTRUASI", haid: "MENSTRUASI",
  karies: "KARIES", caries: "KARIES", kariesgigi: "KARIES",
  kacamata: "KACAMATA", pakaikacamata: "KACAMATA",
  kebugaran: "KEBUGARAN", teskebugaran: "KEBUGARAN", hasilkebugaran: "KEBUGARAN",
  kreatinin: "KREATININ", nilaikreatinin: "KREATININ", hasilpemeriksaankreatinin: "KREATININ",
  ureum: "UREUM", nilaiureum: "UREUM", hasilpemeriksaanureum: "UREUM",
  elfg: "e-LFG", egfr: "e-LFG", ckdepi: "e-LFG", ckd: "e-LFG",
  kolesterol: "KOLESTEROL TOTAL", kolesteroltotal: "KOLESTEROL TOTAL",
  hdl: "HDL", ldl: "LDL",
  trigliserida: "TRIGLISERIDA", tg: "TRIGLISERIDA",
  albuminurin: "ALBUMIN URIN", konsentrasialbuminurin: "ALBUMIN URIN",
  kreatininurin: "KREATININ URIN", konsentrasikreatininurin: "KREATININ URIN"
};

function normHeaderKey(h) {
  return String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Deteksi baris header (melewati kop/judul di baris atas) dan petakan indeks kolom ke CLEANER_FIELDS.
 */
export function detectHeaderRowAndMapping(raw2DRows = []) {
  if (!Array.isArray(raw2DRows) || !raw2DRows.length) {
    return { headerRowIndex: 0, headers: [], mapping: {}, score: 0, hasSchoolCols: false };
  }

  let bestRowIdx = 0;
  let bestScore = -1;
  let bestMapping = {};
  let bestHeaders = [];

  const maxScan = Math.min(raw2DRows.length, 12);
  for (let r = 0; r < maxScan; r++) {
    const row = raw2DRows[r];
    if (!Array.isArray(row)) continue;
    const mapping = {};
    const usedCols = new Set();
    let score = 0;

    row.forEach((cell, colIdx) => {
      const rawH = String(cell ?? "").trim();
      const ck = normHeaderKey(rawH);
      if (!ck) return;

      // Disambiguasi "LP" vs "L/P" (Jenis Kelamin vs Lingkar Perut)
      if (ck === "lp") {
        const isSlashLP = /l\s*\/\s*p/i.test(rawH);
        const target = isSlashLP ? "JENIS KELAMIN" : "LP";
        if (mapping[target] === undefined) {
          mapping[target] = colIdx;
          usedCols.add(colIdx);
          score += isSlashLP ? 3 : 2;
        }
        return;
      }

      const exactTarget = HEADER_SYNONYMS[ck];
      if (exactTarget && mapping[exactTarget] === undefined) {
        mapping[exactTarget] = colIdx;
        usedCols.add(colIdx);
        score += (exactTarget === "NIK" || exactTarget === "NAMA LENGKAP") ? 5 : 2;
        return;
      }

      // Fuzzy contains fallback untuk header panjang (mis. "Berat Badan (Kg)", "Tanggal Lahir Peserta")
      const lower = rawH.toLowerCase();
      const fuzzyChecks = [
        [/\bnik\b.*wali|wali.*\bnik\b/, "NIK WALI"],
        [/nama.*wali|wali.*nama/, "NAMA LENGKAP WALI"],
        [/tgl.*wali|tanggal.*wali/, "TANGGAL LAHIR WALI"],
        [/(jk|kelamin).*wali|wali.*(jk|kelamin)/, "JENIS KELAMIN WALI"],
        [/(wa|hp|telp).*wali|wali.*(wa|hp|telp)/, "NO WHATSAPP WALI"],
        [/\bnik\b|no\.?\s*ktp/, "NIK"],
        [/nama\s*(lengkap|pasien|peserta|siswa|warga)?$/, "NAMA LENGKAP"],
        [/t(gl|anggal)\s*lahir|birth\s*date/, "TANGGAL LAHIR"],
        [/jenis\s*kelamin|\bj\.?\s*k\.?\b|gender/, "JENIS KELAMIN"],
        [/whatsapp|no\.?\s*(wa|hp|telp)/, "NO WHATSAPP AKTIF"],
        [/status\s*(per)?(nikah|kawin)/, "STATUS PERNIKAHAN"],
        [/disabilit/, "PENYANDANG DISABILITAS"],
        [/pekerjaan/, "PEKERJAAN"],
        [/provinsi|propinsi/, "PROVINSI"],
        [/kab(\.|upaten)?(\s*\/\s*kota)?|\bkota\b/, "KAB/KOTA"],
        [/kecamatan|\bkec\.?\b/, "KECAMATAN"],
        [/kelurahan|desa/, "KELURAHAN"],
        [/alamat|domisili/, "DETAIL ALAMAT DOMISILI"],
        [/sekolah|madrasah/, "SEKOLAH"],
        [/kelas|rombel/, "KELAS"],
        [/berat\s*lahir/, "BERAT LAHIR"],
        [/berat\s*badan|\bbb\b/, "BB"],
        [/tinggi\s*badan|panjang\s*badan|\btb\b/, "TB"],
        [/lingkar\s*perut/, "LP"],
        [/sistol/, "TD SISTOLIK"],
        [/diastol/, "TD DIASTOLIK"],
        [/gula\s*darah|\bgds\b/, "GULA DARAH"],
        [/hemoglobin|\bhb\b/, "HB"],
        [/merokok|rokok/, "MEROKOK"],
        [/telinga|pendengaran/, "TELINGA"],
        [/mata|visus|penglihatan/, "MATA"],
        [/karies/, "KARIES"],
        [/gigi/, "GIGI"],
        [/katarak/, "KATARAK"],
        [/hamil/, "HAMIL"],
        [/menstruasi|haid/, "MENSTRUASI"],
        [/kacamata/, "KACAMATA"],
        [/kebugaran/, "KEBUGARAN"],
        [/kreatinin\s*urin/, "KREATININ URIN"],
        [/albumin\s*urin/, "ALBUMIN URIN"],
        [/kreatinin/, "KREATININ"],
        [/ureum/, "UREUM"],
        [/e-?lfg|egfr|ckd/, "e-LFG"],
        [/kolesterol/, "KOLESTEROL TOTAL"],
        [/\bhdl\b/, "HDL"],
        [/\bldl\b/, "LDL"],
        [/trigliserid/, "TRIGLISERIDA"]
      ];
      for (const [rx, fieldKey] of fuzzyChecks) {
        if (rx.test(lower) && mapping[fieldKey] === undefined && !usedCols.has(colIdx)) {
          mapping[fieldKey] = colIdx;
          usedCols.add(colIdx);
          score += 1.5;
          break;
        }
      }
    });

    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
      bestMapping = mapping;
      bestHeaders = row.map((c, idx) => String(c ?? "").trim() || `Kolom ${idx + 1}`);
    }
  }

  return {
    headerRowIndex: bestRowIdx,
    headers: bestHeaders,
    mapping: bestMapping,
    score: bestScore,
    hasSchoolCols: bestMapping.SEKOLAH !== undefined || bestMapping.KELAS !== undefined
  };
}

/**
 * Decode Tanggal Lahir (YYYY-MM-DD) & Jenis Kelamin (Laki-laki / Perempuan) dari 16-digit NIK Indonesia.
 */
export function decodeFromNik(nik16) {
  const clean = String(nik16 ?? "").replace(/\D/g, "");
  if (clean.length !== 16) return { dob: "", gender: "" };

  let day = parseInt(clean.slice(6, 8), 10);
  const month = parseInt(clean.slice(8, 10), 10);
  const yy = parseInt(clean.slice(10, 12), 10);
  if (Number.isNaN(day) || Number.isNaN(month) || Number.isNaN(yy)) return { dob: "", gender: "" };

  let gender = "";
  if (day >= 41 && day <= 71) {
    gender = "Perempuan";
    day -= 40;
  } else if (day >= 1 && day <= 31) {
    gender = "Laki-laki";
  } else {
    return { dob: "", gender: "" };
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return { dob: "", gender };

  const curYear = new Date().getFullYear();
  const curYY = curYear % 100;
  const fullYear = yy > curYY ? 1900 + yy : 2000 + yy;
  const dob = `${fullYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { dob, gender };
}

const ID_MONTHS = {
  jan: "01", januari: "01", january: "01",
  feb: "02", februari: "02", february: "02",
  mar: "03", maret: "03", march: "03",
  apr: "04", april: "04",
  mei: "05", may: "05",
  jun: "06", juni: "06", june: "06",
  jul: "07", juli: "07", july: "07",
  agt: "08", agu: "08", agustus: "08", aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  okt: "10", oktober: "10", oct: "10", october: "10",
  nov: "11", nop: "11", november: "11",
  des: "12", desember: "12", dec: "12", december: "12"
};

export function parseFlexibleDateIso(raw) {
  const s = String(raw ?? "").trim();
  if (!s || s === "-") return "";
  const std = sanitizeDate(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(std)) return std;

  // Format teks Indonesia/Inggris: "12 Mei 1998" atau "12-Mei-1998" atau "Bandung, 12 Mei 1998"
  const mText = s.match(/(\d{1,2})[\s\-\/]+([A-Za-z]+)[\s\-\/,]+(\d{4})/);
  if (mText) {
    const mon = ID_MONTHS[mText[2].toLowerCase()];
    if (mon) {
      const dd = String(parseInt(mText[1], 10)).padStart(2, "0");
      return `${mText[3]}-${mon}-${dd}`;
    }
  }
  // Format "Kota, DD-MM-YYYY" atau "Kota, DD/MM/YYYY" (sering muncul di kolom TTL!)
  const mTtl = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mTtl) {
    const dd = String(parseInt(mTtl[1], 10)).padStart(2, "0");
    const mm = String(parseInt(mTtl[2], 10)).padStart(2, "0");
    return `${mTtl[3]}-${mm}-${dd}`;
  }
  return "";
}

export function calcAgeYears(isoDob, refDate = new Date()) {
  if (!isoDob || !/^\d{4}-\d{2}-\d{2}$/.test(isoDob)) return null;
  const [y, m, d] = isoDob.split("-").map(Number);
  let age = refDate.getFullYear() - y;
  const dm = (refDate.getMonth() + 1) - m;
  if (dm < 0 || (dm === 0 && refDate.getDate() < d)) age--;
  return (age >= 0 && age <= 130) ? age : null;
}

export function classifyAgeBucket(age) {
  if (age === null || age === undefined || Number.isNaN(age)) return "dewasa-18-39";
  if (age <= 6) return "bayi-balita";
  if (age <= 17) return "anak-remaja";
  if (age <= 39) return "dewasa-18-39";
  if (age <= 59) return "dewasa-40-59";
  return "lansia-60plus";
}

export function normalizeAsikJob(rawJob) {
  const raw = String(rawJob ?? "").trim();
  if (!raw || raw === "-") return "Belum/Tidak Bekerja";
  const s = raw.toLowerCase().replace(/\s+/g, " ").trim();

  // Exact match (case-insensitive)
  const exact = ASIK_JOBS_UMUM.find(j => j.toLowerCase() === s);
  if (exact) return exact;

  // Common Indonesian free-text synonyms -> official 49 CKG Umum ASIK job_name
  const rules = [
    [/belum\s*(?:\/\s*)?tidak\s*bekerja|tidak\s*bekerja|belum\s*bekerja|penganggur|balita|bayi|anak/, "Belum/Tidak Bekerja"],
    [/pelajar|siswa|siswi|murid|sekolah/, "Belum/Tidak Bekerja"], // CKG Umum hides Pelajar (hide-pelajar: true)
    [/mahasiswa|mahasiswi|kuliah/, "Mahasiswa"],
    [/\birt\b|rumah\s*tangga|mengurus\s*rumah/, "Ibu Rumah Tangga"],
    [/\bpns\b|\basn\b|\bpppk\b|pegawai\s*negeri|aparatur|pemerintah/, "ASN (Kantor Pemerintah)"],
    [/karyawan\s*swasta|pegawai\s*swasta|\bswasta\b/, "Pegawai Swasta"],
    [/wiraswasta|wirausaha|pekerja\s*mandiri|usaha\s*sendiri|freelance/, "Wirausaha/Pekerja Mandiri"],
    [/pensiun|purnawirawan/, "Pensiunan"],
    [/\btni\b|tentara|angkatan/, "TNI"],
    [/polri|polisi|kepolisian/, "POLRI"],
    [/pejabat|bupati|camat|lurah|kepala\s*desa|kades|dprd|dpr/, "Pejabat Negara / Pejabat Daerah"],
    [/pengusaha|direktur|ceo|owner/, "Pengusaha"],
    [/dokter\s*intern/, "Dokter Internship"],
    [/dokter|dr\./, "Dokter"],
    [/bidan/, "Bidan"],
    [/perawat|ners|suster/, "Perawat"],
    [/apoteker|farmasi/, "Apoteker"],
    [/psikolog/, "Psikolog"],
    [/nakes|tenaga\s*kesehatan|analis\s*kesehatan|gizi|nutrisionis|sanitarian|kesmas/, "Tenaga Kesehatan Lainnya"],
    [/dosen/, "Dosen"],
    [/guru|pengajar|pendidik|ustadz|ustadzah/, "Guru"],
    [/peneliti|riset/, "Peneliti"],
    [/pengacara|advokat/, "Pengacara"],
    [/notaris/, "Notaris"],
    [/hakim|jaksa|peradilan/, "Hakim/Jaksa/Tenaga Peradilan Lainnya"],
    [/akuntan|accounting/, "Akuntan"],
    [/insinyur|engineer/, "Insinyur"],
    [/arsitek/, "Arsitek"],
    [/konsultan/, "Konsultan"],
    [/wartawan|jurnalis/, "Wartawan"],
    [/pedagang|dagang|jualan|warung|toko|sales/, "Pedagang"],
    [/petani|pekebun|tani|kebun|sawah/, "Petani / Pekebun"],
    [/nelayan|perikanan|tambak/, "Nelayan / Perikanan"],
    [/peternak|ternak/, "Peternak"],
    [/tokoh\s*agama|kyai|pendeta|biksu|ulama|imam/, "Tokoh Agama"],
    [/koki|juru\s*masak|chef/, "Juru Masak"],
    [/pelaut|nahkoda|kapal/, "Pelaut"],
    [/sopir|supir|driver|ojek|ojol|gojek|grab/, "Sopir"],
    [/pilot/, "Pilot"],
    [/masinis/, "Masinis"],
    [/atlet|olahragawan/, "Atlet"],
    [/seni|seniman|musisi|artis|desainer/, "Pekerja Seni"],
    [/penjahit|jahit|konveksi|busana/, "Penjahit / Perancang Busana"],
    [/karyawan\s*kantor|admin|administratif|staf|staff|pegawai/, "Karyawan kantor / Pegawai Administratif"],
    [/teknisi|mekanik|montir|bengkel|servis/, "Teknisi / Mekanik"],
    [/buruh|pabrik|operator\s*produksi/, "Pekerja Pabrik / Buruh"],
    [/konstruksi|kuli\s*bangunan|proyek/, "Pekerja Konstruksi"],
    [/tukang|pertukangan|kayu|las|bangunan/, "Pekerja Pertukangan"],
    [/migran|\btki\b|\btkw\b/, "Pekerja Migran"]
  ];
  for (const [rx, jobName] of rules) {
    if (rx.test(s)) return jobName;
  }

  // Partial substring match against official list
  const partial = ASIK_JOBS_UMUM.find(j => j.toLowerCase().includes(s) || s.includes(j.toLowerCase()));
  if (partial) return partial;

  return "Lainnya";
}

export function normalizeAsikMarital(raw, age = null) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s || s === "-") {
    return (age !== null && age < 18) ? "Belum Menikah" : "Menikah";
  }
  if (s === "s" || s.includes("belum") || s.includes("lajang") || s.includes("single") || s.includes("tdk kawin") || s.includes("tidak kawin")) {
    return "Belum Menikah";
  }
  if (s === "w" || s.includes("cerai mati") || s.includes("janda") || s.includes("duda")) {
    return "Cerai Mati";
  }
  if (s === "ls" || s === "d" || s.includes("cerai hidup") || s.includes("cerai")) {
    return "Cerai Hidup";
  }
  if (s === "m" || s.includes("menikah") || s.includes("kawin") || s.includes("nikah")) {
    return "Menikah";
  }
  return (age !== null && age < 18) ? "Belum Menikah" : "Menikah";
}

export function normalizeAsikDisability(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s || s === "-" || s === "0" || s === "false" || s === "tidak" || s.includes("tidak memiliki") || s.includes("non") || s.includes("normal") || s.includes("sehat")) {
    return "Tidak memiliki disabilitas";
  }
  if (s === "1" || s === "true" || s === "ya" || s.includes("memiliki") || s.includes("disabilit") || s.includes("tuna") || s.includes("difabel")) {
    return "Memiliki disabilitas";
  }
  return "Tidak memiliki disabilitas";
}

export function normalizePhoneId(raw, fallback = "") {
  const s = String(raw ?? "").trim();
  if (!s || s === "-") return fallback;
  let digits = s.replace(/\D/g, "");
  if (!digits || digits.length < 7) return fallback;
  if (digits.startsWith("62")) digits = "0" + digits.slice(2);
  else if (digits.startsWith("8")) digits = "0" + digits;
  return digits;
}

const ROMAN_CLASS_MAP = [
  ["XII", 12],
  ["XI", 11],
  ["IX", 9],
  ["VIII", 8],
  ["VII", 7],
  ["VI", 6],
  ["IV", 4],
  ["III", 3],
  ["II", 2],
  ["X", 10],
  ["V", 5],
  ["I", 1]
];

/**
 * Normalisasi variasi penulisan kelas sekolah ("X IPA 1", "XI TKJ 2", "7B", "VIII-A", "4C", "Kls 12 IPS")
 * menjadi format standar ASIK: "Kelas 1" sampai "Kelas 12".
 */
export function normalizeKelasSekolah(rawKelas) {
  const orig = String(rawKelas ?? "").trim();
  if (!orig || orig === "-") return { value: "", level: null, changed: false };

  // 1. Angka di awal (opsional diawali "Kelas"/"Kls"/"Grade"/"Tingkat"), mis: "10 IPA 1", "7B", "Kelas 5", "12-A"
  const leadNum = orig.match(/^\s*(?:kelas|kls\.?|grade|tingkat)?\s*(1[0-2]|[1-9])(?:\b|[a-zA-Z\-_.\s/]|$)/i);
  if (leadNum) {
    const level = parseInt(leadNum[1], 10);
    const value = `Kelas ${level}`;
    return { value, level, changed: orig !== value };
  }

  const upper = orig.toUpperCase();

  // 2. Angka Romawi di awal (mis: "X IPA 1", "XI TKJ 2", "XII IPS 3", "VII-A", "VIII B", "IV", "Kelas X")
  const leadRoman = upper.match(
    /^\s*(?:KELAS|KLS\.?|GRADE|TINGKAT)?\s*(XII|XI|IX|VIII|VII|VI|IV|III|II|X|V|I)(?:\b|[\s\-_./]|$)/
  );
  if (leadRoman) {
    const found = ROMAN_CLASS_MAP.find(([r]) => r === leadRoman[1]);
    if (found) {
      const value = `Kelas ${found[1]}`;
      return { value, level: found[1], changed: orig !== value };
    }
  }

  // 3. Romawi menempel 1 karakter rombel di akhir (mis: "XA", "XIB", "XIIA", "VIIA", "VIIIB", "IXC", "X1")
  const compactRoman = upper.match(
    /^\s*(?:KELAS|KLS\.?)?\s*(XII|XI|IX|VIII|VII|VI|IV|III|II|X|V|I)[A-Z0-9]$/
  );
  if (compactRoman) {
    const found = ROMAN_CLASS_MAP.find(([r]) => r === compactRoman[1]);
    if (found) {
      const value = `Kelas ${found[1]}`;
      return { value, level: found[1], changed: orig !== value };
    }
  }

  // 4. Pola "Kelas <angka/romawi>" di tengah kalimat (mis: "Siswa Kelas X IPA 1", "Rombel Kelas 8B")
  const midNum = orig.match(/\b(?:kelas|kls\.?|tingkat)\s*(1[0-2]|[1-9])(?:\b|[a-zA-Z\-_.])/i);
  if (midNum) {
    const level = parseInt(midNum[1], 10);
    const value = `Kelas ${level}`;
    return { value, level, changed: orig !== value };
  }
  const midRoman = upper.match(/\b(?:KELAS|KLS\.?|TINGKAT)\s*(XII|XI|IX|VIII|VII|VI|IV|III|II|X|V|I)\b/);
  if (midRoman) {
    const found = ROMAN_CLASS_MAP.find(([r]) => r === midRoman[1]);
    if (found) {
      const value = `Kelas ${found[1]}`;
      return { value, level: found[1], changed: orig !== value };
    }
  }

  // 5. Token Romawi terpisah di mana saja (mis: "IPA X 1", "TKJ XI")
  const tokens = upper.split(/[\s\-_/.]+/).filter(Boolean);
  for (const [roman, num] of ROMAN_CLASS_MAP) {
    if (tokens.includes(roman)) {
      const value = `Kelas ${num}`;
      return { value, level: num, changed: orig !== value };
    }
  }

  // 6. Fallback angka 1-12 terpisah di mana saja (mis: "Rombel 5")
  const anyNum = orig.match(/\b(1[0-2]|[1-9])\b/);
  if (anyNum) {
    const level = parseInt(anyNum[1], 10);
    const value = `Kelas ${level}`;
    return { value, level, changed: orig !== value };
  }

  return { value: orig, level: null, changed: false };
}

/**
 * Deteksi jenjang sekolah dari nama sekolah untuk validasi kesesuaian tingkat kelas.
 */
export function detectSchoolJenjang(schoolName) {
  const s = String(schoolName ?? "").trim();
  if (!s) return null;
  if (/\b(sma[ns]?|smk[ns]?|smalb|slta|man\s*\d*|mas\s+\w+|madrasah\s+aliyah)\b/i.test(s)) {
    return { label: "SMA/SMK/MA", min: 10, max: 12 };
  }
  if (/\b(smp[ns]?|smplb|sltp|mts[ns]?|madrasah\s+tsanawiyah)\b/i.test(s)) {
    return { label: "SMP/MTs", min: 7, max: 9 };
  }
  if (/\b(sd[ns]?|sdi|sdit|sdlb|min\s*\d+|mis\s+\w+|madrasah\s+ibtidaiyah)\b/i.test(s)) {
    return { label: "SD/MI", min: 1, max: 6 };
  }
  return null;
}

function normalizeYesNo(raw, defaultVal = "") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s || s === "-") return defaultVal;
  if (s === "ya" || s === "y" || s === "iya" || s === "1" || s === "true" || s.includes("aktif")) return "Ya";
  if (s === "tidak" || s === "t" || s === "tdk" || s === "0" || s === "false" || s === "no") return "Tidak";
  return defaultVal;
}

function parseNumOrEmpty(raw) {
  const s = String(raw ?? "").trim().replace(",", ".");
  if (!s || s === "-") return "";
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return "";
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 ? n : "";
}

function normalizeChoiceDropdown(field, raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s || s === "-") return "";
  if (field === "TELINGA") return s.includes("ganggu") || s.includes("serumen") || s.includes("infeksi") ? "Gangguan" : "Normal";
  if (field === "MATA") {
    if (s.includes("buta")) return "Buta";
    if (s.includes("berat")) return "Gangguan penglihatan berat";
    if (s.includes("sedang")) return "Gangguan penglihatan sedang";
    if (s.includes("ringan")) return "Gangguan penglihatan ringan";
    return "Normal";
  }
  if (field === "GIGI") {
    if (s.includes("cabut") || s.includes("hilang")) return "Cabut";
    if (s.includes("lubang") || s.includes("karies")) return "Lubang";
    return "Normal";
  }
  if (field === "KATARAK") return s.includes("curiga") || s.includes("katarak") || s === "ya" ? "Curiga Katarak" : "Normal";
  if (field === "KARIES") {
    if (s.includes(">3") || Number(s) > 3) return ">3";
    if (["1", "2", "3"].includes(s)) return s;
    return "Tidak ada";
  }
  if (field === "KEBUGARAN") {
    if (s.includes("baik sekali")) return "Baik Sekali";
    if (s.includes("kurang sekali")) return "Kurang Sekali";
    if (s.includes("kurang")) return "Kurang";
    if (s.includes("cukup")) return "Cukup";
    return "Baik";
  }
  return "";
}

/**
 * Proses 1 atau banyak dataset file Excel mentah -> bersihkan, normalisasi, deteksi anomali,
 * pisahkan per kategori usia (atau CKG Sekolah), dan kumpulkan data bermasalah.
 */
export function cleanAndSplitDatasets(fileDatasets = [], options = {}) {
  const {
    mode = "UMUM", // "UMUM" | "SEKOLAH"
    mapping = {}, // { fieldKey: colIndex }
    headerRowIndex = 0,
    defaults = {}, // { provinsi, kabKota, kecamatan, kelurahan, alamat, wa, sekolah, kelas }
    autoFixMeterToCm = true,
    dedupeNik = true
  } = options;

  const isSekolah = mode === "SEKOLAH";
  const seenNiks = new Map(); // nik -> { sourceFile, sourceRow }

  const buckets = isSekolah
    ? { sekolah: [] }
    : {
        "bayi-balita": [],
        "anak-remaja": [],
        "dewasa-18-39": [],
        "dewasa-40-59": [],
        "lansia-60plus": []
      };

  const warnCellsByBucket = {};
  for (const bk of Object.keys(buckets)) warnCellsByBucket[bk] = new Set();

  const errorRows = [];
  const clinicalWarnings = [];
  let totalRawRows = 0;
  let autoDecodedDobCount = 0;
  let autoDecodedGenderCount = 0;
  let autoConvertedMeterCount = 0;
  let autoNormalizedKelasCount = 0;
  let duplicateNikCount = 0;

  for (const ds of fileDatasets) {
    const rows2D = ds.raw2DRows || [];
    const fileName = ds.fileName || "Excel";
    const startRow = (typeof ds.headerRowIndex === "number" ? ds.headerRowIndex : headerRowIndex) + 1;
    const activeMap = ds.mapping || mapping;

    const getCell = (row, fieldKey) => {
      const idx = activeMap[fieldKey];
      if (idx === undefined || idx === null || idx < 0) return "";
      const v = row[idx];
      return v === null || v === undefined ? "" : String(v).trim();
    };

    for (let r = startRow; r < rows2D.length; r++) {
      const row = rows2D[r];
      if (!Array.isArray(row) || row.every(c => c === "" || c === null || c === undefined)) continue;

      const rawNik = getCell(row, "NIK");
      const rawNama = getCell(row, "NAMA LENGKAP");
      const rawDob = getCell(row, "TANGGAL LAHIR");
      const rawGender = getCell(row, "JENIS KELAMIN");
      const rawWa = getCell(row, "NO WHATSAPP AKTIF");
      const rawAlamat = getCell(row, "DETAIL ALAMAT DOMISILI");

      // Lewati baris placeholder template lama
      if (/^contoh\s*nama$/i.test(rawNama)) continue;
      if (!rawNik && !rawNama) continue;

      totalRawRows++;
      const excelRowNum = r + 1;
      const reasons = [];

      // 1. Validasi NIK
      const isScientific = /e\+/i.test(rawNik);
      const cleanNik = rawNik.replace(/\D/g, "");
      if (isScientific) {
        reasons.push("NIK rusak karena format angka ilmiah Excel (E+)");
      } else if (!cleanNik) {
        if (!isSekolah) reasons.push("NIK kosong");
      } else if (cleanNik.length !== 16) {
        reasons.push(`NIK harus 16 digit (terbaca ${cleanNik.length} digit)`);
      }

      // Cek duplikat NIK lintas file
      if (dedupeNik && cleanNik.length === 16) {
        if (seenNiks.has(cleanNik)) {
          const first = seenNiks.get(cleanNik);
          duplicateNikCount++;
          reasons.push(`Duplikat NIK (sudah ada di ${first.sourceFile} baris ${first.sourceRow})`);
        }
      }

      // 2. Validasi Nama
      const cleanNama = sanitizeName(rawNama);
      if (!cleanNama || cleanNama.length < 2) {
        reasons.push("Nama lengkap kosong atau kurang dari 2 huruf");
      }

      // 3. Tanggal Lahir & Jenis Kelamin (+ Auto-Decode dari NIK 16 digit!)
      const nikDecoded = cleanNik.length === 16 ? decodeFromNik(cleanNik) : { dob: "", gender: "" };

      let cleanDob = parseFlexibleDateIso(rawDob);
      if (!cleanDob && nikDecoded.dob) {
        cleanDob = nikDecoded.dob;
        autoDecodedDobCount++;
      }
      if (!cleanDob) {
        reasons.push("Tanggal lahir kosong / format tidak dikenali");
      }

      const gShort = sanitizeGender(rawGender);
      let cleanGender = gShort === "L" ? "Laki-laki" : gShort === "P" ? "Perempuan" : "";
      if (!cleanGender && nikDecoded.gender) {
        cleanGender = nikDecoded.gender;
        autoDecodedGenderCount++;
      }
      if (!cleanGender) {
        reasons.push("Jenis kelamin kosong / tidak valid");
      }

      // Jika ada error identitas fatal -> masukkan ke Error Report
      if (reasons.length > 0) {
        errorRows.push({
          sourceFile: fileName,
          sourceRow: excelRowNum,
          reasons,
          rawNik,
          rawNama,
          rawDob,
          rawGender,
          rawWa,
          rawAlamat
        });
        continue;
      }

      if (cleanNik.length === 16) {
        seenNiks.set(cleanNik, { sourceFile: fileName, sourceRow: excelRowNum });
      }

      const age = calcAgeYears(cleanDob);
      const bucketKey = isSekolah ? "sekolah" : classifyAgeBucket(age);
      const isFemale = cleanGender === "Perempuan";

      // 4. Normalisasi Identitas & Domisili (pakai Default Massal jika kosong)
      const cleanWa = normalizePhoneId(rawWa, normalizePhoneId(defaults.wa, "081225566666"));
      const cleanMarital = normalizeAsikMarital(getCell(row, "STATUS PERNIKAHAN"), age);
      const cleanDisabilitas = normalizeAsikDisability(getCell(row, "PENYANDANG DISABILITAS"));
      const cleanPekerjaan = normalizeAsikJob(getCell(row, "PEKERJAAN"));

      const cleanProv = getCell(row, "PROVINSI") || (defaults.provinsi || "").trim();
      const cleanKab = getCell(row, "KAB/KOTA") || (defaults.kabKota || "").trim();
      const cleanKec = getCell(row, "KECAMATAN") || (defaults.kecamatan || "").trim();
      const cleanKel = getCell(row, "KELURAHAN") || (defaults.kelurahan || "").trim();
      const cleanAlamat = (rawAlamat || (defaults.alamat || "").trim()).slice(0, 60);

      // Data Wali — abaikan jika NIK wali sama dengan NIK pasien sendiri atau nama wali kosong/"-"
      const rawWaliNikClean = getCell(row, "NIK WALI").replace(/\D/g, "");
      const rawWaliNamaCell = getCell(row, "NAMA LENGKAP WALI").trim();
      const rawWaliNamaClean = rawWaliNamaCell === "-" ? "" : sanitizeName(rawWaliNamaCell);
      const hasValidWali =
        rawWaliNikClean.length === 16 &&
        rawWaliNikClean !== cleanNik &&
        rawWaliNamaClean.replace(/[^a-zA-Z]/g, "").length >= 2;
      const waliDecoded = hasValidWali ? decodeFromNik(rawWaliNikClean) : { dob: "", gender: "" };
      const cleanWaliNik = hasValidWali ? rawWaliNikClean : "";
      const cleanWaliNama = hasValidWali ? rawWaliNamaClean : "";
      const cleanWaliDob = hasValidWali ? (parseFlexibleDateIso(getCell(row, "TANGGAL LAHIR WALI")) || waliDecoded.dob) : "";
      const gWali = hasValidWali ? sanitizeGender(getCell(row, "JENIS KELAMIN WALI")) : "";
      const cleanWaliGender = hasValidWali
        ? (gWali === "L" ? "Laki-laki" : gWali === "P" ? "Perempuan" : waliDecoded.gender)
        : "";
      const cleanWaliWa = hasValidWali ? normalizePhoneId(getCell(row, "NO WHATSAPP WALI"), "") : "";

      // 5. Normalisasi & Validasi Klinis
      let bb = parseNumOrEmpty(getCell(row, "BB"));
      let tb = parseNumOrEmpty(getCell(row, "TB"));
      const lp = parseNumOrEmpty(getCell(row, "LP"));
      const tdSist = parseNumOrEmpty(getCell(row, "TD SISTOLIK"));
      const tdDiast = parseNumOrEmpty(getCell(row, "TD DIASTOLIK"));
      const gds = parseNumOrEmpty(getCell(row, "GULA DARAH"));
      const hb = parseNumOrEmpty(getCell(row, "HB"));
      const beratLahir = parseNumOrEmpty(getCell(row, "BERAT LAHIR"));

      const rowWarns = [];
      // Normalisasi kolom Sekolah & Kelas (mis. "X IPA 1" -> "Kelas 10")
      const cleanSekolah = getCell(row, "SEKOLAH") || (defaults.sekolah || "").trim();
      const rawKelasInput = getCell(row, "KELAS") || (defaults.kelas || "").trim();
      const kelasNorm = normalizeKelasSekolah(rawKelasInput);
      const cleanKelas = kelasNorm.value;
      if (isSekolah && kelasNorm.changed && kelasNorm.level !== null) {
        autoNormalizedKelasCount++;
      }
      if (isSekolah && rawKelasInput) {
        if (kelasNorm.level === null) {
          rowWarns.push({
            col: "KELAS",
            val: rawKelasInput,
            msg: `Format kelas "${rawKelasInput}" tidak dikenali (seharusnya Kelas 1–12)`
          });
        } else {
          const jenjang = detectSchoolJenjang(cleanSekolah);
          if (jenjang && (kelasNorm.level < jenjang.min || kelasNorm.level > jenjang.max)) {
            rowWarns.push({
              col: "KELAS",
              val: cleanKelas,
              msg: `${cleanKelas} di luar rentang jenjang ${jenjang.label} (Kelas ${jenjang.min}–${jenjang.max})`
            });
          }
        }
      }

      // Auto-konversi TB meter -> cm (mis. 1.65 -> 165) jika diaktifkan
      if (tb !== "" && tb > 0.3 && tb < 2.5) {
        if (autoFixMeterToCm) {
          const origTb = tb;
          tb = Math.round(tb * 100);
          autoConvertedMeterCount++;
          rowWarns.push({ col: "TB", val: `${origTb} → ${tb}`, msg: `TB ${origTb} m dikonversi otomatis → ${tb} cm` });
        } else {
          rowWarns.push({ col: "TB", val: String(tb), msg: `TB=${tb} terlalu kecil (mungkin satuan meter?)` });
        }
      } else if (tb !== "" && (tb < 35 || tb > 230)) {
        rowWarns.push({ col: "TB", val: String(tb), msg: `TB=${tb} cm di luar rentang wajar (35–230)` });
      }
      if (bb !== "" && (bb < 1.5 || bb > 250)) {
        rowWarns.push({ col: "BB", val: String(bb), msg: `BB=${bb} kg di luar rentang wajar (1.5–250)` });
      }
      if (tdSist !== "" && (tdSist < 50 || tdSist > 260)) {
        rowWarns.push({ col: "TD SISTOLIK", val: String(tdSist), msg: `TD Sistolik=${tdSist} tidak wajar` });
      }
      if (tdDiast !== "" && (tdDiast < 30 || tdDiast > 160)) {
        rowWarns.push({ col: "TD DIASTOLIK", val: String(tdDiast), msg: `TD Diastolik=${tdDiast} tidak wajar` });
      }
      if (gds !== "" && (gds < 30 || gds > 600)) {
        rowWarns.push({ col: "GULA DARAH", val: String(gds), msg: `GDS=${gds} mg/dL tidak wajar` });
      }
      if (hb !== "" && (hb < 3 || hb > 25)) {
        rowWarns.push({ col: "HB", val: String(hb), msg: `HB=${hb} g/dL tidak wajar` });
      }

      // Susun record sesuai semua kolom template
      const record = {
        NIK: cleanNik,
        "NAMA LENGKAP": cleanNama,
        SEKOLAH: cleanSekolah,
        KELAS: cleanKelas,
        "TANGGAL LAHIR": cleanDob,
        "JENIS KELAMIN": cleanGender,
        "NO WHATSAPP AKTIF": cleanWa,
        "STATUS PERNIKAHAN": cleanMarital,
        "PENYANDANG DISABILITAS": cleanDisabilitas,
        PEKERJAAN: cleanPekerjaan,
        PROVINSI: cleanProv,
        "KAB/KOTA": cleanKab,
        KECAMATAN: cleanKec,
        KELURAHAN: cleanKel,
        "DETAIL ALAMAT DOMISILI": cleanAlamat,
        "NIK WALI": cleanWaliNik.length === 16 ? cleanWaliNik : "",
        "NAMA LENGKAP WALI": cleanWaliNama,
        "TANGGAL LAHIR WALI": cleanWaliDob,
        "JENIS KELAMIN WALI": cleanWaliGender,
        "NO WHATSAPP WALI": cleanWaliWa,
        "BERAT LAHIR": beratLahir,
        BB: bb,
        TB: tb,
        LP: lp,
        "TD SISTOLIK": tdSist,
        "TD DIASTOLIK": tdDiast,
        "GULA DARAH": gds,
        HB: hb,
        MEROKOK: normalizeYesNo(getCell(row, "MEROKOK"), ""),
        TELINGA: normalizeChoiceDropdown("TELINGA", getCell(row, "TELINGA")),
        MATA: normalizeChoiceDropdown("MATA", getCell(row, "MATA")),
        GIGI: normalizeChoiceDropdown("GIGI", getCell(row, "GIGI")),
        KATARAK: normalizeChoiceDropdown("KATARAK", getCell(row, "KATARAK")),
        HAMIL: isFemale ? normalizeYesNo(getCell(row, "HAMIL"), "") : "",
        MENSTRUASI: isFemale ? normalizeYesNo(getCell(row, "MENSTRUASI"), "") : "",
        KARIES: normalizeChoiceDropdown("KARIES", getCell(row, "KARIES")),
        KACAMATA: normalizeYesNo(getCell(row, "KACAMATA"), ""),
        KEBUGARAN: normalizeChoiceDropdown("KEBUGARAN", getCell(row, "KEBUGARAN")),
        KREATININ: parseNumOrEmpty(getCell(row, "KREATININ")),
        UREUM: parseNumOrEmpty(getCell(row, "UREUM")),
        "e-LFG": parseNumOrEmpty(getCell(row, "e-LFG")),
        "KOLESTEROL TOTAL": parseNumOrEmpty(getCell(row, "KOLESTEROL TOTAL")),
        HDL: parseNumOrEmpty(getCell(row, "HDL")),
        LDL: parseNumOrEmpty(getCell(row, "LDL")),
        TRIGLISERIDA: parseNumOrEmpty(getCell(row, "TRIGLISERIDA")),
        "ALBUMIN URIN": parseNumOrEmpty(getCell(row, "ALBUMIN URIN")),
        "KREATININ URIN": parseNumOrEmpty(getCell(row, "KREATININ URIN")),
        _age: age,
        _sourceFile: fileName,
        _sourceRow: excelRowNum
      };

      const targetIdx = buckets[bucketKey].length;
      buckets[bucketKey].push(record);

      if (rowWarns.length > 0) {
        const schemaCols = TEMPLATE_SCHEMAS[bucketKey].columns;
        for (const w of rowWarns) {
          const ci = schemaCols.indexOf(w.col);
          if (ci !== -1) warnCellsByBucket[bucketKey].add(`${targetIdx}:${ci}`);
          clinicalWarnings.push({
            bucket: bucketKey,
            nama: cleanNama,
            nik: cleanNik,
            sourceFile: fileName,
            sourceRow: excelRowNum,
            col: w.col,
            val: w.val ?? "",
            msg: w.msg
          });
        }
      }
    }
  }

  const totalValid = Object.values(buckets).reduce((a, arr) => a + arr.length, 0);

  return {
    mode,
    buckets,
    warnCellsByBucket,
    errorRows,
    clinicalWarnings,
    stats: {
      totalRawRows,
      totalValid,
      totalErrors: errorRows.length,
      duplicateNikCount,
      autoDecodedDobCount,
      autoDecodedGenderCount,
      autoConvertedMeterCount,
      autoNormalizedKelasCount,
      clinicalWarningCount: clinicalWarnings.length
    }
  };
}

/**
 * Konversi array record hasil rapihan menjadi format objek pasien siap jalan
 * untuk dikirim langsung ke tab One-Stop CKG (daftar-layani) atau Pendaftaran.
 */
export function recordsToBotPatients(records = [], category = "UMUM") {
  const cat = String(category || "UMUM").toUpperCase();
  return records.map(rec => ({
    nik: rec.NIK || "",
    nama: rec["NAMA LENGKAP"] || "",
    category: cat,
    sekolah: rec.SEKOLAH || "",
    kelas: rec.KELAS || "",
    tanggal_lahir: rec["TANGGAL LAHIR"] || "",
    tanggallahir: rec["TANGGAL LAHIR"] || "",
    jenis_kelamin: rec["JENIS KELAMIN"] || "",
    jeniskelamin: rec["JENIS KELAMIN"] === "Perempuan" ? "P" : "L",
    wa: rec["NO WHATSAPP AKTIF"] || "081225566666",
    nowhatsapp: rec["NO WHATSAPP AKTIF"] || "081225566666",
    status_pernikahan: rec["STATUS PERNIKAHAN"] || "",
    statuspernikahan: rec["STATUS PERNIKAHAN"] || "",
    statusperkawinan: rec["STATUS PERNIKAHAN"] || "",
    disabilitas: rec["PENYANDANG DISABILITAS"] || "Tidak memiliki disabilitas",
    has_disability: rec["PENYANDANG DISABILITAS"] || "Tidak memiliki disabilitas",
    pekerjaan: rec.PEKERJAAN || "Belum/Tidak Bekerja",
    provinsi: rec.PROVINSI || "",
    kab_kota: rec["KAB/KOTA"] || "",
    kabkota: rec["KAB/KOTA"] || "",
    kecamatan: rec.KECAMATAN || "",
    kelurahan: rec.KELURAHAN || "",
    alamat: rec["DETAIL ALAMAT DOMISILI"] || "",
    detailalamat: rec["DETAIL ALAMAT DOMISILI"] || "",
    wali_nik: rec["NIK WALI"] || "",
    wali_fullname: rec["NAMA LENGKAP WALI"] || "",
    wali_birth_date: rec["TANGGAL LAHIR WALI"] || "",
    wali_gender: rec["JENIS KELAMIN WALI"] || "",
    wali_phone_number: rec["NO WHATSAPP WALI"] || "",
    bb: rec.BB !== "" ? String(rec.BB) : "",
    tb: rec.TB !== "" ? String(rec.TB) : "",
    lp: rec.LP !== "" ? String(rec.LP) : "",
    td_sistolik: rec["TD SISTOLIK"] !== "" ? String(rec["TD SISTOLIK"]) : "",
    td_diastolik: rec["TD DIASTOLIK"] !== "" ? String(rec["TD DIASTOLIK"]) : "",
    gula_darah: rec["GULA DARAH"] !== "" ? String(rec["GULA DARAH"]) : "",
    hb: rec.HB !== "" ? String(rec.HB) : "",
    merokok: rec.MEROKOK || "",
    telinga: rec.TELINGA || "",
    mata: rec.MATA || "",
    gigi: rec.GIGI || "",
    katarak: rec.KATARAK || "",
    hamil: rec.HAMIL || "",
    menstruasi: rec.MENSTRUASI || "",
    karies: rec.KARIES || "",
    kacamata: rec.KACAMATA || "",
    kebugaran: rec.KEBUGARAN || "",
    kreatinin: rec.KREATININ !== "" ? String(rec.KREATININ) : "",
    ureum: rec.UREUM !== "" ? String(rec.UREUM) : "",
    elfg: rec["e-LFG"] !== "" ? String(rec["e-LFG"]) : "",
    kolesterol: rec["KOLESTEROL TOTAL"] !== "" ? String(rec["KOLESTEROL TOTAL"]) : "",
    hdl: rec.HDL !== "" ? String(rec.HDL) : "",
    ldl: rec.LDL !== "" ? String(rec.LDL) : "",
    trigliserida: rec.TRIGLISERIDA !== "" ? String(rec.TRIGLISERIDA) : "",
    albumin_urin: rec["ALBUMIN URIN"] !== "" ? String(rec["ALBUMIN URIN"]) : "",
    kreatinin_urin: rec["KREATININ URIN"] !== "" ? String(rec["KREATININ URIN"]) : "",
    ...(rec["BERAT LAHIR"] !== "" ? { _extraExcelCols: [{ header: "BERAT LAHIR", value: String(rec["BERAT LAHIR"]) }] } : {}),
    _status: "idle",
    _stage: "menunggu",
    ticketNumber: null,
    _errorMsg: ""
  }));
}
