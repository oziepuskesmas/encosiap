export const QUESTION_TOGGLES_KEY = "enco_question_toggles_v3";

// Default ON khusus pertanyaan Gizi / Antropometri (BB, TB, Lingkar Perut, Lingkar Kepala, Berat Lahir, Posisi Ukur).
// Untuk Pemeriksaan Mandiri: default ON semua.
// Untuk Pelayanan Nakes: default OFF kecuali Gizi/Antro (dan tetap wajib diisi jika ada di Excel).
export const DEFAULT_ON_QUESTION_CODES = new Set([
  "PPM00000016", // Berat Lahir
  "PPM00000033", // Berat Badan Saat Ini (usia > 24 jam)
  "PPM00000724", // Berat Badan Balita
  "PPM00000086", // Pengukuran Tinggi Badan (cm)
  "PPM00000696", // Posisi Pengukuran (Berdiri/Telentang)
  "PPM00000110", // Pilih Status Lingkar Kepala
  "PPM00000319", // Berat Badan (Gizi Anak Sekolah)
  "PPM00000333", // Tinggi Badan (Gizi Anak Sekolah)
  "PPM00000248", // Berat Badan (Kg) (Gizi Dewasa/Lansia)
  "PPM00000202", // Pengukuran Lingkar Perut (Laki-laki)
  "PPM00000090"  // Pengukuran Lingkar Perut (Perempuan)
]);

export function getDefaultQuestionEnabled(code, source = "") {
  const clean = String(code || "").replace(/\|[^|]+$/, "").trim().toUpperCase();
  if (DEFAULT_ON_QUESTION_CODES.has(clean)) return true;
  const src = String(source || "").trim().toLowerCase();
  if (src === "mandiri") return true;
  if (src === "nakes") return false;
  return false;
}

export function isQuestionEnabled(code, toggles = {}, source = "") {
  const clean = String(code || "").replace(/\|[^|]+$/, "").trim().toUpperCase();
  if (toggles && Object.prototype.hasOwnProperty.call(toggles, clean) && typeof toggles[clean] === "boolean") {
    return toggles[clean];
  }
  return getDefaultQuestionEnabled(clean, source);
}

const q = (code, text, type, required = true) => ({ code, text, type, required });

const SHK_FORM_1 = { name: "Riwayat Imunisasi Hepatitis B", source: "Nakes", questions: [q("PPM00000762", "Apakah anak sudah mendapatkan imunisasi Hepatitis B saat bayi?", "radio", true)] };
const SHK_FORM_2 = { name: "Berat Lahir", source: "Nakes", questions: [q("PPM00000016", "Berat Lahir", "number", true), q("PPM00000033", "Berat Badan Saat Ini (usia > 24 jam)", "number", false)] };
const SHK_FORM_3 = { name: "Pemeriksaan Jantung Bawaan", source: "Nakes", questions: [q("PPM00000038", "Pemeriksaan PJB - Tangan kanan (Oksimeter)", "number", true), q("PPM00000047", "Pemeriksaan PJB - Kaki", "number", true)] };
const SHK_FORM_4 = { name: "1. Pengambilan Darah Tumit", source: "Nakes", questions: [q("PPM00000225", "Pengambilan Darah Tumit", "radio", true)] };
const SHK_FORM_5 = { name: "2. Hasil Pemeriksaan SHK, G6PD, HAK", source: "Nakes", questions: [q("PPM00000226", "Skrining Hipotiroid Kongenital - Hasil pemeriksaan lab (m[IU]/L)", "radio", false), q("PPM00000024", "Skrining Defisiensi G6PD - hasil pemeriksaan lab (U/dL)", "radio", false), q("PPM00000032", "Skrining Hiperplasia Adrenal Kongenital (HAK) - hasil lab", "radio", false)] };
const SHK_FORM_6 = { name: "3. Tes Konfirmasi Pemeriksaan SHK, G6PD, HAK", source: "Nakes", questions: [q("PPM00000228", "Apakah dilakukan tes konfirmasi SHK (TSH > 20)", "radio", true), q("PPM00000231", "Apakah dilakukan tes konfirmasi Defisiensi G6PD?", "radio", false), q("PPM00000233", "Apakah dilakukan tes konfirmasi skrining HAK?", "radio", false)] };
const SHK_FORM_7 = { name: "Edukasi Warna Kulit dan Tinja Bayi", source: "Nakes", questions: [q("PPM00000036", "Apakah dilakukan edukasi skrining bayi kuning dan warna tinja bayi?", "radio", true)] };
const SHK_FORM_8 = { name: "Hasil Kramer pada Bayi Kuning", source: "Nakes", questions: [q("PPM00000494", "Berapa Hasil Kramer pada Bayi Kuning?", "dropdown", true)] };
const SHK_FORM_9 = { name: "Penilaian Warna Kulit dan Warna Tinja (14-28 hari)", source: "Nakes", questions: [q("PPM00000212", "Tanggal Pemeriksaan (DDMMYYYY)", "number", true), q("PPM00000737", "Berapa Hasil Kramer pada Bayi Kuning?", "dropdown", true), q("PPM00000703", "Berapa hasil derajat penilaian warna tinja bayi?", "dropdown", true)] };

const KUSTA_FORM = { name: "Pemeriksaan Penyakit Kusta", source: "Nakes", questions: [q("PPM00000585", "Bercak kulit putih/merah yang kurang rasa/kebal?", "radio", true)] };
const FRAMBUSIA_FORM = { name: "Pemeriksaan Penyakit Frambusia", source: "Nakes", questions: [q("PPM00000587", "Apakah ada papul/nodul/ulkus/krusta papiloma?", "radio", true)] };
const SKABIES_FORM = { name: "Pemeriksaan Penyakit Skabies", source: "Nakes", questions: [q("PPM00000593", "Koreng/ruam/bentol/kudis bergerombol gatal malam hari?", "radio", true)] };
const CO_FORM = { name: "Pemeriksaan Kadar CO", source: "Nakes", questions: [q("PPM00000545", "Kadar CO Pernapasan (ppm)", "number", false)] };

