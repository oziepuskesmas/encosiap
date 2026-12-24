/**
 * Daftar form/layanan dan kode pertanyaan skrining CKG (hasil scan semua kategori usia).
 * Digunakan oleh toggle `fillNakesSkrining`:
 * - OFF: semua form/layanan & kode pertanyaan di bawah ini dilewati pada Pelayanan oleh Nakes.
 * - ON: tidak dilewati (tetap diisi/diproses).
 *
 * Pengecualian wajib: form/pertanyaan terkait BB (Berat Badan), TB (Tinggi/Panjang Badan),
 * dan Lingkar Perut (termasuk Gizi / Pertumbuhan) TIDAK masuk ke fitur skip ini dan tetap wajib diisi.
 */

export const SKRINING_EXCLUDED_FORM_KEYWORDS = [
  "gizi (bb - tb - lingkar perut)",
  "gizi anak sekolah",
  "skrining pertumbuhan",
  "berat lahir"
];

export const SKRINING_EXCLUDED_QUESTION_CODES = [
  "PPM00000033", // Berat Badan Saat Ini (usia >24 jam)
  "PPM00000086", // Pengukuran Tinggi Badan (cm)
  "PPM00000090", // Pengukuran Lingkar Perut (Perempuan)
  "PPM00000110", // Pilih Status Lingkar Kepala
  "PPM00000202", // Pengukuran Lingkar Perut (Laki-laki)
  "PPM00000248", // Berat Badan (Kg)
  "PPM00000319", // Berat Badan (Anak Sekolah)
  "PPM00000333", // Tinggi Badan (Anak Sekolah)
  "PPM00000696", // Posisi Pengukuran
  "PPM00000724"  // Berat Badan Balita
];

export const SKRINING_FORM_NAMES = [
  "2. hasil pemeriksaan shk, g6pd, hak",
  "3. tes konfirmasi pemeriksaan shk, g6pd, hak",
  "edukasi warna kulit dan tinja bayi",
  "8. skrining malnutrisi - pemeriksaan lanjutan (mna-sf)",
  "faktor risiko dan skrining x-ray tb (anak 1-9 tahun)",
  "faktor risiko dan skrining x-ray tb (dewasa & lansia)",
  "hasil pemeriksaan - skrining jantung",
  "kuesioner pra skrining perkembangan (kpsp)",
  "pemeriksaan ppok (skrining puma)",
  "skrining fungsi ginjal laki-laki (hanya untuk =>40 tahun dengan risiko ht dm)",
  "skrining kanker paru (usia =>45 thn)",
  "skrining kanker payudara",
  "skrining karies dan gigi hilang",
  "skrining kerusakan ginjal (hanya untuk =>40 tahun dengan risiko ht dm)",
  "skrining lanjutan talasemia - balita dan anak prasekolah",
  "skrining penyakit periodontal",
  "skrining telinga dan mata (1-2 tahun)",
  "skrining telinga dan mata (18-39 tahun)",
  "skrining telinga dan mata (=>40 tahun)",
  "skrining telinga dan mata - anak sekolah",
  "skrining telinga dan mata - balita dan anak prasekolah"
];

export const SKRINING_QUESTION_CODES = [
  "PPM00000017", "PPM00000018", "PPM00000020", "PPM00000024", "PPM00000025",
  "PPM00000028", "PPM00000032", "PPM00000034", "PPM00000035", "PPM00000036",
  "PPM00000040", "PPM00000041", "PPM00000043", "PPM00000044", "PPM00000045",
  "PPM00000050", "PPM00000051", "PPM00000052", "PPM00000055", "PPM00000057",
  "PPM00000067", "PPM00000070", "PPM00000072", "PPM00000078", "PPM00000082",
  "PPM00000084", "PPM00000088", "PPM00000095", "PPM00000099", "PPM00000100",
  "PPM00000104", "PPM00000107", "PPM00000112", "PPM00000131", "PPM00000134",
  "PPM00000136", "PPM00000137", "PPM00000138", "PPM00000140", "PPM00000143",
  "PPM00000162", "PPM00000200", "PPM00000226", "PPM00000228", "PPM00000231",
  "PPM00000233", "PPM00000250", "PPM00000265", "PPM00000289", "PPM00000290",
  "PPM00000291", "PPM00000308", "PPM00000324", "PPM00000349", "PPM00000371",
  "PPM00000379", "PPM00000384", "PPM00000412", "PPM00000413", "PPM00000414",
  "PPM00000415", "PPM00000416", "PPM00000467", "PPM00000468", "PPM00000469",
  "PPM00000470", "PPM00000480", "PPM00000481", "PPM00000482", "PPM00000483",
  "PPM00000495", "PPM00000559", "PPM00000560", "PPM00000589", "PPM00000591",
  "PPM00000592", "PPM00000595", "PPM00000596", "PPM00000691", "PPM00000693",
  "PPM00000694", "PPM00000761"
];

const SKRINING_CODE_SET = new Set(SKRINING_QUESTION_CODES);
const SKRINING_EXCLUDED_CODE_SET = new Set(SKRINING_EXCLUDED_QUESTION_CODES);

function normalizeLabel(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*belum pemeriksaan\s*$/i, "")
    .trim();
}

export function isAnthropometryQuestion(questionCode = "", questionTitle = "") {
  const cleanCode = String(questionCode || "").replace(/\|[^|]+$/, "").trim().toUpperCase();
  if (cleanCode && SKRINING_EXCLUDED_CODE_SET.has(cleanCode)) return true;
  const normTitle = String(questionTitle || "").toLowerCase().replace(/\s+/g, " ");
  return (
    normTitle.includes("berat badan") ||
    normTitle.includes("tinggi badan") ||
    normTitle.includes("panjang badan") ||
    normTitle.includes("lingkar perut")
  );
}

export function isSkriningFormTitle(title, sectionTitle = "") {
  const normTitle = normalizeLabel(title);
  const normSection = normalizeLabel(sectionTitle);
  if (SKRINING_EXCLUDED_FORM_KEYWORDS.some(kw => normTitle.includes(kw))) {
    return false;
  }
  const combined = `${normTitle} ${normSection}`.trim();
  if (combined.includes("skrining")) return true;
  return SKRINING_FORM_NAMES.some(
    name => normTitle === name || normSection === name || normTitle.includes(name)
  );
}

export function isSkriningQuestionMatch(questionCode = "", questionTitle = "") {
  if (isAnthropometryQuestion(questionCode, questionTitle)) return false;
  const normTitle = String(questionTitle || "").toLowerCase().replace(/\s+/g, " ");
  if (normTitle.includes("skrining")) return true;
  const cleanCode = String(questionCode || "").replace(/\|[^|]+$/, "").trim().toUpperCase();
  return cleanCode ? SKRINING_CODE_SET.has(cleanCode) : false;
}
