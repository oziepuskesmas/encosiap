/**
 * main.js
 * Electron Main Process untuk ENCO Desktop Standalone (Windows .exe).
 * - Menyajikan aset lokal melalui protokol aman app://enco/ (Secure Context untuk WebCrypto HPKE & Tink)
 * - HTTP Client native Node.js dengan Cookie Jar persisten + header Chrome lengkap (0 tab browser, 0 CORS)
 * - backgroundThrottling: false agar antrean One-Stop CKG tetap jalan mulus meski jendela di-minimize
 */
const { app, BrowserWindow, ipcMain, protocol, dialog, shell, Tray, Menu, nativeImage, Notification } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const crypto = require("node:crypto");

const ASIK_ORIGIN = "https://sehatindonesiaku.kemkes.go.id";
const FORM_ORIGIN = "https://form.kemkes.go.id";
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Daftarkan skema app:// sebagai Secure Context SEBELUM app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

/* ── 1. Persistent Cookie Jar (Per-Host) ─────────────────────────────────── */
const cookieJar = new Map(); // host -> Map<name, { name, value, domain, path, secure, httpOnly, expires }>
const COOKIE_ATTR_NAMES = new Set([
  "path", "domain", "expires", "max-age", "samesite", "secure", "httponly", "priority", "partitioned"
]);

function getCookieFilePath() {
  return path.join(app.getPath("userData"), "asik-cookies.json");
}

function loadCookiesFromDisk() {
  try {
    const file = getCookieFilePath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const now = Date.now();
    for (const [host, entries] of Object.entries(raw || {})) {
      const m = new Map();
      for (const c of entries || []) {
        if (!c?.name) continue;
        if (c.expires && c.expires < now) continue;
        m.set(c.name, c);
      }
      if (m.size) cookieJar.set(host, m);
    }
  } catch (err) {
    console.warn("[ENCO Desktop] loadCookiesFromDisk warning:", err.message);
  }
}

let saveCookieTimer = null;
function scheduleSaveCookies() {
  if (saveCookieTimer) clearTimeout(saveCookieTimer);
  saveCookieTimer = setTimeout(() => {
    saveCookieTimer = null;
    try {
      const obj = {};
      const now = Date.now();
      for (const [host, m] of cookieJar.entries()) {
        const list = [];
        for (const c of m.values()) {
          if (c.expires && c.expires < now) continue;
          list.push(c);
        }
        if (list.length) obj[host] = list;
      }
      fs.mkdirSync(app.getPath("userData"), { recursive: true });
      fs.writeFileSync(getCookieFilePath(), JSON.stringify(obj, null, 2), "utf8");
    } catch (err) {
      console.warn("[ENCO Desktop] saveCookies warning:", err.message);
    }
  }, 150);
}

function hostFromUrl(urlStr) {
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch (_) {
    return "sehatindonesiaku.kemkes.go.id";
  }
}

function getCookiesForUrl(urlStr) {
  const host = hostFromUrl(urlStr);
  const now = Date.now();
  const matched = new Map();
  for (const [jarHost, m] of cookieJar.entries()) {
    const cleanJar = jarHost.replace(/^\./, "");
    if (host === cleanJar || host.endsWith(`.${cleanJar}`)) {
      for (const [name, c] of m.entries()) {
        if (c.expires && c.expires < now) {
          m.delete(name);
          continue;
        }
        matched.set(name, c);
      }
    }
  }
  return [...matched.values()];
}

function buildCookieHeader(urlStr) {
  const list = getCookiesForUrl(urlStr);
  return list.map((c) => `${c.name}=${c.value}`).join("; ");
}

