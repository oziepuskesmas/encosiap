const ENCO_WEB_BASE = "https://tokozie.web.id";
const STORAGE_KEY = "enco_web_session";
const DEVICE_KEY = "enco_web_device_id";
const HWID_KEY = "enco_web_device_hwid";
let cachedIpv4 = "";
let cachedIpv4At = 0;
let cachedClientProfile = null;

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
  const isDesktop = typeof window !== "undefined" && Boolean(window.__ENCO_DESKTOP__);
  const isApk = !isDesktop && typeof window !== "undefined" && Boolean(window.__ENCO_ANDROID__);
  const prefix = isDesktop ? "dsk-" : isApk ? "apk-" : "ext-";
  const id = prefix + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
  await chrome.storage.local.set({ [DEVICE_KEY]: id });
  return id;
}

async function computeDesktopHwid() {
  try {
    let glRenderer = "";
    try {
      if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
        if (gl) {
          const dbg = gl.getExtension("WEBGL_debug_renderer_info");
          if (dbg) glRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
        }
      }
    } catch (_) {}
    const parts = [
      navigator?.platform || "",
      String(navigator?.hardwareConcurrency || ""),
      String(navigator?.deviceMemory || ""),
      typeof screen !== "undefined" ? `${screen.width || 0}x${screen.height || 0}x${screen.colorDepth || 0}` : "",
      Intl.DateTimeFormat().resolvedOptions().timeZone || "",
      glRenderer
    ];
    const encoded = new TextEncoder().encode(parts.join("|"));
    const dig = await crypto.subtle.digest("SHA-256", encoded);
    const hex = Array.from(new Uint8Array(dig), b => b.toString(16).padStart(2, "0")).join("").slice(0, 20).toUpperCase();
    return `PC-${hex}`;
  } catch (_) {
    return "";
  }
}