const GULA_ANAK_MANDIRI = {
  name: "Faktor Risiko Gula Darah Anak",
  source: "Mandiri",
  questions: [
    q("PPM00000567", "Pernah dinyatakan diabetes/kencing manis oleh Dokter?", "radio", true),
    q("PPM00000240", "Sering merasa sangat lapar dan makan lebih banyak?", "radio", true),
    q("PPM00000241", "Sering merasa haus meskipun sudah banyak minum?", "radio", true),
    q("PPM00000244", "Penurunan berat badan meskipun nafsu makan meningkat?", "radio", true),
    q("PPM00000245", "Anggota keluarga pernah didiagnosis Kencing Manis?", "radio", true)
  ]
};
const GULA_ANAK_NAKES = {
  name: "Pemeriksaan Gula Darah Anak",
  source: "Nakes",
  questions: [
    q("PPM00000567", "Pernah dinyatakan diabetes/kencing manis oleh Dokter?", "radio", true),
    q("PPM00000607", "Gula Darah Sewaktu (GDS)", "number", true)
  ]
};
const GIGI_ANAK_FORM = { name: "Pemeriksaan Gigi - Anak", source: "Nakes", questions: [q("PPM00000393", "Berapa jumlah gigi karies?", "radio", true)] };
const TB_XRAY_ANAK = {
  name: "Faktor Risiko dan Skrining X-Ray TB (Anak 1-9 tahun)",
  source: "Nakes",
  questions: [
    q("PPM00000693", "Batuk tidak sembuh-sembuh?", "radio", true),
    q("PPM00000467", "Berat badan turun / BB tidak naik / nafsu makan turun?", "radio", true),
    q("PPM00000468", "Demam hilang timbul > 2 minggu?", "radio", true),
    q("PPM00000469", "Lesu atau malaise, kurang aktif bermain?", "radio", true),
    q("PPM00000470", "Pembesaran kelenjar getah bening?", "radio", true),
    q("PPM00000495", "Apakah dilakukan pemeriksaan radiografi toraks?", "radio", true)
  ]
};
const TB_ANAK = { name: "Pemeriksaan Tuberkulosis (Anak)", source: "Nakes", questions: [q("PPM00000387", "Kontak dengan pasien Tuberkulosis (TBC)?", "dropdown", true), q("PPM00000493", "Metode Pemeriksaan (terduga TB)", "dropdown", true)] };
const TB_DEWASA_MANDIRI = { name: "Faktor Risiko TB - Dewasa & Lansia", source: "Mandiri", questions: [q("PPM00000477", "Batuk tidak sembuh-sembuh?", "radio", true)] };
const TB_XRAY_DEWASA = {
  name: "Faktor Risiko dan Skrining X-Ray TB (Dewasa & Lansia)",
  source: "Nakes",
  questions: [
    q("PPM00000694", "Batuk tidak sembuh-sembuh?", "radio", true),
    q("PPM00000480", "Berat badan turun / BB tidak naik / nafsu makan turun?", "radio", true),
    q("PPM00000481", "Demam hilang timbul tanpa sebab jelas?", "radio", true),
    q("PPM00000482", "Berkeringat di malam hari tanpa kegiatan?", "radio", true),
    q("PPM00000483", "Pembesaran kelenjar getah bening?", "radio", true),
    q("PPM00000495", "Apakah dilakukan pemeriksaan radiografi toraks?", "radio", true)
  ]
};
const TB_DEWASA_NAKES = { name: "Pemeriksaan Tuberkulosis (Dewasa & Lansia)", source: "Nakes", questions: [q("PPM00000387", "Kontak dengan pasien Tuberkulosis (TBC)?", "dropdown", true), q("PPM00000504", "Metode Pemeriksaan (terduga TB)", "dropdown", true)] };
const MEROKOK_DEWASA_MANDIRI = {
  name: "Perilaku Merokok",
  source: "Mandiri",
  questions: [
    q("PPM00000183", "Apakah Anda merokok dalam setahun terakhir ini?", "radio", true),
    q("PPM00000185", "Apakah Anda pernah merokok sebelumnya?", "radio", true),
    q("PPM00000218", "Terpapar/menghirup asap rokok dalam sebulan terakhir?", "radio", true)
  ]
};
const AKTIVITAS_DEWASA_MANDIRI = {
  name: "Tingkat Aktivitas Fisik (sedang dan berat)",
  source: "Mandiri",
  questions: [
    q("PPM00000706", "Aktivitas fisik sedang rumah tangga/domestik?", "radio", true),
    q("PPM00000709", "Aktivitas fisik sedang di tempat kerja?", "radio", true),
    q("PPM00000712", "Aktivitas fisik sedang dalam perjalanan (jalan/sepeda)?", "radio", true),
    q("PPM00000715", "Olahraga intensitas sedang?", "radio", true),
    q("PPM00000718", "Aktivitas fisik intensitas berat di tempat kerja?", "radio", true),
    q("PPM00000721", "Olahraga intensitas berat?", "radio", true)
  ]
};
const HATI_MANDIRI = {
  name: "Hati (Faktor Risiko Hepatitis & Kolesterol)",
  source: "Mandiri",
  questions: [
    q("PPM00000176", "Pernah tes Hepatitis B dan hasil positif?", "radio", true),
    q("PPM00000177", "Ibu/saudara sekandung menderita Hepatitis B?", "radio", true),
    q("PPM00000178", "Hubungan seksual berisiko/tanpa pengaman?", "radio", true),
    q("PPM00000179", "Pernah menerima transfusi darah?", "radio", true),
    q("PPM00000180", "Pernah menjalani cuci darah / hemodialisis?", "radio", true),
    q("PPM00000181", "Pernah menggunakan narkoba suntik?", "radio", true),
    q("PPM00000182", "Orang dengan HIV (ODHIV)?", "radio", true),
    q("PPM00000221", "Pernah pengobatan Hepatitis C dan tidak sembuh?", "radio", true),
    q("PPM00000230", "Pernah didiagnosis kolesterol tinggi?", "radio", true)
  ]
};
const JIWA_DEWASA_MANDIRI = {
  name: "Kesehatan Jiwa Dewasa",
  source: "Mandiri",
  questions: [
    q("PPM00000192", "Kurang/tidak bersemangat melakukan kegiatan sehari-hari?", "radio", true),
    q("PPM00000193", "Merasa murung, tertekan, atau putus asa?", "radio", true),
    q("PPM00000194", "Merasa gugup, cemas, atau gelisah?", "radio", true),
    q("PPM00000195", "Tidak mampu mengendalikan rasa khawatir?", "radio", true)
  ]
};
const TEKANAN_DARAH_DEWASA = {
  name: "Tekanan Darah Dewasa Lansia",
  source: "Nakes",
  questions: [
    q("PPM00000203", "Pernah dinyatakan tekanan darah tinggi?", "radio", true),
    q("PPM00000012", "Tekanan Darah Sistolik (mmHg)", "number", true),
    q("PPM00000019", "Tekanan darah diastolik (mmHg)", "number", true),
    q("PPM00000540", "Tekanan Darah Sistolik Ke-2", "number", false),
    q("PPM00000541", "Tekanan darah diastolik ke-2", "number", false)
  ]
};
const GULA_DEWASA_NAKES = {
  name: "Pemeriksaan Gula Darah Dewasa Lansia",
  source: "Nakes",
  questions: [
    q("PPM00000160", "Pernah dinyatakan diabetes/kencing manis oleh Dokter?", "radio", true),
    q("PPM00000731", "Gula Darah Sewaktu (GDS) (mg/dl)", "number", false),
    q("PPM00000732", "Gula Darah Sewaktu Kedua (GDS 2)", "number", false),
    q("PPM00000733", "Gula Darah Puasa (GDP) (mg/dl)", "number", false),
    q("PPM00000734", "Gula Darah 2 Jam PP (mg/dl)", "number", false)
  ]
};
const KARIES_DEWASA = { name: "Skrining Karies dan Gigi Hilang", source: "Nakes", questions: [q("PPM00000025", "Gigi karies", "radio", true), q("PPM00000035", "Gigi hilang/dicabut", "radio", false)] };
const PERIODONTAL_DEWASA = { name: "Skrining Penyakit Periodontal", source: "Nakes", questions: [q("PPM00000044", "Penyakit Periodontal", "radio", true), q("PPM00000070", "Gigi Goyang", "radio", true)] };
const HEPATITIS_NAKES = { name: "Pemeriksaan Hepatitis", source: "Nakes", questions: [q("PPM00000022", "Hasil Rapid Test Hepatitis B", "radio", false), q("PPM00000039", "Hasil Rapid Test Hepatitis C", "radio", false)] };
const FIBROSIS_HATI = { name: "Pemeriksaan Fibrosis/Sirosis Hati", source: "Nakes", questions: [q("PPM00000102", "Nilai SGOT", "number", true), q("PPM00000103", "Pemeriksaan Trombosit", "number", true)] };