function setCookieEntry(urlStr, name, value, opts = {}) {
  const host = String(opts.domain || hostFromUrl(urlStr)).toLowerCase().replace(/^\./, "");
  if (!cookieJar.has(host)) cookieJar.set(host, new Map());
  const m = cookieJar.get(host);
  if (value === "" || opts.delete) {
    m.delete(name);
  } else {
    m.set(name, {
      name,
      value: String(value ?? ""),
      domain: host,
      path: opts.path || "/",
      secure: opts.secure !== false,
      httpOnly: Boolean(opts.httpOnly),
      expires: opts.expires || null
    });
  }
  scheduleSaveCookies();
}

function captureSetCookies(urlStr, setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders) || !setCookieHeaders.length) return;
  const defaultHost = hostFromUrl(urlStr);
  for (const raw of setCookieHeaders) {
    const parts = String(raw || "").split(";").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) continue;
    const eqIdx = parts[0].indexOf("=");
    if (eqIdx <= 0) continue;
    const name = parts[0].slice(0, eqIdx).trim();
    const value = parts[0].slice(eqIdx + 1).trim();
    if (!name || COOKIE_ATTR_NAMES.has(name.toLowerCase())) continue;

    let domain = defaultHost;
    let cookiePath = "/";
    let expires = null;
    let maxAgeZero = false;
    let httpOnly = false;
    let secure = true;

    for (let i = 1; i < parts.length; i++) {
      const [kRaw, ...vParts] = parts[i].split("=");
      const k = kRaw.trim().toLowerCase();
      const v = vParts.join("=").trim();
      if (k === "domain" && v) {
        const cand = v.replace(/^\./, "").toLowerCase();
        if (cand && (defaultHost === cand || defaultHost.endsWith(`.${cand}`))) {
          domain = cand;
        }
      }
      else if (k === "path" && v) cookiePath = v;
      else if (k === "httponly") httpOnly = true;
      else if (k === "secure") secure = true;
      else if (k === "max-age") {
        const sec = parseInt(v, 10);
        if (!Number.isNaN(sec)) {
          if (sec <= 0) maxAgeZero = true;
          else expires = Date.now() + sec * 1000;
        }
      } else if (k === "expires" && v) {
        const ts = Date.parse(v);
        if (!Number.isNaN(ts)) {
          if (ts <= Date.now()) maxAgeZero = true;
          else expires = ts;
        }
      }
    }

    setCookieEntry(urlStr, name, value, {
      domain,
      path: cookiePath,
      expires,
      httpOnly,
      secure,
      delete: maxAgeZero || value === ""
    });
  }
}

