import {
  DETAIL_SCREENING_URL,
  FORM_GET_ONE_URL,
  FORM_SUBMIT_TATALAKSANA_URL,
  formApiPost,
  mapFieldRulesToFormResult,
  parsePemeriksaanLink,
  postSsiWithRetry,
  resolveRegId
} from "../pelayananApi.js";

const DETAIL_TATALAKSANA_URL = "/api/pkg/ssi/detail-tatalaksana";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function normStr(val) {
  return String(val ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function getDefaultExecutionDate(patient, detailData) {
  const candidates = [
    patient?.attendDate,
    detailData?.screening_date,
    detailData?.treatment?.attend_date
  ];
  for (const c of candidates) {
    const s = String(c || "").trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith("0001")) {
      return s;
    }
  }
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}

function matchesItemTarget(rulePemeriksaan, item) {
  const target = normStr(rulePemeriksaan);
  if (!target || target === "*" || target === "semua") return { matched: true, specificity: 0 };

  const haystacks = [
    item?.hasil_pemeriksaan,
    item?.hasil_pemeriksaan_label,
    item?.hasil_pemeriksaan_code,
    item?.form_layanan?.form_name,
    item?.form_layanan?.form_code,
    item?.form_layanan?.layanan_name
  ]
    .map(normStr)
    .filter(Boolean);

  const matched = haystacks.some(h => h.includes(target) || target.includes(h));
  return { matched, specificity: matched ? 2 : -1 };
}

function matchesItemResult(ruleHasil, item) {
  const target = normStr(ruleHasil);
  if (!target || target === "*" || target === "semua") return { matched: true, specificity: 0 };

  const haystacks = [
    item?.tatalaksana_name,
    item?.parameter?.hasil?.klasifikasi,
    item?.parameter?.name
  ]
    .map(normStr)
    .filter(Boolean);

  const matched = haystacks.some(h => h.includes(target) || target.includes(h));
  return { matched, specificity: matched ? 1 : -1 };
}

function toFieldRule(keyword, answer) {
  const ans = String(answer ?? "").trim();
  const normAns = normStr(ans);
  return {
    keyword: String(keyword || "").trim(),
    label: ans,
    labels: [ans],
    value: ans,
    // Jika jawaban Ya/Tidak, cocokkan juga dengan radiogroup/dropdown; jika angka/tanggal/teks bebas tetap tersedia di `value`
    type: normAns === "ya" || normAns === "tidak" ? "radio" : undefined
  };
}

/**
 * Susun fieldRules untuk 1 item tatalaksana:
 * 1. Aturan spesifik dari Excel yang cocok dengan pemeriksaan & hasil
 * 2. Aturan umum dari Excel (Pemeriksaan kosong / "*")
 * 3. Fallback default "seolah-olah sudah ditatalaksana" (Edukasi=Ya, Konseling=Ya, Kontrol/Rujuk=Tidak, Tanggal=defaultDate)
 */
export function buildTatalaksanaFieldRules(item, excelRules = [], defaultDate = "") {
  const matchedExcel = [];
  for (const r of excelRules || []) {
    const kw = String(r?.pertanyaan || r?.keyword || "").trim();
    const ans = String(r?.jawaban ?? r?.answer ?? "").trim();
    if (!kw || !ans) continue;

    const pMatch = matchesItemTarget(r.pemeriksaan, item);
    if (!pMatch.matched) continue;

    const hMatch = matchesItemResult(r.hasil, item);
    if (!hMatch.matched) continue;

    matchedExcel.push({
      rule: toFieldRule(kw, ans),
      specificity: pMatch.specificity + hMatch.specificity
    });
  }

  // Urutkan aturan paling spesifik dulu, lalu keyword terpanjang
  matchedExcel.sort((a, b) => {
    if (b.specificity !== a.specificity) return b.specificity - a.specificity;
    return (b.rule.keyword.length || 0) - (a.rule.keyword.length || 0);
  });

  // Deduplicate berdasarkan keyword yang sama (ambil yang paling spesifik)
  const dedupedExcel = [];
  const seenKw = new Set();
  for (const entry of matchedExcel) {
    const nk = normStr(entry.rule.keyword);
    if (seenKw.has(nk)) continue;
    seenKw.add(nk);
    dedupedExcel.push(entry.rule);
  }

  const defaultFallbacks = [
    toFieldRule("tanggal pelaksanaan", defaultDate),
    toFieldRule("tanggal", defaultDate),
    toFieldRule("sudah diberikan edukasi", "Ya"),
    toFieldRule("edukasi", "Ya"),
    toFieldRule("diberikan konseling", "Ya"),
    toFieldRule("konseling", "Ya"),
    toFieldRule("kontrol rutin atau rujuk", "Tidak"),
    toFieldRule("kontrol rutin", "Tidak"),
    toFieldRule("rujuk fktl", "Tidak"),
    toFieldRule("rujuk", "Tidak"),
    toFieldRule("dilakukan", "Ya"),
    toFieldRule("sudah", "Ya")
  ].filter(fb => !seenKw.has(normStr(fb.keyword)));

  return [...dedupedExcel, ...defaultFallbacks];
}

/**
 * Jalankan Tatalaksana Lanjutan 100% via API (tanpa DOM) untuk 1 pasien.
 */
export async function runTatalaksanaPatientApi(tabId, patient = {}, options = {}) {
  const {
    ckgUser,
    isSchool = false,
    excelRules = [],
    dryRun = false,
    interFormDelayMs = 350,
    onProgress = null
  } = options;

  const faskesCode = ckgUser?.faskesCode || ckgUser?.faskes_code || "";
  const userId = ckgUser?.user?.user_id || ckgUser?.user?.id || ckgUser?.userId || "";

  const regId = await resolveRegId(tabId, {
    regId: patient.reg_id || patient.regId,
    ticketNumber: patient.nomorTiket || patient.ticket_number,
    nik: patient.nik,
    faskesCode,
    userId,
    isSchool,
    screeningDate: patient.attendDate || null
  });

  // 1. Ambil detail skrining untuk memastikan faskes_code, program_code, dan is_have_tatalaksana
  const detailRes = await postSsiWithRetry(tabId, DETAIL_SCREENING_URL, { reg_id: regId });
  if (!detailRes.ok || !detailRes.body?.data) {
    throw new Error(detailRes.body?.message || detailRes.error || `Gagal mengambil detail pasien (${detailRes.status})`);
  }

  const detailData = detailRes.body.data;
  if (detailData.is_have_tatalaksana === false) {
    return {
      status: "skipped",
      reason: "Tidak memerlukan tatalaksana",
      regId,
      submittedCount: 0,
      totalItems: 0,
      failedForms: []
    };
  }

  const effectiveFaskes = detailData.faskes_code || faskesCode || "";
  const programCode = detailData.program_code || (isSchool ? "CKG_SEKOLAH" : "CKG");
  const defaultDate = getDefaultExecutionDate(patient, detailData);
  const screeningYear = defaultDate.slice(0, 4);

  // 2. Ambil daftar item tatalaksana dari /api/pkg/ssi/detail-tatalaksana
  const tatRes = await postSsiWithRetry(tabId, DETAIL_TATALAKSANA_URL, {
    screening_year: screeningYear,
    find_1: { faskes_code: effectiveFaskes, intervensi_id: "" },
    find_2: { faskes_code: effectiveFaskes, reg_id: regId, program_code: programCode }
  });

  if (!tatRes.ok || !tatRes.body?.data) {
    throw new Error(tatRes.body?.message || tatRes.error || `Gagal mengambil detail tatalaksana (${tatRes.status})`);
  }

  const allItems = Array.isArray(tatRes.body.data.tatalaksana) ? tatRes.body.data.tatalaksana : [];
  if (!allItems.length) {
    return {
      status: "skipped",
      reason: "Daftar tatalaksana kosong",
      regId,
      submittedCount: 0,
      totalItems: 0,
      failedForms: []
    };
  }

  const pendingItems = allItems.filter(item => {
    if (!item?.form_layanan?.form_link) return false;
    if (item?.form_layanan?.is_submit_form) return false;
    const st = normStr(item?.status);
    if (st.includes("selesai") || st.includes("sudah")) return false;
    return true;
  });

  if (!pendingItems.length) {
    return {
      status: "already-done",
      reason: "Semua item tatalaksana sudah selesai",
      regId,
      submittedCount: 0,
      totalItems: allItems.length,
      failedForms: []
    };
  }

  const submittedForms = [];
  const failedForms = [];

  for (let i = 0; i < pendingItems.length; i++) {
    const item = pendingItems[i];
    const itemName = item.hasil_pemeriksaan || item.hasil_pemeriksaan_label || item.tatalaksana_name || `Item ${i + 1}`;
    if (typeof onProgress === "function") {
      onProgress({
        step: i + 1,
        total: pendingItems.length,
        itemName
      });
    }

    try {
      const { pageId, program_code, sub_program_code, ctx, mitra } = parsePemeriksaanLink(item.form_layanan.form_link);
      const startDate = new Date().toISOString();

      const getOnePayload = ctx ? { id: pageId, ctx } : { id: pageId };
      const formResp = await formApiPost(FORM_GET_ONE_URL, getOnePayload);
      const formData = formResp?.data;
      if (!formResp?.success || !formData?.form_json) {
        throw new Error(formResp?.message || `form_json kosong untuk ${itemName}`);
      }

      const fieldRules = buildTatalaksanaFieldRules(item, excelRules, defaultDate);
      const { formResult } = mapFieldRulesToFormResult(formData.form_json, formData.form_result, fieldRules);

      if (dryRun) {
        submittedForms.push(itemName);
        await sleep(100);
        continue;
      }

      const submitPayload = {
        id: pageId,
        program_code: String(formData.program_code || program_code || "tatalaksana"),
        sub_program_code: formData.sub_program_code || sub_program_code || "",
        start_date: startDate,
        end_date: new Date().toISOString(),
        form_result: formResult
      };
      if (mitra) submitPayload.mitra = mitra;

      const submitResp = await formApiPost(FORM_SUBMIT_TATALAKSANA_URL, submitPayload);
      if (!submitResp?.success) {
        throw new Error(submitResp?.message || `intervensi-form-submit gagal untuk ${itemName}`);
      }

      submittedForms.push(itemName);
      if (i < pendingItems.length - 1) {
        await sleep(interFormDelayMs + Math.floor(Math.random() * 200));
      }
    } catch (err) {
      console.error(`[tatalaksanaApi] Gagal memproses "${itemName}":`, err);
      failedForms.push({ name: itemName, error: err.message });
    }
  }

  if (failedForms.length > 0) {
    return {
      status: submittedForms.length > 0 ? "partial" : "error",
      regId,
      submittedCount: submittedForms.length,
      totalItems: allItems.length,
      failedForms
    };
  }

  return {
    status: "done",
    regId,
    submittedCount: submittedForms.length,
    totalItems: allItems.length,
    failedForms: []
  };
}
