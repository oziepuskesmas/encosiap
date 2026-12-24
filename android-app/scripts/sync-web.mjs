/**
 * sync-web.mjs
 * Menyalin aset runtime ENCO (popup.html, manifest.json, icons/, src/, template/)
 * beserta android-shim.js, android-boot.js, dan android-mobile.css ke direktori webDir (www/).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ANDROID_APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(ANDROID_APP_DIR, "..");

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT_DIR = outIdx !== -1 && args[outIdx + 1]
  ? path.resolve(args[outIdx + 1])
  : path.join(ANDROID_APP_DIR, "www");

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

console.log(`[sync-web] Source repo : ${REPO_ROOT}`);
console.log(`[sync-web] Output www  : ${OUT_DIR}`);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Salin folder runtime ekstensi ENCO
for (const dir of ["icons", "src", "template"]) {
  copyRecursive(path.join(REPO_ROOT, dir), path.join(OUT_DIR, dir));
}
fs.copyFileSync(path.join(REPO_ROOT, "manifest.json"), path.join(OUT_DIR, "manifest.json"));

// 2. Salin bridge Android (shim, boot, m3 adapter, mobile CSS) & gambar splash
const bridgeDir = path.join(ANDROID_APP_DIR, "web-bridge");
for (const f of ["android-shim.js", "android-boot.js", "android-m3.js", "android-mobile.css"]) {
  fs.copyFileSync(path.join(bridgeDir, f), path.join(OUT_DIR, f));
}
const splashJpg = path.join(ANDROID_APP_DIR, "assets", "splash.jpg");
if (fs.existsSync(splashJpg)) {
  fs.copyFileSync(splashJpg, path.join(OUT_DIR, "splash.jpg"));
}

// 3. Transform popup.html -> www/index.html dengan injeksi shim, Roboto, M3 splash & boot Android
let html = fs.readFileSync(path.join(REPO_ROOT, "popup.html"), "utf8");

// Ganti font cyber Orbitron/Rajdhani dengan Google Fonts Roboto (Material Design 3)
html = html.replace(
  /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Orbitron:[^"]+"/,
  'href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap"'
);

// Injeksi android-shim.js SEBELUM viewport-init.js
html = html.replace(
  '<script src="src/viewport-init.js"></script>',
  '<script src="android-shim.js"></script>\n    <script src="src/viewport-init.js"></script>'
);

// Injeksi android-mobile.css SETELAH popup.css
html = html.replace(
  '<link rel="stylesheet" href="src/styles/popup.css" />',
  '<link rel="stylesheet" href="src/styles/popup.css" />\n    <link rel="stylesheet" href="android-mobile.css" />'
);

// Injeksi overlay splash screen Fluid Organic Waves (Light & Dark M3 Theme) tanpa tulisan footer bawah
const splashMarkup = `<body>
    <div id="enco-android-splash" aria-label="Memuat ENCO">
      <svg class="enco-splash__bg" viewBox="0 0 412 915" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M-40,110 C80,30 220,210 460,90 L460,-40 L-40,-40 Z" fill="var(--splash-wave-2)" />
        <path d="M-60,210 C110,120 260,280 460,175 L460,295 C270,390 120,245 -60,335 Z" fill="var(--splash-wave-1)" />
        <path d="M-40,560 C110,480 260,640 460,520 L460,950 L-40,950 Z" fill="var(--splash-wave-3)" />
        <path d="M-40,695 C140,605 285,765 460,645 L460,950 L-40,950 Z" fill="var(--splash-wave-4)" />
        <path d="M-30,635 C120,560 270,695 450,585" fill="none" stroke="var(--splash-wave-1)" stroke-width="3" />
      </svg>
      <div class="enco-splash__spacer"></div>
      <div class="enco-splash__hero">
        <div class="enco-splash__squircle">
          <img src="icons/icon128.png" alt="ENCO" class="enco-splash__icon" />
        </div>
        <h1 class="enco-splash__title">ENCO</h1>
        <p class="enco-splash__subtitle">Entry CKG Otomatis</p>
      </div>
      <div class="enco-splash__loader">
        <div class="enco-splash__bar-track"><div class="enco-splash__bar-fill"></div></div>
        <div class="enco-splash__text">Menyiapkan aplikasi...</div>
      </div>
    </div>`;
html = html.replace("<body>", splashMarkup);

// Ganti entry popup.js dengan android-boot.js (yang memuat background.js dulu lalu popup.js)
html = html.replace(
  '<script type="module" src="src/popup.js"></script>',
  '<script type="module" src="android-boot.js"></script>'
);

fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf8");

console.log("[sync-web] Selesai sinkronisasi web assets ke www/index.html.");