/* ── 2. Native Node HTTP Bridge (Zero CORS, Full Chrome Headers) ─────────── */
async function handleHttpRequest(_event, req = {}) {
  const urlStr = String(req.url || "");
  if (!/^https?:\/\//i.test(urlStr)) {
    throw new Error(`URL tidak valid: ${urlStr}`);
  }
  const method = String(req.method || "GET").toUpperCase();
  const headers = {};
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (v !== undefined && v !== null) headers[k] = String(v);
  }

  const hasHeader = (name) => {
    const low = name.toLowerCase();
    return Object.keys(headers).some((k) => k.toLowerCase() === low);
  };

  const isAsikApi = urlStr.startsWith(`${ASIK_ORIGIN}/`);
  const isFormApi = urlStr.startsWith(`${FORM_ORIGIN}/`);

  if (!hasHeader("User-Agent")) headers["User-Agent"] = CHROME_UA;
  if (!hasHeader("Accept-Language")) headers["Accept-Language"] = "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7";

  if (isAsikApi || isFormApi) {
    if (!hasHeader("Origin")) headers["Origin"] = ASIK_ORIGIN;
    if (!hasHeader("Referer")) {
      headers["Referer"] = isAsikApi ? `${ASIK_ORIGIN}/ckg-pelayanan` : `${ASIK_ORIGIN}/`;
    }
    if (!hasHeader("Sec-Fetch-Site")) {
      headers["Sec-Fetch-Site"] = isAsikApi ? "same-origin" : "same-site";
    }
    if (!hasHeader("Sec-Fetch-Mode")) headers["Sec-Fetch-Mode"] = "cors";
    if (!hasHeader("Sec-Fetch-Dest")) headers["Sec-Fetch-Dest"] = "empty";
  }

  if (req.includeCredentials !== false && !hasHeader("Cookie")) {
    const cookieHeader = buildCookieHeader(urlStr);
    if (cookieHeader) headers["Cookie"] = cookieHeader;
  }

  const timeoutMs = Math.max(5000, Number(req.timeoutMs) || 30000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  let body;
  if (method !== "GET" && method !== "HEAD" && req.bodyBase64 !== undefined && req.bodyBase64 !== null) {
    body = Buffer.from(req.bodyBase64, "base64");
  } else if (method !== "GET" && method !== "HEAD" && req.body !== undefined && req.body !== null) {
    body = req.body;
  }

  try {
    const res = await fetch(urlStr, {
      method,
      headers,
      body,
      redirect: req.redirect || "follow",
      signal: ctrl.signal
    });

    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    if (setCookies.length) captureSetCookies(res.url || urlStr, setCookies);

    const outHeaders = {};
    res.headers.forEach((v, k) => {
      if (k.toLowerCase() !== "set-cookie") outHeaders[k] = v;
    });

    const MAX_RESP_BYTES = 50 * 1024 * 1024;
    const contentLen = Number(res.headers.get("content-length") || 0);
    if (contentLen > MAX_RESP_BYTES) {
      throw new Error("Ukuran respons server melebihi batas maksimum (50 MB).");
    }
    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength > MAX_RESP_BYTES) {
      throw new Error("Ukuran respons server melebihi batas maksimum (50 MB).");
    }
    const bodyBase64 = Buffer.from(arrBuf).toString("base64");

    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText || "",
      url: res.url || urlStr,
      headers: outHeaders,
      bodyBase64
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error(`Timeout permintaan (${Math.round(timeoutMs / 1000)} dtk) ke ${urlStr}`);
      timeoutErr.name = "TimeoutError";
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/* ── 3. MIME Map untuk protokol lokal app://enco/ ────────────────────────── */
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv; charset=utf-8"
};

function registerAppProtocol() {
  const wwwRoot = path.join(__dirname, "www");
  protocol.handle("app", (request) => {
    try {
      const u = new URL(request.url);
      let relPath = decodeURIComponent(u.pathname || "/");
      if (relPath === "/" || relPath === "") relPath = "/index.html";
      const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "").replace(/^[/\\]+/, "");
      let filePath = path.join(wwwRoot, normalized);
      if (!filePath.startsWith(wwwRoot)) {
        return new Response("Forbidden", { status: 403 });
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        return new Response("Not Found", { status: 404 });
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || "application/octet-stream";
      const data = fs.readFileSync(filePath);
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": mime,
          "Cache-Control": "no-store"
        }
      });
    } catch (err) {
      return new Response(`Internal Error: ${err.message}`, { status: 500 });
    }
  });
}

/* ── 4. Main Window, System Tray & Machine Identity ─────────────────────── */
let mainWindow = null;
let appTray = null;
let isQuitting = false;
let isAutomationRunning = false;
let trayHintShown = false;

function getWindowsOsLabel() {
  if (process.platform !== "win32") return process.platform;
  const rel = String(os.release() || "");
  const parts = rel.split(".");
  const build = parseInt(parts[2] || "0", 10) || 0;
  if (parts[0] === "10" && build >= 22000) return "Windows 11";
  if (parts[0] === "10") return "Windows 10";
  return `Windows ${rel}`;
}

