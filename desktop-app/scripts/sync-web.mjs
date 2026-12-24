/**
 * sync-web.mjs
 * Menyalin aset runtime ENCO (popup.html, manifest.json, icons/, src/, template/)
 * secara READ-ONLY dari repo ekstensi + bridge desktop ke folder staging www/.
 * Tidak pernah mengubah file ekstensi.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(DESKTOP_APP_DIR, "..");

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT_DIR = outIdx !== -1 && args[outIdx + 1]
  ? path.resolve(args[outIdx + 1])
  : path.join(DESKTOP_APP_DIR, "www");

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

console.log(`[desktop sync-web] Source repo : ${REPO_ROOT}`);
console.log(`[desktop sync-web] Output www  : ${OUT_DIR}`);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Salin aset runtime ekstensi (read-only)
for (const dir of ["icons", "src", "template"]) {
  copyRecursive(path.join(REPO_ROOT, dir), path.join(OUT_DIR, dir));
}
fs.copyFileSync(path.join(REPO_ROOT, "manifest.json"), path.join(OUT_DIR, "manifest.json"));

// 2. Salin bridge desktop & gambar splash
const bridgeDir = path.join(DESKTOP_APP_DIR, "web-bridge");
for (const f of ["desktop-shim.js", "desktop-shell.js", "desktop-boot.js", "desktop-ui.css"]) {
  fs.copyFileSync(path.join(bridgeDir, f), path.join(OUT_DIR, f));
}

const splashCandidates = [
  path.join(DESKTOP_APP_DIR, "assets", "splash.jpg"),
  path.join(REPO_ROOT, "android-app", "assets", "splash.jpg")
];
for (const cand of splashCandidates) {
  if (fs.existsSync(cand)) {
    fs.copyFileSync(cand, path.join(OUT_DIR, "splash.jpg"));
    break;
  }
}

// 3. Transform popup.html -> www/index.html dengan injeksi desktop-shim, splash & desktop-boot
let html = fs.readFileSync(path.join(REPO_ROOT, "popup.html"), "utf8");

html = html.replace(
  '<script src="src/viewport-init.js"></script>',
  '<script src="desktop-shim.js"></script>\n    <script src="desktop-shell.js"></script>\n    <script src="src/viewport-init.js"></script>'
);

html = html.replace(
  '<link rel="stylesheet" href="src/styles/popup.css" />',
  '<link rel="stylesheet" href="src/styles/popup.css" />\n    <link rel="stylesheet" href="desktop-ui.css" />'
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
  '<script type="module" src="desktop-boot.js"></script>'
);

fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf8");
console.log("[desktop sync-web] Selesai sinkronisasi ke www/index.html.");
