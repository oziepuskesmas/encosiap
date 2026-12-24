/**
 * sync-web.mjs (Tauri v2 Native Rust Edition)
 * Menyalin aset runtime ENCO secara READ-ONLY dari repo ekstensi + bridge desktop
 * ke folder staging www/ dan menyiapkan ikon PNG/ICO untuk Rust build.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TAURI_APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(TAURI_APP_DIR, "..");

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT_DIR = outIdx !== -1 && args[outIdx + 1]
  ? path.resolve(args[outIdx + 1])
  : path.join(TAURI_APP_DIR, "www");

const SKIP_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

function copyRecursive(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (SKIP_FILES.has(entry) || entry.startsWith("~$")) continue;
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

/**
 * Bungkus PNG ke format Windows .ico (didukung penuh oleh Windows Vista+ & tauri-build).
 */
function buildIcoFromPngs(pngFiles) {
  const images = pngFiles.map((f) => {
    const buf = fs.readFileSync(f.path);
    return { size: f.size, buf };
  });
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(images.length, 4);

  const dirEntries = [];
  let offset = 6 + images.length * 16;
  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 0);
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += img.buf.length;
  }
  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.buf)]);
}

console.log(`[tauri sync-web] Source repo : ${REPO_ROOT}`);
console.log(`[tauri sync-web] Output www  : ${OUT_DIR}`);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Salin aset runtime ekstensi (read-only)
for (const dir of ["icons", "src", "template"]) {
  copyRecursive(path.join(REPO_ROOT, dir), path.join(OUT_DIR, dir));
}
fs.copyFileSync(path.join(REPO_ROOT, "manifest.json"), path.join(OUT_DIR, "manifest.json"));

// 2. Siapkan ikon untuk src-tauri/icons/
const tauriIconsDir = path.join(TAURI_APP_DIR, "src-tauri", "icons");
fs.mkdirSync(tauriIconsDir, { recursive: true });
fs.copyFileSync(path.join(REPO_ROOT, "icons", "icon128.png"), path.join(tauriIconsDir, "icon128.png"));
const icoBuf = buildIcoFromPngs([
  { size: 16, path: path.join(REPO_ROOT, "icons", "icon16.png") },
  { size: 48, path: path.join(REPO_ROOT, "icons", "icon48.png") },
  { size: 128, path: path.join(REPO_ROOT, "icons", "icon128.png") }
]);
fs.writeFileSync(path.join(tauriIconsDir, "icon.ico"), icoBuf);

// 3. Salin bridge desktop & SweetAlert2
const bridgeDir = path.join(TAURI_APP_DIR, "web-bridge");
for (const f of ["sweetalert2.all.min.js", "desktop-shim.js", "desktop-shell.js", "desktop-boot.js", "desktop-ui.css"]) {
  fs.copyFileSync(path.join(bridgeDir, f), path.join(OUT_DIR, f));
}

// 4. Transform popup.html -> www/index.html
let html = fs.readFileSync(path.join(REPO_ROOT, "popup.html"), "utf8");

html = html.replace(
  '<script src="src/viewport-init.js"></script>',
  '<script src="desktop-shim.js"></script>\n    <script src="desktop-shell.js"></script>\n    <script src="src/viewport-init.js"></script>'
);

html = html.replace(
  '<link rel="stylesheet" href="src/styles/popup.css" />',
  `<style id="dsk-splash-critical">
      html, body { margin: 0; padding: 0; background: #0b1623; overflow: hidden; }
      #enco-desktop-splash { position: fixed; inset: 0; z-index: 999999; background: linear-gradient(155deg, #0b1623 0%, #0f2937 48%, #0a1f2c 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; }
      .enco-splash__waves { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .enco-splash__center { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 12px; }
      .enco-splash__badge { width: 88px; height: 88px; border-radius: 24px; padding: 6px; background: linear-gradient(135deg, #2dd4bf, #0ea5e9); display: flex; align-items: center; justify-content: center; }
      .enco-splash__badge img { width: 100%; height: 100%; border-radius: 18px; object-fit: cover; display: block; }
      .enco-splash__title { font-family: "Segoe UI", sans-serif; font-size: 28px; font-weight: 800; color: #f8fafc; }
      .enco-splash__subtitle { font-family: "Segoe UI", sans-serif; font-size: 13.5px; color: #bae6fd; margin-top: -4px; }
      .enco-splash__loader { position: relative; z-index: 2; margin-top: 34px; width: 240px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
      .enco-splash__bar-track { width: 100%; height: 5px; border-radius: 999px; background: rgba(148,163,184,0.24); overflow: hidden; }
      .enco-splash__bar-fill { width: 44%; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #10b981, #38bdf8); }
      .enco-splash__text { font-family: "Segoe UI", sans-serif; font-size: 12px; font-weight: 600; color: #cbd5e1; }
    </style>
    <link rel="stylesheet" href="src/styles/popup.css" />
    <link rel="stylesheet" href="desktop-ui.css" />`
);

html = html.replace(
  'rel="stylesheet"\n    />',
  'rel="stylesheet" />'
);

const splashMarkup = `<body>
    <div id="enco-desktop-splash" aria-label="Memuat ENCO Desktop">
      <svg class="enco-splash__waves" viewBox="0 0 1200 760" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="dskWave1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.06"/>
          </linearGradient>
          <linearGradient id="dskWave2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.05"/>
          </linearGradient>
        </defs>
        <path d="M0,140 C260,40 480,240 820,130 C990,75 1110,120 1200,90 L1200,0 L0,0 Z" fill="url(#dskWave1)"/>
        <path d="M0,620 C240,510 520,690 860,575 C1030,518 1130,565 1200,535 L1200,760 L0,760 Z" fill="url(#dskWave2)"/>
        <path d="M0,690 C310,610 610,735 940,650 C1070,615 1150,640 1200,625 L1200,760 L0,760 Z" fill="url(#dskWave1)"/>
      </svg>
      <div class="enco-splash__center">
        <div class="enco-splash__badge">
          <img src="icons/icon128.png" alt="ENCO" />
        </div>
        <div class="enco-splash__title">ENCO</div>
        <div class="enco-splash__subtitle">Entry CKG Otomatis</div>
      </div>
      <div class="enco-splash__loader">
        <div class="enco-splash__bar-track"><div class="enco-splash__bar-fill"></div></div>
        <div class="enco-splash__text">Menyiapkan aplikasi...</div>
      </div>
    </div>`;
html = html.replace("<body>", splashMarkup);

html = html.replace(
  '<script type="module" src="src/popup.js"></script>',
  '<script defer src="sweetalert2.all.min.js"></script>\n    <script type="module" src="desktop-boot.js"></script>'
);

fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf8");
console.log("[tauri sync-web] Selesai sinkronisasi ke www/index.html & src-tauri/icons/.");
