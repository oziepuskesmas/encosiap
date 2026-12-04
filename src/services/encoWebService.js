const ENCO_WEB_BASE = "https://enco.web.id";
const STORAGE_KEY = "enco_web_session";
const DEVICE_KEY = "enco_web_device_id";
let cachedIpv4 = "";
let cachedIpv4At = 0;

async function getPublicIpv4() {
  if (cachedIpv4 && Date.now() - cachedIpv4At < 300000) return cachedIpv4;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch("https://api.ipify.org?format=json", { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const ip = String(data?.ip || "").trim();
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
        cachedIpv4 = ip;
        cachedIpv4At = Date.now();
        return ip;
      }
    }
  } catch (_) {}
  return cachedIpv4 || "";
}

export async function getEncoWebDeviceId() {
  const data = await chrome.storage.local.get([DEVICE_KEY]);
  if (data[DEVICE_KEY]) return data[DEVICE_KEY];
  const id = "ext-" + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
  await chrome.storage.local.set({ [DEVICE_KEY]: id });
  return id;
}

export async function getLoggedEncoWebSession() {
  const data = await chrome.storage.local.get([STORAGE_KEY]);
  return data[STORAGE_KEY] || null;
}

export async function logoutEncoWeb({ notifyServer = false } = {}) {
  if (notifyServer) {
    try {
      const session = await getLoggedEncoWebSession();
      if (session?.token) {
        await fetch(`${ENCO_WEB_BASE}/api/saas/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.token}` }
        });
      }
    } catch (_) {}
  }
  await chrome.storage.local.remove([STORAGE_KEY]);
}

export async function loginEncoWeb(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  if (!cleanEmail || !cleanPass) {
    return { success: false, error: "Email dan password wajib diisi." };
  }

  try {
    const [deviceId, clientIpv4] = await Promise.all([getEncoWebDeviceId(), getPublicIpv4()]);
    const headers = { "Content-Type": "application/json" };
    if (clientIpv4) headers["X-Client-IPv4"] = clientIpv4;
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: cleanEmail,
        password: cleanPass,
        device_id: deviceId,
        device_name: "ENCO Chrome Extension",
        ...(clientIpv4 ? { client_ipv4: clientIpv4 } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || `Login gagal (${res.status})` };
    }
    if (data.entitlement && !data.entitlement.canOperate) {
      return {
        success: false,
        error: `Paket ${data.tenant?.name || "akun Anda"} berstatus ${data.entitlement.status}. Silakan perpanjang paket di enco.web.id.`
      };
    }

    const session = {
      token: data.token,
      user: data.user,
      tenant: data.tenant,
      entitlement: data.entitlement,
      logged_at: new Date().toISOString()
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: session });
    return { success: true, session };
  } catch (err) {
    return { success: false, error: `Gagal terhubung ke enco.web.id: ${err.message}` };
  }
}

export async function refreshEncoWebEntitlement() {
  const session = await getLoggedEncoWebSession();
  if (!session?.token) return { ok: false, unauthorized: true, canOperate: false, error: "Belum login." };

  try {
    const clientIpv4 = await getPublicIpv4();
    const headers = { Authorization: `Bearer ${session.token}` };
    if (clientIpv4) headers["X-Client-IPv4"] = clientIpv4;
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/entitlement`, { headers });
    if (res.status === 401) {
      await logoutEncoWeb();
      return { ok: false, unauthorized: true, canOperate: false, error: "Sesi berakhir. Silakan login ulang." };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { ok: false, canOperate: false, error: data.error || "Gagal memeriksa lisensi." };
    }
    const updated = { ...session, user: data.user, tenant: data.tenant, entitlement: data.entitlement };
    await chrome.storage.local.set({ [STORAGE_KEY]: updated });
    return {
      ok: true,
      canOperate: Boolean(data.entitlement?.canOperate),
      entitlement: data.entitlement,
      user: data.user,
      session: updated
    };
  } catch (err) {
    return { ok: true, canOperate: Boolean(session.entitlement?.canOperate), session };
  }
}

export async function syncEntryToEncoWeb(patientObj = {}) {
  const session = await getLoggedEncoWebSession();
  if (!session?.token) return false;
  try {
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/entries`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`
      },
      body: JSON.stringify({
        nik: patientObj.nik || "",
        nama: patientObj.nama || "",
        kategori: patientObj.kategori || "UMUM",
        no_tiket: patientObj.no_tiket || "",
        status_pendaftaran: patientObj.status_pendaftaran || "",
        status_pelayanan: patientObj.status_pelayanan || "",
        tanggal_daftar: patientObj.tanggal_daftar || "",
        tanggal_pelayanan: patientObj.tanggal_pelayanan || "",
        details: patientObj.keterangan || ""
      })
    });
    if (res.status === 401) {
      await logoutEncoWeb();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncSessionToEncoWeb(logObj = {}) {
  const session = await getLoggedEncoWebSession();
  if (!session?.token) return false;
  try {
    await fetch(`${ENCO_WEB_BASE}/api/saas/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`
      },
      body: JSON.stringify({
        menu: logObj.menu || "otomasi",
        file_name: logObj.fileName || "",
        category: logObj.category || "UMUM",
        total: Number(logObj.total || 0),
        berhasil: Number(logObj.berhasil || 0),
        gagal: Number(logObj.gagal || 0),
        pernah_input: Number(logObj.pernahInput || 0)
      })
    });
    return true;
  } catch {
    return false;
  }
}