export async function getEncoWebClientProfile() {
  if (cachedClientProfile && cachedClientProfile.deviceName && cachedClientProfile.hwid) {
    return cachedClientProfile;
  }

  const isDesktop = typeof window !== "undefined" && Boolean(window.__ENCO_DESKTOP__);
  const isApk = !isDesktop && typeof window !== "undefined" && Boolean(window.__ENCO_ANDROID__);
  const ua = typeof navigator !== "undefined" ? String(navigator.userAgent || "") : "";

  if (isDesktop) {
    const deskBridge = window.encoDesktop;
    if (deskBridge?.getAppInfo) {
      try {
        const info = await deskBridge.getAppInfo();
        const deviceName = String(info?.deviceName || "").trim();
        const hwid = String(info?.hwid || "").trim();
        if (deviceName || hwid) {
          cachedClientProfile = {
            deviceName: deviceName || "Windows PC · ENCO Desktop",
            hwid: hwid || (await computeDesktopHwid()) || (await getEncoWebDeviceId()),
            clientType: "DESKTOP",
            userAgent: ua || "ENCO-Desktop/Electron"
          };
          await chrome.storage.local.set({ [HWID_KEY]: cachedClientProfile.hwid }).catch(() => {});
          return cachedClientProfile;
        }
      } catch (_) {}
    }
    const hwid = (await computeDesktopHwid()) || (await getEncoWebDeviceId());
    cachedClientProfile = {
      deviceName: "Windows PC · ENCO Desktop",
      hwid,
      clientType: "DESKTOP",
      userAgent: ua || "ENCO-Desktop/Electron"
    };
    return cachedClientProfile;
  }

  if (isApk) {
    const encoNative = window.Capacitor?.Plugins?.EncoNative;
    if (encoNative?.getAppInfo) {
      try {
        const info = await encoNative.getAppInfo();
        const deviceName = String(info?.deviceName || "").trim();
        const hwid = String(info?.hwid || "").trim();
        if (deviceName || hwid) {
          cachedClientProfile = {
            deviceName: deviceName || "Android APK",
            hwid: hwid || (await getEncoWebDeviceId()),
            clientType: "APK",
            userAgent: ua
          };
          await chrome.storage.local.set({ [HWID_KEY]: cachedClientProfile.hwid }).catch(() => {});
          return cachedClientProfile;
        }
      } catch (_) {}
    }
    const m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const stored = await chrome.storage.local.get([HWID_KEY]).catch(() => ({}));
    const hwid = stored[HWID_KEY] || (await getEncoWebDeviceId());
    cachedClientProfile = {
      deviceName: m ? `${m[1].trim()} (Android)` : "Android Device",
      hwid,
      clientType: "APK",
      userAgent: ua
    };
    return cachedClientProfile;
  }

  let browser = "Chrome";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
  else if (/Brave/i.test(ua) || navigator?.brave) browser = "Brave";

  let deviceName = "";
  try {
    if (navigator?.userAgentData?.getHighEntropyValues) {
      const hints = await navigator.userAgentData.getHighEntropyValues(["model", "platform", "platformVersion", "architecture"]);
      const plat = String(hints?.platform || navigator.userAgentData.platform || "").trim();
      const model = String(hints?.model || "").trim();
      if (plat === "Windows") {
        const major = parseInt(String(hints?.platformVersion || "0").split(".")[0], 10) || 0;
        deviceName = `${major >= 13 ? "Windows 11 PC" : "Windows PC"} · ${browser}`;
      } else if (plat === "macOS") {
        deviceName = `macOS Desktop · ${browser}`;
      } else if (plat === "Chrome OS" || plat === "ChromeOS") {
        deviceName = `${model || "Chromebook"} · ${browser}`;
      } else if (plat === "Linux") {
        deviceName = `Linux Desktop · ${browser}`;
      } else if (plat === "Android") {
        deviceName = `${model || "Android"} · ${browser}`;
      } else if (plat) {
        deviceName = `${plat} Desktop · ${browser}`;
      }
    }
  } catch (_) {}

  if (!deviceName) {
    if (/Windows NT/i.test(ua)) deviceName = `Windows PC · ${browser}`;
    else if (/Macintosh|Mac OS X/i.test(ua)) deviceName = `macOS Desktop · ${browser}`;
    else if (/CrOS/i.test(ua)) deviceName = `Chromebook · ${browser}`;
    else if (/Linux/i.test(ua)) deviceName = `Linux Desktop · ${browser}`;
    else deviceName = `Desktop Browser · ${browser}`;
  }

  let hwid = await computeDesktopHwid();
  if (!hwid) {
    const stored = await chrome.storage.local.get([HWID_KEY]).catch(() => ({}));
    hwid = stored[HWID_KEY] || (await getEncoWebDeviceId());
  }
  await chrome.storage.local.set({ [HWID_KEY]: hwid }).catch(() => {});

  cachedClientProfile = {
    deviceName,
    hwid,
    clientType: "EXTENSION",
    userAgent: ua
  };
  return cachedClientProfile;
}

export async function getLoggedEncoWebSession() {
  const data = await chrome.storage.local.get([STORAGE_KEY]);
  return data[STORAGE_KEY] || null;
}