export const AGE_CATEGORIES = [
  {
    id: "bayi_0_5",
    label: "1. Bayi (0-5 Bulan)",
    forms: [SHK_FORM_1, SHK_FORM_2, SHK_FORM_3, SHK_FORM_4, SHK_FORM_5, SHK_FORM_6, SHK_FORM_7, SHK_FORM_8, SHK_FORM_9]
  },
  {
    id: "bayi_6_11",
    label: "2. Bayi (6-11 Bulan)",
    forms: [SHK_FORM_1, SHK_FORM_2, SHK_FORM_3, SHK_FORM_4, SHK_FORM_5, SHK_FORM_6, SHK_FORM_7, SHK_FORM_8, SHK_FORM_9]
  },
  {
    id: "balita_1_2",
    label: "3. Balita (1 - 2 Tahun)",
    forms: [
      { name: "Demografi Anak", source: "Mandiri", questions: [q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)] },
      { name: "Riwayat Imunisasi Rutin Balita", source: "Mandiri", questions: [q("PPM00000508", "Apakah anak pernah memperoleh imunisasi saat usia 0 sd 24 bulan", "radio", true)] },
      GULA_ANAK_NAKES,
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      {
        name: "Skrining Telinga dan Mata (1-2 tahun)",
        source: "Nakes",
        questions: [
          q("PPM00000591", "Apakah ditemukan serumen impaksi?", "radio", true),
          q("PPM00000589", "Apakah ditemukan infeksi telinga?", "radio", true),
          q("PPM00000051", "Hasil Tes Daya Dengar", "dropdown", true),
          q("PPM00000592", "Kelainan mata / selaput merah / kornea keruh / juling / pupil putih?", "radio", true),
          q("PPM00000078", "Masukkan hasil pemeriksaan pupil putih", "radio", true)
        ]
      },
      {
        name: "Skrining Pertumbuhan - Balita & Anak Prasekolah 1-5 Tahun",
        source: "Nakes",
        questions: [
          q("PPM00000724", "Berat Badan Balita (kg)", "number", true),
          q("PPM00000086", "Pengukuran Tinggi Badan (cm)", "number", true),
          q("PPM00000696", "Posisi Pengukuran", "radio", true),
          q("PPM00000110", "Pilih Status Lingkar Kepala", "radio", true)
        ]
      },
      { name: "Kuesioner Pra Skrining Perkembangan (KPSP)", source: "Nakes", questions: [q("PPM00000043", "Hasil pemeriksaan KPSP", "dropdown", true)] },
      { name: "M-CHAT - 1. Penapisan", source: "Nakes", questions: [q("PPM00000217", "Apakah anak memiliki gangguan interaksi/bahasa/perilaku berulang?", "radio", true)] },
      { name: "M-CHAT 2. Lanjutan", source: "Nakes", questions: [q("PPM00000083", "Masukkan hasil M-CHAT-REVISED", "number", false)] },
      GIGI_ANAK_FORM,
      TB_XRAY_ANAK,
      TB_ANAK,
      { name: "Rapid Test Hemoglobin - Balita", source: "Nakes", questions: [q("PPM00000030", "Hasil Pemeriksaan Rapid Test Hb Balita (gr/dL)", "number", true)] },
      {
        name: "Skrining Lanjutan Talasemia - Balita & Prasekolah",
        source: "Nakes",
        questions: [
          q("PPM00000162", "Hasil Pemeriksaan Hemoglobin (Hb) (g/dL)", "number", true),
          q("PPM00000018", "Hasil Pemeriksaan MCV", "number", true),
          q("PPM00000045", "Hasil Pemeriksaan MCH", "number", true),
          q("PPM00000052", "Hasil Pemeriksaan Eritrosit / RBC Count", "number", true)
        ]
      }
    ]
  },
  {
    id: "balita_3_4",
    label: "4. Balita (3 - 4 Tahun)",
    forms: [
      { name: "Riwayat Imunisasi Rutin Balita", source: "Mandiri", questions: [q("PPM00000508", "Apakah anak pernah memperoleh imunisasi saat usia 0 sd 24 bulan", "radio", true)] },
      GULA_ANAK_MANDIRI,
      { name: "Demografi Anak", source: "Mandiri", questions: [q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)] },
      GULA_ANAK_NAKES,
      {
        name: "Skrining Telinga dan Mata - Balita & Prasekolah",
        source: "Nakes",
        questions: [
          q("PPM00000051", "Hasil Tes Daya Dengar", "dropdown", true),
          q("PPM00000095", "Hasil pemeriksaan Tes Daya Lihat", "dropdown", true),
          q("PPM00000591", "Apakah ditemukan serumen impaksi?", "radio", true),
          q("PPM00000589", "Apakah ditemukan infeksi telinga?", "radio", true),
          q("PPM00000592", "Kelainan mata / selaput merah / kornea keruh / juling / pupil putih?", "radio", true)
        ]
      },
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      {
        name: "Skrining Pertumbuhan - Balita & Anak Prasekolah 1-5 Tahun",
        source: "Nakes",
        questions: [
          q("PPM00000724", "Berat Badan Balita (kg)", "number", true),
          q("PPM00000086", "Pengukuran Tinggi Badan (cm)", "number", true),
          q("PPM00000696", "Posisi Pengukuran", "radio", true),
          q("PPM00000110", "Pilih Status Lingkar Kepala", "radio", true)
        ]
      },
      { name: "Kuesioner Pra Skrining Perkembangan (KPSP)", source: "Nakes", questions: [q("PPM00000043", "Hasil pemeriksaan KPSP", "dropdown", true)] },
      { name: "Penapisan KMPE dan GPPH", source: "Nakes", questions: [q("PPM00000219", "Penapisan masalah perilaku/emosional (KMPE)?", "radio", true), q("PPM00000220", "Penapisan gangguan perhatian/hiperaktivitas (GPPH)?", "radio", true)] },
      { name: "Kuesioner Masalah Perilaku dan Emosional (KMPE)", source: "Nakes", questions: [q("PPM00000073", "Hasil pemeriksaan KMPE", "radio", false)] },
      { name: "Kuesioner GPPH", source: "Nakes", questions: [q("PPM00000246", "Hasil Pemeriksaan Kuesioner GPPH", "radio", true)] },
      GIGI_ANAK_FORM,
      TB_XRAY_ANAK,
      TB_ANAK
    ]
  },
  {
    id: "balita_5_6",
    label: "5. Balita & Prasekolah (5-6 Tahun)",
    forms: [
      { name: "Demografi Anak", source: "Mandiri", questions: [q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)] },
      GULA_ANAK_MANDIRI,
      { name: "Riwayat Imunisasi Rutin Balita", source: "Mandiri", questions: [q("PPM00000508", "Apakah anak pernah memperoleh imunisasi saat usia 0 sd 24 bulan", "radio", true)] },
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      GULA_ANAK_NAKES,
      {
        name: "Skrining Telinga dan Mata - Balita & Prasekolah",
        source: "Nakes",
        questions: [
          q("PPM00000051", "Hasil Tes Daya Dengar", "dropdown", true),
          q("PPM00000095", "Hasil pemeriksaan Tes Daya Lihat", "dropdown", true),
          q("PPM00000591", "Apakah ditemukan serumen impaksi?", "radio", true),
          q("PPM00000589", "Apakah ditemukan infeksi telinga?", "radio", true),
          q("PPM00000592", "Kelainan mata / selaput merah / kornea keruh / juling / pupil putih?", "radio", true)
        ]
      },
      { name: "Gizi Anak Sekolah", source: "Nakes", questions: [q("PPM00000319", "Berat Badan (kg)", "number", true), q("PPM00000333", "Tinggi Badan (cm)", "number", true)] },
      { name: "Kuesioner Pra Skrining Perkembangan (KPSP)", source: "Nakes", questions: [q("PPM00000043", "Hasil pemeriksaan KPSP", "dropdown", true)] },
      { name: "Penapisan KMPE dan GPPH", source: "Nakes", questions: [q("PPM00000219", "Penapisan masalah perilaku/emosional (KMPE)?", "radio", true), q("PPM00000220", "Penapisan gangguan perhatian/hiperaktivitas (GPPH)?", "radio", true)] },
      { name: "Kuesioner Masalah Perilaku dan Emosional (KMPE)", source: "Nakes", questions: [q("PPM00000073", "Hasil pemeriksaan KMPE", "radio", false)] },
      { name: "Kuesioner GPPH", source: "Nakes", questions: [q("PPM00000246", "Hasil Pemeriksaan Kuesioner GPPH", "radio", true)] },
      GIGI_ANAK_FORM,
      TB_XRAY_ANAK,
      TB_ANAK
    ]
  },
  {
    id: "anak_7_17",
    label: "6. Anak Sekolah & Remaja (7-17 Tahun)",
    forms: [
      {
        name: "Tingkat Aktivitas Fisik (Anak Sekolah)",
        source: "Mandiri",
        questions: [
          q("PPM00000382", "7 hari terakhir, berapa hari aktif fisik min. 60 menit/hari?", "number", true),
          q("PPM00000385", "Biasanya dalam 1 minggu, berapa hari aktif fisik min. 60 menit/hari?", "number", true)
        ]
      },
      TB_DEWASA_MANDIRI,
      {
        name: "Perilaku Merokok - Anak Sekolah",
        source: "Mandiri",
        questions: [
          q("PPM00000183", "Apakah Anda merokok dalam setahun terakhir ini?", "radio", true),
          q("PPM00000218", "Apakah Anda terpapar asap rokok dalam sebulan terakhir?", "radio", true)
        ]
      },
      {
        name: "Gejala Cemas Remaja",
        source: "Mandiri",
        questions: [
          q("PPM00000321", "Merasa khawatir/tidak tenang/tegang/deg-degan/gelisah?", "radio", true),
          q("PPM00000325", "Berpikir berlebihan dan tidak bisa mengendalikan diri?", "radio", true),
          q("PPM00000329", "Sulit tidur dan berkonsentrasi?", "radio", true)
        ]
      },
      {
        name: "Gejala Depresi Remaja",
        source: "Mandiri",
        questions: [
          q("PPM00000343", "Sering merasa sedih atau tertekan tanpa penyebab jelas?", "radio", true),
          q("PPM00000345", "Tidak tertarik lagi dengan kegiatan/hal yang disuka?", "radio", true),
          q("PPM00000347", "Sering capek, sulit tidur, dan sulit fokus?", "radio", true)
        ]
      },
      GULA_ANAK_MANDIRI,
      {
        name: "Kelayakan Tes Kebugaran",
        source: "Mandiri",
        questions: [
          q("PPM00000328", "Masalah pada tulang dan sendi seperti arthritis?", "radio", true),
          q("PPM00000352", "Masalah pada jantung (aktivitas sesuai anjuran dokter)?", "radio", true),
          q("PPM00000354", "Menderita asma saat melakukan latihan fisik?", "radio", true),
          q("PPM00000357", "Pernah kehilangan kesadaran, sakit kepala parah, atau pingsan?", "radio", true)
        ]
      },
      {
        name: "Kesehatan Reproduksi Putri - Anak Sekolah",
        source: "Mandiri",
        questions: [
          q("PPM00000304", "Apakah sudah mengalami menstruasi?", "radio", true),
          q("PPM00000306", "Apakah pernah mengalami keputihan?", "radio", true),
          q("PPM00000307", "Apakah pernah mengalami gatal-gatal di kemaluan?", "radio", true)
        ]
      },
      {
        name: "Talasemia (Mandiri)",
        source: "Mandiri",
        questions: [
          q("PPM00000208", "Keluarga didiagnosa talasemia mayor / transfusi rutin?", "radio", true),
          q("PPM00000209", "Keluarga dinyatakan pembawa sifat / karier Talasemia?", "radio", true)
        ]
      },
      {
        name: "Faktor Risiko Hepatitis SMP dan SMA",
        source: "Mandiri",
        questions: HATI_MANDIRI.questions.slice(0, 8)
      },
      {
        name: "Faktor Risiko Malaria",
        source: "Mandiri",
        questions: [
          q("PPM00000314", "Gejala demam, sakit kepala, dan menggigil?", "radio", true),
          q("PPM00000320", "Pernah sakit malaria dan obat tidak habis diminum?", "radio", true),
          q("PPM00000330", "Ada orang sakit malaria di sekitar rumah?", "radio", true),
          q("PPM00000690", "Riwayat datang dari daerah endemis malaria 1 bulan terakhir?", "radio", true)
        ]
      },
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      { name: "Hasil Pemeriksaan Kebugaran Jasmani Anak", source: "Nakes", questions: [q("PPM00000392", "Hasil pemeriksaan kebugaran jasmani anak", "radio", true)] },
      CO_FORM,
      {
        name: "Skrining Telinga dan Mata - Anak Sekolah",
        source: "Nakes",
        questions: [
          q("PPM00000308", "Gangguan pendengaran di telinga kanan?", "radio", true),
          q("PPM00000412", "Gangguan pendengaran di telinga kiri?", "radio", true),
          q("PPM00000324", "Serumen impaksi di telinga kanan?", "radio", true),
          q("PPM00000413", "Serumen impaksi di telinga kiri?", "radio", true),
          q("PPM00000349", "Infeksi di telinga kanan?", "radio", true),
          q("PPM00000414", "Infeksi di telinga kiri?", "radio", true),
          q("PPM00000379", "Kelainan mata kanan (selaput merah/kornea keruh/pupil putih)?", "radio", true),
          q("PPM00000416", "Kelainan mata kiri (selaput merah/kornea keruh/pupil putih)?", "radio", true),
          q("PPM00000371", "Tajam penglihatan mata kanan", "radio", true),
          q("PPM00000415", "Tajam penglihatan mata kiri", "radio", true),
          q("PPM00000384", "Apakah menggunakan kacamata?", "radio", true)
        ]
      },
      GULA_ANAK_NAKES,
      { name: "Gizi Anak Sekolah", source: "Nakes", questions: [q("PPM00000319", "Berat Badan (kg)", "number", true), q("PPM00000333", "Tinggi Badan (cm)", "number", true)] },
      { name: "Tekanan Darah Anak dan Remaja", source: "Nakes", questions: [q("PPM00000310", "Tekanan Darah Sistol", "number", true), q("PPM00000338", "Tekanan Darah Diastol", "number", true)] },
      { name: "Anemia Anak Sekolah", source: "Nakes", questions: [q("PPM00000378", "Hasil Pemeriksaan Hemoglobin", "number", true)] },
      TB_XRAY_DEWASA,
      TB_ANAK,
      GIGI_ANAK_FORM,
      { name: "Pemeriksaan RDT Malaria", source: "Nakes", questions: [q("PPM00000362", "Hasil Pemeriksaan RDT Malaria", "radio", true)] },
      { name: "Pemeriksaan Hepatitis (Anak Sekolah)", source: "Nakes", questions: [q("PPM00000022", "Hasil Rapid Test Hepatitis B", "radio", false), q("PPM00000039", "Hasil Rapid Test Hepatitis C", "radio", false)] },
      {
        name: "Tindak Lanjut Talasemia - Anak Sekolah",
        source: "Nakes",
        questions: [
          q("PPM00000378", "Hasil Pemeriksaan Hemoglobin", "number", true),
          q("PPM00000018", "Hasil Pemeriksaan MCV", "number", true),
          q("PPM00000045", "Hasil Pemeriksaan MCH", "number", true),
          q("PPM00000052", "Hasil Pemeriksaan Eritrosit / RBC Count", "number", true)
        ]
      }
    ]
  },
  {
    id: "dewasa_l_18_59",
    label: "7A. Dewasa Laki-laki (18 - 59 Tahun)",
    forms: [
      AKTIVITAS_DEWASA_MANDIRI,
      MEROKOK_DEWASA_MANDIRI,
      TB_DEWASA_MANDIRI,
      {
        name: "Demografi Dewasa Laki-Laki",
        source: "Mandiri",
        questions: [
          q("PPM00000172", "Status Perkawinan", "radio", true),
          q("PPM00000174", "Rencana menikah dalam 1 tahun ke depan?", "radio", false),
          q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)
        ]
      },
      HATI_MANDIRI,
      JIWA_DEWASA_MANDIRI,
      {
        name: "Skrining Telinga dan Mata (18-39 tahun)",
        source: "Nakes",
        questions: [
          q("PPM00000559", "Pemeriksaan Telinga Luar (serumen impaksi)?", "radio", true),
          q("PPM00000560", "Pemeriksaan Telinga Luar (infeksi telinga)?", "radio", true),
          q("PPM00000020", "Hasil pemeriksaan tajam pendengaran", "radio", true),
          q("PPM00000040", "Hasil skrining tajam penglihatan?", "radio", true)
        ]
      },
      TB_XRAY_DEWASA,
      TB_DEWASA_NAKES,
      {
        name: "Gizi (BB - TB - Lingkar Perut) Laki-laki",
        source: "Nakes",
        questions: [
          q("PPM00000248", "Berat Badan (Kg)", "number", true),
          q("PPM00000086", "Pengukuran Tinggi Badan (cm)", "number", true),
          q("PPM00000202", "Pengukuran Lingkar Perut", "number", true)
        ]
      },
      TEKANAN_DARAH_DEWASA,
      GULA_DEWASA_NAKES,
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      CO_FORM,
      KARIES_DEWASA,
      HEPATITIS_NAKES,
      FIBROSIS_HATI,
      { name: "Pemeriksaan HIV", source: "Nakes", questions: [q("PPM00000069", "Hasil Pemeriksaan Rapid Test HIV", "radio", false)] },
      { name: "Pemeriksaan Sifilis", source: "Nakes", questions: [q("PPM00000056", "Hasil Pemeriksaan Rapid Test Sifilis", "radio", false)] }
    ]
  },
  {
    id: "dewasa_p_18_59",
    label: "7B. Dewasa Perempuan (18 - 59 Tahun)",
    forms: [
      TB_DEWASA_MANDIRI,
      JIWA_DEWASA_MANDIRI,
      AKTIVITAS_DEWASA_MANDIRI,
      HATI_MANDIRI,
      MEROKOK_DEWASA_MANDIRI,
      {
        name: "Demografi Dewasa Perempuan",
        source: "Mandiri",
        questions: [
          q("PPM00000172", "Status Perkawinan", "radio", true),
          q("PPM00000173", "Apakah Anda sedang hamil?", "radio", true),
          q("PPM00000805", "Masih menginginkan / berencana hamil?", "radio", true),
          q("PPM00000806", "Jenis kontrasepsi yang digunakan saat ini?", "radio", true),
          q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)
        ]
      },
      { name: "Kanker Leher Rahim", source: "Mandiri", questions: [q("PPM00000171", "Apakah pernah melakukan hubungan intim/seksual?", "radio", true)] },
      { name: "Riwayat Imunisasi Tetanus (Status T) - Catin", source: "Mandiri", questions: [q("PPM00000505", "Pernah mendapatkan imunisasi tetanus minimal 2 kali?", "radio", false)] },
      {
        name: "Gizi (BB - TB - Lingkar Perut) Perempuan",
        source: "Nakes",
        questions: [
          q("PPM00000248", "Berat Badan (Kg)", "number", true),
          q("PPM00000086", "Pengukuran Tinggi Badan (cm)", "number", true),
          q("PPM00000090", "Pengukuran Lingkar Perut", "number", true)
        ]
      },
      TEKANAN_DARAH_DEWASA,
      GULA_DEWASA_NAKES,
      { name: "Skrining Kanker Payudara", source: "Nakes", questions: [q("PPM00000067", "Pemeriksaan yang dilakukan", "dropdown", true), q("PPM00000082", "Hasil pemeriksaan SADANIS", "dropdown", false)] },
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      CO_FORM,
      { name: "Pemeriksaan Inspekulo dan IVA", source: "Nakes", questions: [q("PPM00000092", "Pemeriksaan Inspekulo", "radio", false), q("PPM00000093", "Pemeriksaan IVA", "radio", false)] },
      { name: "Hasil Pemeriksaan HPV-DNA", source: "Nakes", questions: [q("PPM00000643", "Hasil pemeriksaan DNA HPV", "radio", true)] },
      TB_XRAY_DEWASA,
      TB_DEWASA_NAKES,
      {
        name: "Skrining Telinga dan Mata (18-39 tahun)",
        source: "Nakes",
        questions: [
          q("PPM00000559", "Pemeriksaan Telinga Luar (serumen impaksi)?", "radio", true),
          q("PPM00000560", "Pemeriksaan Telinga Luar (infeksi telinga)?", "radio", true),
          q("PPM00000020", "Hasil pemeriksaan tajam pendengaran", "radio", true),
          q("PPM00000040", "Hasil skrining tajam penglihatan?", "radio", true)
        ]
      },
      KARIES_DEWASA,
      PERIODONTAL_DEWASA,
      HEPATITIS_NAKES,
      FIBROSIS_HATI,
      { name: "Pemeriksaan Calon Pengantin Perempuan", source: "Nakes", questions: [q("PPM00000583", "Kadar Hemoglobin", "number", true)] },
      { name: "Pemeriksaan HIV", source: "Nakes", questions: [q("PPM00000069", "Hasil Pemeriksaan Rapid Test HIV", "radio", false)] },
      { name: "Pemeriksaan Sifilis", source: "Nakes", questions: [q("PPM00000056", "Hasil Pemeriksaan Rapid Test Sifilis", "radio", false)] }
    ]
  },
  {
    id: "lansia_60_plus",
    label: "8. Lansia (>= 60 Tahun)",
    forms: [
      MEROKOK_DEWASA_MANDIRI,
      { name: "Demografi Lansia", source: "Mandiri", questions: [q("PPM00000172", "Status Perkawinan", "radio", true), q("PPM00000299", "Apakah Anda penyandang disabilitas?", "radio", true)] },
      {
        name: "Penapisan Risiko Kanker Paru",
        source: "Mandiri",
        questions: [
          q("PPM00000561", "Merokok dalam setahun terakhir ini?", "radio", true),
          q("PPM00000562", "Riwayat merokok dalam 15 tahun terakhir?", "radio", true),
          q("PPM00000563", "Terpapar asap rokok dalam 1 bulan terakhir?", "radio", true),
          q("PPM00000402", "Riwayat kanker paru pada keluarga?", "radio", true),
          q("PPM00000564", "Gejala batuk lama/berdarah/sesak/nyeri dada/benjolan leher?", "radio", true),
          q("PPM00000565", "Riwayat penyakit TBC atau PPOK?", "radio", true)
        ]
      },
      {
        name: "Faktor Risiko Kanker Usus",
        source: "Mandiri",
        questions: [
          q("PPM00000175", "Keluarga menderita kanker kolorektal/usus?", "radio", true),
          q("PPM00000288", "Apakah Anda merokok?", "radio", true),
          q("PPM00000254", "Usia - skor APCS", "radio", true),
          q("PPM00000255", "Jenis Kelamin - skor APCS", "radio", false)
        ]
      },
      TB_DEWASA_MANDIRI,
      JIWA_DEWASA_MANDIRI,
      AKTIVITAS_DEWASA_MANDIRI,
      HATI_MANDIRI,
      {
        name: "Skrining Kanker Paru (Usia >= 45 thn)",
        source: "Nakes",
        questions: [
          q("PPM00000289", "Jenis Kelamin - skor APCS", "radio", true),
          q("PPM00000290", "Usia - skor APCS", "radio", true),
          q("PPM00000017", "Pernah didiagnosis/menderita kanker?", "radio", true),
          q("PPM00000028", "Keluarga didiagnosis/menderita kanker?", "radio", false),
          q("PPM00000291", "Riwayat merokok/paparan asap rokok", "radio", true),
          q("PPM00000041", "Tempat kerja mengandung zat karsinogenik?", "radio", true),
          q("PPM00000050", "Lingkungan tempat tinggal berpotensi tinggi?", "radio", true),
          q("PPM00000055", "Lingkungan dalam rumah tidak sehat?", "radio", true),
          q("PPM00000057", "Pernah didiagnosis penyakit paru kronik?", "radio", false),
          q("PPM00000084", "Foto Torax", "radio", false)
        ]
      },
      KARIES_DEWASA,
      PERIODONTAL_DEWASA,
      {
        name: "Pemeriksaan Lanjutan Kanker Usus",
        source: "Nakes",
        questions: [
          q("PPM00000076", "Kesediaan diperiksa Colok Dubur", "radio", true),
          q("PPM00000105", "Colok Dubur (bila bersedia)", "radio", false),
          q("PPM00000114", "Hasil pemeriksaan Darah Samar (bila bersedia)", "radio", false)
        ]
      },
      {
        name: "Pemeriksaan PPOK (Skrining PUMA)",
        source: "Nakes",
        questions: [
          q("PPM00000265", "Usia - skor PUMA", "radio", true),
          q("PPM00000250", "Sedang/mempunyai riwayat merokok?", "radio", true),
          q("PPM00000088", "Napas pendek saat berjalan cepat/menanjak?", "radio", true),
          q("PPM00000100", "Dahak dari paru saat tidak flu?", "radio", true),
          q("PPM00000104", "Batuk saat tidak menderita selesma/flu?", "radio", true),
          q("PPM00000107", "Pernah diminta spirometri / peak flow meter?", "radio", true)
        ]
      },
      KUSTA_FORM,
      FRAMBUSIA_FORM,
      SKABIES_FORM,
      CO_FORM,
      {
        name: "Gizi (BB - TB - Lingkar Perut) Laki-laki",
        source: "Nakes",
        questions: [
          q("PPM00000248", "Berat Badan (Kg)", "number", true),
          q("PPM00000086", "Pengukuran Tinggi Badan (cm)", "number", true),
          q("PPM00000202", "Pengukuran Lingkar Perut", "number", true)
        ]
      },
      TEKANAN_DARAH_DEWASA,
      GULA_DEWASA_NAKES,
      {
        name: "1. SKILAS Penurunan Kognitif - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000037", "Dapat mengingat tiga kata (bunga, pintu, nasi)?", "radio", true),
          q("PPM00000066", "Mengetahui tanggal & lokasi saat ini?", "radio", true),
          q("PPM00000085", "Dapat mengingat tiga kata sebelumnya?", "radio", true)
        ]
      },
      { name: "2. SKILAS Mobilisasi - Lansia", source: "Nakes", questions: [q("PPM00000122", "Tes Berdiri dari kursi 5x dalam 14 detik?", "radio", true)] },
      {
        name: "3. SKILAS Malnutrisi",
        source: "Nakes",
        questions: [
          q("PPM00000126", "Berat badan berkurang > 3 kg dalam 3 bulan terakhir?", "radio", true),
          q("PPM00000128", "Hilang nafsu makan / kesulitan makan?", "radio", true),
          q("PPM00000129", "Ukuran lingkar lengan atas (LiLA) < 21 cm?", "radio", true)
        ]
      },
      {
        name: "4. SKILAS Pemeriksaan Gejala Depresi - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000139", "Merasa sedih, tertekan, atau putus asa (2 minggu)?", "radio", true),
          q("PPM00000141", "Sedikit minat/kesenangan melakukan sesuatu (2 minggu)?", "radio", true)
        ]
      },
      {
        name: "5. Barthel Index - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000146", "Mengendalikan rangsang BAB", "dropdown", true),
          q("PPM00000148", "Mengendalikan rangsang BAK", "dropdown", true),
          q("PPM00000150", "Membersihkan diri", "dropdown", true),
          q("PPM00000152", "Penggunaan jamban", "radio", true),
          q("PPM00000154", "Makan dan Minum", "dropdown", true),
          q("PPM00000155", "Berubah sikap dari berbaring ke duduk", "dropdown", true),
          q("PPM00000156", "Berpindah/berjalan", "dropdown", true),
          q("PPM00000157", "Memakai baju", "dropdown", true),
          q("PPM00000158", "Naik turun tangga", "dropdown", true),
          q("PPM00000159", "Mandi", "dropdown", true)
        ]
      },
      {
        name: "6a. Mini Cog-Clock Draw - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000269", "Mengingat 3 kata (Mini Cog)", "radio", false),
          q("PPM00000115", "Menggambar jam pukul 11:10", "radio", false),
          q("PPM00000108", "Mengulang 3 kata yang disebutkan", "radio", false)
        ]
      },
      {
        name: "6b. AD-8 INA - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000116", "Kesulitan membuat keputusan?", "dropdown", false),
          q("PPM00000117", "Tidak menekuni hobi sebelumnya?", "dropdown", false),
          q("PPM00000118", "Mengulang-ulang pertanyaan/cerita yang sama?", "dropdown", false),
          q("PPM00000119", "Kesulitan belajar menggunakan peralatan?", "dropdown", false),
          q("PPM00000120", "Lupa nama bulan atau tahun?", "dropdown", false),
          q("PPM00000121", "Kesulitan mengatur keuangan?", "dropdown", false),
          q("PPM00000123", "Kesulitan mengingat janji?", "dropdown", false),
          q("PPM00000124", "Gangguan memori & pemikiran konsisten?", "dropdown", false)
        ]
      },
      {
        name: "7. Mobilisasi - SPPB",
        source: "Nakes",
        questions: [
          q("PPM00000125", "Tes keseimbangan: berdiri berdampingan 10 detik", "dropdown", false),
          q("PPM00000127", "Tes keseimbangan: berdiri semi tandem 10 detik", "radio", false),
          q("PPM00000130", "Tes keseimbangan: berdiri tandem 10 detik", "radio", false),
          q("PPM00000132", "Tes kecepatan berjalan 4 meter", "radio", false),
          q("PPM00000133", "Tes berdiri dari kursi 5 kali", "radio", false)
        ]
      },
      {
        name: "8. Malnutrisi Lanjutan (MNA-SF)",
        source: "Nakes",
        questions: [
          q("PPM00000131", "Penurunan asupan makanan 3 bulan terakhir?", "dropdown", false),
          q("PPM00000134", "Penurunan berat badan 3 bulan terakhir?", "dropdown", false),
          q("PPM00000136", "Kemampuan melakukan mobilitas?", "dropdown", false),
          q("PPM00000137", "Menderita stress psikologis / penyakit akut?", "radio", false),
          q("PPM00000138", "Mengalami masalah neuropsikologis?", "dropdown", false),
          q("PPM00000140", "Nilai IMT (Indeks Massa Tubuh)?", "dropdown", false),
          q("PPM00000143", "Lingkar Betis (jika tidak ada IMT)?", "dropdown", false)
        ]
      },
      {
        name: "9. Gejala Depresi Lanjutan - Lansia",
        source: "Nakes",
        questions: [
          q("PPM00000142", "Apakah pada dasarnya puas dengan kehidupan?", "radio", true),
          q("PPM00000149", "Apakah Anda sering merasa bosan?", "radio", false),
          q("PPM00000151", "Apakah Anda sering merasa tidak berdaya?", "radio", false),
          q("PPM00000153", "Apakah Anda merasa tidak berharga saat ini?", "radio", false)
        ]
      },
      HEPATITIS_NAKES,
      FIBROSIS_HATI,
      {
        name: "Skrining Fungsi Ginjal Laki-Laki",
        source: "Nakes",
        questions: [
          q("PPM00000112", "Hasil Pemeriksaan Kreatinin", "number", true),
          q("PPM00000099", "Hasil Pemeriksaan Ureum", "number", true),
          q("PPM00000691", "Usia", "number", true),
          q("PPM00000761", "Nilai e-LFG (CKD-EPI)", "number", true)
        ]
      },
      { name: "Skrining Kerusakan Ginjal", source: "Nakes", questions: [q("PPM00000595", "Konsentrasi Albumin Urin", "number", true), q("PPM00000596", "Konsentrasi Kreatinin Urin", "number", true)] },
      {
        name: "POCT Lipid Panel",
        source: "Nakes",
        questions: [
          q("PPM00000010", "Kolesterol Total", "number", false),
          q("PPM00000021", "HDL", "number", false),
          q("PPM00000026", "LDL", "number", false),
          q("PPM00000029", "Trigliserida", "number", false)
        ]
      },
      TB_XRAY_DEWASA,
      TB_DEWASA_NAKES,
      { name: "Hasil Pemeriksaan - Skrining Jantung", source: "Nakes", questions: [q("PPM00000200", "Hasil Pemeriksaan EKG", "radio", false), q("PPM00000034", "Pemeriksaan EKG (detail)", "radio", false)] },
      {
        name: "Skrining Telinga dan Mata (>= 40 tahun)",
        source: "Nakes",
        questions: [
          q("PPM00000559", "Pemeriksaan Telinga Luar (serumen impaksi)?", "radio", true),
          q("PPM00000560", "Pemeriksaan Telinga Luar (infeksi telinga)?", "radio", true),
          q("PPM00000020", "Hasil pemeriksaan tajam pendengaran", "radio", true),
          q("PPM00000040", "Hasil skrining tajam penglihatan?", "radio", true),
          q("PPM00000072", "Hasil pemeriksaan pupil (katarak)", "radio", false)
        ]
      }
    ]
  }
];
