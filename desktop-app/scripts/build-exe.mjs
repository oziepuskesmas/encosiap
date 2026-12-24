/**
 * build-exe.mjs
 * Build ENCO Desktop Standalone Windows (.exe) di direktori NTFS lokal (%LOCALAPPDATA%\enco-desktop-build)
 * agar tidak menaruh node_modules di Google Drive, lalu menyalin hasil .exe ke desktop-app/dist/.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(DESKTOP_APP_DIR, "..");
const LOCAL_APP_DATA = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\Public", "AppData", "Local");
const BUILD_ROOT = path.join(LOCAL_APP_DATA, "enco-desktop-build");
const DIST_OUT_DIR = path.join(DESKTOP_APP_DIR, "dist");

function run(cmd, cwd, extraEnv = {}) {
  console.log(`\n> [${cwd}] ${cmd}`);
  const env = { ...process.env, ...extraEnv };
  delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
  delete env.ELECTRON_RUN_AS_NODE;
  execSync(cmd, {
    cwd,
    stdio: "inherit",
    env
  });
}

/**
 * Buat file icon 256x256 PNG dan ICO dari icons/icon128.png menggunakan System.Drawing Windows.
 */
function generateWindowsIcon(srcPng, outPng256, outIco) {
  fs.mkdirSync(path.dirname(outPng256), { recursive: true });
  const psScript = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${srcPng.replace(/'/g, "''")}')
$bmp = New-Object System.Drawing.Bitmap(256, 256)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($src, 0, 0, 256, 256)
$g.Dispose()
$src.Dispose()
$bmp.Save('${outPng256.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
`;
  execSync(`powershell -NoProfile -Command "${psScript.replace(/\r?\n/g, "; ")}"`, { stdio: "inherit" });

  // Bungkus PNG 256x256 ke format ICO standar Windows (PNG-in-ICO)
  const pngBytes = fs.readFileSync(outPng256);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(1, 4); // count = 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(0, 0); // 0 = 256px width
  entry.writeUInt8(0, 1); // 0 = 256px height
  entry.writeUInt8(0, 2); // color palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBytes.length, 8); // image size
  entry.writeUInt32LE(22, 12); // offset (6 + 16)

  fs.writeFileSync(outIco, Buffer.concat([header, entry, pngBytes]));
}

console.log(`[build-exe] BUILD_ROOT : ${BUILD_ROOT}`);
fs.mkdirSync(BUILD_ROOT, { recursive: true });

// 1. Siapkan package.json staging + konfigurasi electron-builder portable
const srcPkg = JSON.parse(fs.readFileSync(path.join(DESKTOP_APP_DIR, "package.json"), "utf8"));
const stagePkg = {
  ...srcPkg,
  author: "Mochamad Fauzie, S.Gz (TOKOZIE)",
  build: {
    appId: "id.web.enco.desktop",
    productName: "ENCO Desktop",
    directories: {
      output: "release",
      buildResources: "build-res"
    },
    files: [
      "main.js",
      "preload.js",
      "www/**/*"
    ],
    asar: true,
    win: {
      target: [
        { target: "portable", arch: ["x64"] }
      ],
      icon: "build-res/icon.ico",
      signAndEditExecutable: false
    },
    portable: {
      artifactName: "ENCO-Desktop-v${version}-Portable.exe"
    }
  }
};
fs.writeFileSync(path.join(BUILD_ROOT, "package.json"), JSON.stringify(stagePkg, null, 2), "utf8");
fs.copyFileSync(path.join(DESKTOP_APP_DIR, "main.js"), path.join(BUILD_ROOT, "main.js"));
fs.copyFileSync(path.join(DESKTOP_APP_DIR, "preload.js"), path.join(BUILD_ROOT, "preload.js"));

// 2. Sinkronkan web assets (read-only dari ekstensi + desktop bridge)
run(`node "${path.join(DESKTOP_APP_DIR, "scripts", "sync-web.mjs")}" --out "${path.join(BUILD_ROOT, "www")}"`, DESKTOP_APP_DIR);

// 3. Buat icon Windows 256x256 .ico
const srcIconPng = path.join(REPO_ROOT, "icons", "icon128.png");
if (fs.existsSync(srcIconPng)) {
  generateWindowsIcon(
    srcIconPng,
    path.join(BUILD_ROOT, "build-res", "icon.png"),
    path.join(BUILD_ROOT, "build-res", "icon.ico")
  );
}

// 4. Install electron & electron-builder sekali saja di NTFS cache
const electronBin = path.join(BUILD_ROOT, "node_modules", ".bin", "electron.cmd");
const electronExe = path.join(BUILD_ROOT, "node_modules", "electron", "dist", "electron.exe");
const builderBin = path.join(BUILD_ROOT, "node_modules", ".bin", "electron-builder.cmd");
if (!fs.existsSync(electronBin) || !fs.existsSync(builderBin)) {
  run("npm install --no-audit --no-fund", BUILD_ROOT);
} else {
  console.log("[build-exe] node_modules Electron sudah siap (cache NTFS).");
}
if (!fs.existsSync(electronExe)) {
  run("node node_modules/electron/install.js", BUILD_ROOT);
}
if (!fs.existsSync(electronExe)) {
  // Fallback ekstraksi zip cache Electron via PowerShell (menghindari issue extract-zip di Node v26+)
  const psExtract = `
$zip = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'electron\\Cache') -Recurse -Filter 'electron-*.zip' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
if (-not $zip) { throw 'Cache zip Electron tidak ditemukan' }
$elDir = '${path.join(BUILD_ROOT, "node_modules", "electron").replace(/'/g, "''")}'
$distDir = Join-Path $elDir 'dist'
Remove-Item $distDir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $distDir)
Set-Content -Path (Join-Path $elDir 'path.txt') -Value 'electron.exe' -NoNewline
`;
  run(`powershell -NoProfile -Command "${psExtract.replace(/\r?\n/g, "; ")}"`, BUILD_ROOT);
}

// 5. Build Windows Portable .exe
fs.rmSync(path.join(BUILD_ROOT, "release"), { recursive: true, force: true });
run("npx electron-builder --win portable --x64", BUILD_ROOT, {
  CSC_IDENTITY_AUTO_DISCOVERY: "false"
});

// 6. Salin hasil .exe ke desktop-app/dist/
const releaseDir = path.join(BUILD_ROOT, "release");
const exeName = `ENCO-Desktop-v${srcPkg.version}-Portable.exe`;
const builtExe = path.join(releaseDir, exeName);
if (!fs.existsSync(builtExe)) {
  throw new Error(`File hasil build tidak ditemukan: ${builtExe}`);
}

fs.mkdirSync(DIST_OUT_DIR, { recursive: true });
const outExe = path.join(DIST_OUT_DIR, exeName);
fs.copyFileSync(builtExe, outExe);

const sizeMb = (fs.statSync(outExe).size / (1024 * 1024)).toFixed(2);
console.log(`\n[build-exe] SUKSES! Aplikasi Windows tersimpan di:\n  ${outExe} (${sizeMb} MB)`);