export async function logoutEncoWeb({ notifyServer = true } = {}) {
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

export async function loginEncoWeb(email, password, options = {}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  const forceKick = Boolean(options && options.forceKick);
  if (!cleanEmail || !cleanPass) {
    return { success: false, error: "Email dan password wajib diisi." };
  }

  try {
    const [deviceId, clientIpv4, clientProfile] = await Promise.all([
      getEncoWebDeviceId(),
      getPublicIpv4(),
      getEncoWebClientProfile()
    ]);
    const headers = {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
      "X-Device-Name": clientProfile.deviceName,
      "X-Device-HWID": clientProfile.hwid,
      "X-Client-Type": clientProfile.clientType
    };
    if (clientIpv4) headers["X-Client-IPv4"] = clientIpv4;
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: cleanEmail,
        password: cleanPass,
        device_id: deviceId,
        device_name: clientProfile.deviceName,
        hwid: clientProfile.hwid,
        client_type: clientProfile.clientType,
        user_agent: clientProfile.userAgent,
        ...(forceKick ? { force_kick: true } : {}),
        ...(clientIpv4 ? { client_ipv4: clientIpv4 } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return {
        success: false,
        code: data.code || "",
        canForceKick: Boolean(data.canForceKick),
        activeDevices: Array.isArray(data.activeDevices) ? data.activeDevices : [],
        banned_by: data.banned_by || "",
        reason: data.reason || "",
        error: data.error || `Login gagal (${res.status})`
      };
    }
    if (data.entitlement && !data.entitlement.canOperate) {
      if (data.entitlement.isExpired) {
        return {
          success: false,
          code: "SUBSCRIPTION_EXPIRED",
          expired: true,
          error: "Masa Aktif Sudah Habis, Silahkan Perpanjang Masa Aktif Apabila Ingin Menggunakan Lagi"
        };
      }
      return {
        success: false,
        code: "ACCOUNT_SUSPENDED",
        error: `Paket ${data.tenant?.name || "akun Anda"} berstatus ${data.entitlement.status}. Silakan perpanjang paket di tokozie.web.id.`
      };
    }

    const annList = Array.isArray(data.announcements)
      ? data.announcements
      : (data.announcement ? [data.announcement] : []);
    const session = {
      token: data.token,
      user: data.user,
      tenant: data.tenant,
      entitlement: data.entitlement,
      announcement: data.announcement || annList[0] || null,
      announcements: annList,
      logged_at: new Date().toISOString()
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: session });
    return { success: true, session, announcement: session.announcement, announcements: annList };
  } catch (err) {
    return { success: false, error: `Gagal terhubung ke tokozie.web.id: ${err.message}` };
  }
}