function getDesktopMachineIdentity() {
  const host = String(os.hostname() || "Windows-PC").trim();
  const osLabel = getWindowsOsLabel();
  const cpuModel = os.cpus?.()[0]?.model || "";
  const rawSeed = [host, process.platform, os.arch(), cpuModel, app.getPath("userData")].join("|");
  const hash = crypto.createHash("sha256").update(rawSeed).digest("hex").slice(0, 20).toUpperCase();
  return {
    version: app.getVersion(),
    userData: app.getPath("userData"),
    platform: process.platform,
    hostname: host,
    osLabel,
    deviceName: `${host} (${osLabel}) · ENCO Desktop`,
    hwid: `WIN-${hash}`
  };
}

function showDesktopNotification({ title = "ENCO Desktop", body = "" } = {}) {
  try {
    if (!Notification.isSupported()) return false;
    const iconPath = path.join(__dirname, "www", "icons", "icon128.png");
    const n = new Notification({
      title: String(title || "ENCO Desktop"),
      body: String(body || ""),
      icon: fs.existsSync(iconPath) ? iconPath : undefined
    });
    n.on("click", () => {
      if (mainWindow) {
        if (!mainWindow.isVisible()) mainWindow.show();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
    n.show();
    return true;
  } catch (_) {
    return false;
  }
}

function ensureSystemTray() {
  if (appTray) return appTray;
  const iconPath = path.join(__dirname, "www", "icons", "icon128.png");
  if (!fs.existsSync(iconPath)) return null;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    appTray = new Tray(img);
    appTray.setToolTip("ENCO Desktop — Entry CKG Otomatis");
    const rebuildMenu = () => {
      const visible = Boolean(mainWindow && mainWindow.isVisible());
      const menu = Menu.buildFromTemplate([
        {
          label: visible ? "Fokuskan ENCO Desktop" : "Buka ENCO Desktop",
          click: () => {
            if (!mainWindow) return;
            mainWindow.show();
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
          }
        },
        {
          label: "Sembunyikan ke System Tray",
          enabled: visible,
          click: () => {
            if (mainWindow) mainWindow.hide();
          }
        },
        { type: "separator" },
        {
          label: "Keluar Aplikasi",
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]);
      appTray.setContextMenu(menu);
    };
    rebuildMenu();
    appTray.on("click", () => {
      if (!mainWindow) return;
      if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      rebuildMenu();
    });
    appTray.on("right-click", rebuildMenu);
    return appTray;
  } catch (err) {
    console.warn("[ENCO Desktop] Tray init warning:", err?.message || err);
    return null;
  }
}

function hideWindowToTray(notifyReason = "") {
  ensureSystemTray();
  if (mainWindow) mainWindow.hide();
  if (!trayHintShown || notifyReason) {
    trayHintShown = true;
    showDesktopNotification({
      title: "ENCO Desktop Aktif di Background",
      body: notifyReason || "Aplikasi diminimize ke System Tray agar proses tetap berjalan lancar. Klik ikon ENCO di pojok kanan bawah untuk membuka kembali."
    });
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, "www", "icons", "icon128.png");
  mainWindow = new BrowserWindow({
    width: 1140,
    height: 740,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    title: "ENCO Desktop — Entry CKG Otomatis",
    backgroundColor: "#0b0e14",
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false
    }
  });

  // Cegah window.open melompat ke browser untuk situs ASIK
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url && /^https?:\/\//i.test(url) && !url.includes("sehatindonesiaku.kemkes.go.id")) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: "deny" };
  });

  mainWindow.loadURL("app://enco/index.html?panel=true");

  if (process.env.ENCO_DEVTOOLS === "1") {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }

  mainWindow.on("maximize", () => {
    mainWindow?.webContents?.send("enco:window-maximized-changed", true);
  });
  mainWindow.on("unmaximize", () => {
    mainWindow?.webContents?.send("enco:window-maximized-changed", false);
  });

  mainWindow.on("close", (e) => {
    if (!isQuitting && isAutomationRunning) {
      e.preventDefault();
      hideWindowToTray("Otomasi CKG masih berjalan di background. Aplikasi dipindahkan ke System Tray.");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  ensureSystemTray();
}

// Single-instance lock agar tidak ganda saat pengguna klik ikon 2x
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    loadCookiesFromDisk();
    registerAppProtocol();

    // IPC Handlers
    ipcMain.handle("enco:http-request", handleHttpRequest);

    ipcMain.handle("enco:cookies-get-all", (_ev, details = {}) => {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const list = getCookiesForUrl(url);
      if (details?.name) return list.filter((c) => c.name === details.name);
      return list;
    });

    ipcMain.handle("enco:cookies-set", (_ev, details = {}) => {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const name = String(details?.name || "");
      if (!name) return null;
      const value = String(details?.value ?? "");
      setCookieEntry(url, name, value, {
        domain: details?.domain,
        path: details?.path || "/",
        secure: details?.secure !== false,
        httpOnly: Boolean(details?.httpOnly)
      });
      return { name, value, path: details?.path || "/" };
    });

    ipcMain.handle("enco:cookies-remove", (_ev, details = {}) => {
      const url = details?.url || `${ASIK_ORIGIN}/`;
      const name = String(details?.name || "");
      if (!name) return null;
      setCookieEntry(url, name, "", { domain: details?.domain, delete: true });
      return { url, name };
    });

    ipcMain.handle("enco:save-file", async (_ev, { fileName = "ENCO_Export.xlsx", base64Data = "" } = {}) => {
      const safeName = String(fileName || "ENCO_Export.xlsx").replace(/[\\/:*?"<>|]+/g, "_");
      const defaultDir = app.getPath("downloads");
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow || undefined, {
        title: "Simpan File ENCO",
        defaultPath: path.join(defaultDir, safeName),
        filters: safeName.toLowerCase().endsWith(".xlsx")
          ? [{ name: "Excel Workbook (*.xlsx)", extensions: ["xlsx"] }, { name: "Semua File", extensions: ["*"] }]
          : [{ name: "Semua File", extensions: ["*"] }]
      });
      if (canceled || !filePath) return { saved: false, canceled: true };
      fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      return { saved: true, filePath };
    });

    ipcMain.handle("enco:open-external", (_ev, url) => {
      if (url && /^https?:\/\//i.test(url)) {
        return shell.openExternal(url);
      }
      return false;
    });

    ipcMain.handle("enco:app-info", () => getDesktopMachineIdentity());

    ipcMain.handle("enco:window-minimize", () => {
      mainWindow?.minimize();
      return true;
    });

    ipcMain.handle("enco:window-toggle-maximize", () => {
      if (!mainWindow) return false;
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return mainWindow.isMaximized();
    });

    ipcMain.handle("enco:window-is-maximized", () => Boolean(mainWindow?.isMaximized()));

    ipcMain.handle("enco:window-hide-to-tray", () => {
      hideWindowToTray();
      return true;
    });

    ipcMain.handle("enco:window-close", () => {
      if (!mainWindow) return false;
      if (isAutomationRunning) {
        hideWindowToTray("Otomasi masih berjalan. Jendela disembunyikan ke System Tray (klik kanan ikon tray untuk Keluar).");
        return false;
      }
      isQuitting = true;
      mainWindow.close();
      return true;
    });

    ipcMain.handle("enco:set-running-state", (_ev, running) => {
      isAutomationRunning = Boolean(running);
      if (appTray) {
        appTray.setToolTip(
          isAutomationRunning
            ? "ENCO Desktop — Sedang Menjalankan Otomasi..."
            : "ENCO Desktop — Entry CKG Otomatis"
        );
      }
      return isAutomationRunning;
    });

    ipcMain.handle("enco:show-notification", (_ev, payload = {}) => {
      return showDesktopNotification({
        title: payload?.title || "ENCO Desktop",
        body: payload?.message || payload?.body || ""
      });
    });

    createWindow();
  });

  app.on("before-quit", () => {
    isQuitting = true;
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