export async function refreshEncoWebEntitlement() {
  const session = await getLoggedEncoWebSession();
  if (!session?.token) return { ok: false, unauthorized: true, canOperate: false, error: "Belum login." };

  try {
    const [deviceId, clientIpv4, clientProfile] = await Promise.all([
      getEncoWebDeviceId(),
      getPublicIpv4(),
      getEncoWebClientProfile()
    ]);
    const headers = {
      Authorization: `Bearer ${session.token}`,
      "X-Device-Id": deviceId,
      "X-Device-Name": clientProfile.deviceName,
      "X-Device-HWID": clientProfile.hwid,
      "X-Client-Type": clientProfile.clientType
    };
    if (clientIpv4) headers["X-Client-IPv4"] = clientIpv4;
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/entitlement`, { headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await logoutEncoWeb();
      return {
        ok: false,
        unauthorized: true,
        canOperate: false,
        code: data?.code || "UNAUTHORIZED",
        kicked_by: data?.kicked_by || "",
        error: data?.error || "Sesi berakhir. Silakan login ulang."
      };
    }
    if (res.status === 403 && /BANNED|SUSPENDED/i.test(data?.code || "")) {
      await logoutEncoWeb();
      return {
        ok: false,
        unauthorized: true,
        canOperate: false,
        code: data.code,
        banned_by: data.banned_by || "",
        reason: data.reason || "",
        error: data.error || "Akun Anda di Banned Oleh Super Admin\nReason: Tidak ada keterangan"
      };
    }
    if (!res.ok || !data.success) {
      return { ok: false, canOperate: false, error: data.error || "Gagal memeriksa lisensi." };
    }
    const annList = Array.isArray(data.announcements)
      ? data.announcements
      : (data.announcement ? [data.announcement] : []);
    const updated = {
      ...session,
      user: data.user,
      tenant: data.tenant,
      entitlement: data.entitlement,
      announcement: data.announcement || annList[0] || null,
      announcements: annList
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: updated });
    const canOp = Boolean(data.entitlement?.canOperate);
    const isExp = Boolean(data.entitlement?.isExpired);
    const isSusp = Boolean(data.entitlement?.isSuspended);
    let opError = "";
    let opCode = "";
    if (!canOp) {
      if (isExp) {
        opCode = "SUBSCRIPTION_EXPIRED";
        opError = "Masa Aktif Sudah Habis, Silahkan Perpanjang Masa Aktif Apabila Ingin Menggunakan Lagi";
      } else if (isSusp) {
        opCode = "ACCOUNT_SUSPENDED";
        opError = "Akun Anda di Banned Oleh Super Admin\nReason: Akun dinonaktifkan";
      }
    }
    return {
      ok: true,
      canOperate: canOp,
      expired: isExp,
      suspended: isSusp,
      code: opCode,
      error: opError,
      entitlement: data.entitlement,
      user: data.user,
      announcement: updated.announcement,
      announcements: annList,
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
    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/sync-patient`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`
      },
      body: JSON.stringify({
        nik: patientObj.nik || "",
        nama: patientObj.nama || patientObj.name || "",
        kategori: patientObj.kategori || patientObj.category || "UMUM",
        no_tiket: patientObj.no_tiket || patientObj.nomorTiket || "",
        status_pendaftaran: patientObj.status_pendaftaran || "Sudah Terdaftar",
        status_pelayanan: patientObj.status_pelayanan || "",
        tanggal_daftar: patientObj.tanggal_daftar || "",
        tanggal_pelayanan: patientObj.tanggal_pelayanan || patientObj.attendDate || "",
        petugas_enco: patientObj.petugas_enco || session.user?.full_name || "",
        raw_details: patientObj.raw_details || patientObj.details || null
      })
    });
    if (res.status === 401) {
      await logoutEncoWeb();
      return false;
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncEntriesBatchToEncoWeb(patients = []) {
  const session = await getLoggedEncoWebSession();
  if (!session?.token) {
    return { ok: false, error: "Belum login akun ENCO." };
  }
  const cleanList = Array.isArray(patients) ? patients.filter(p => p && (p.nik || p.nama || p.no_tiket || p.nomorTiket)) : [];
  if (!cleanList.length) {
    return { ok: true, inserted: 0, updated: 0, total: 0 };
  }

  let inserted = 0;
  let updated = 0;
  const CHUNK_SIZE = 50;
  for (let i = 0; i < cleanList.length; i += CHUNK_SIZE) {
    const chunk = cleanList.slice(i, i + CHUNK_SIZE).map(p => ({
      nik: p.nik || "",
      nama: p.nama || p.name || "",
      kategori: p.kategori || p.category || "UMUM",
      no_tiket: p.no_tiket || p.nomorTiket || "",
      status_pendaftaran: p.status_pendaftaran || "Sudah Terdaftar",
      status_pelayanan: p.status_pelayanan || "Selesai Pelayanan",
      tanggal_daftar: p.tanggal_daftar || "",
      tanggal_pelayanan: p.tanggal_pelayanan || p.attendDate || "",
      petugas_enco: p.petugas_enco || session.user?.full_name || "",
      raw_details: p.raw_details || null
    }));

    const res = await fetch(`${ENCO_WEB_BASE}/api/saas/sync-patients-batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`
      },
      body: JSON.stringify({ patients: chunk })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await logoutEncoWeb();
      return { ok: false, unauthorized: true, error: data.error || "Sesi berakhir." };
    }
    if (!res.ok || !data.success) {
      return { ok: false, error: data.error || `Gagal sinkron ke server (${res.status})` };
    }
    inserted += Number(data.inserted || 0);
    updated += Number(data.updated || 0);
  }

  return { ok: true, inserted, updated, total: inserted + updated };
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

export async function fetchCkgAnnouncement() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch("https://ckgbankot.web.id/api/announcement", {
      cache: "no-store",
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const ann = json?.data;
    if (!ann || !ann.active) return null;
    return {
      id: `ckg-${ann.id || 1}-${ann.date || ""}-${ann.title || ""}`,
      title: ann.title || "Pengumuman Sistem",
      message: ann.content || "",
      level: "info",
      created_at: ann.date || new Date().toISOString()
    };
  } catch {
    return null;
  }
}
