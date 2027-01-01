/**
 * build-native.mjs
 * Sinkronisasi aset web + kompilasi native Rust (Tauri v2) di folder NTFS lokal
 * agar terhindar dari file-lock Google Drive, lalu salin .exe final ke dist/.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TAURI_APP_DIR = path.resolve(__dirname, "..");
const SRC_TAURI_DIR = path.join(TAURI_APP_DIR, "src-tauri");
const DIST_DIR = path.join(TAURI_APP_DIR, "dist");

const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const TARGET_DIR = path.join(localAppData, "enco-tauri-target");

const pkgConf = JSON.parse(fs.readFileSync(path.join(SRC_TAURI_DIR, "tauri.conf.json"), "utf8"));
const version = pkgConf.version || "1.0.0";
const buildMetaPath = path.join(TAURI_APP_DIR, "build-meta.json");
const buildMeta = fs.existsSync(buildMetaPath)
  ? JSON.parse(fs.readFileSync(buildMetaPath, "utf8"))
  : { build: 1 };
const buildNumber = Number(buildMeta?.build) || 1;

console.log("[build-native] 1/3 Sinkronisasi aset www/ & ikon...");
execSync(`node "${path.join(__dirname, "sync-web.mjs")}"`, {
  cwd: TAURI_APP_DIR,
  stdio: "inherit"
});

const repoRoot = path.resolve(TAURI_APP_DIR, "..");
const obfScript = path.join(repoRoot, "tools", "obfuscate-www.mjs");
if (fs.existsSync(obfScript) && process.env.ENCO_SKIP_OBFUSCATE !== "1") {
  console.log("[build-native] 1b/3 Obfuscate aman desktop-tauri/www/src...");
  execSync(`node "${obfScript}" "${path.join(TAURI_APP_DIR, "www", "src")}"`, {
    cwd: repoRoot,
    stdio: "inherit"
  });
}

console.log(`[build-native] 2/3 Kompilasi & bundling NSIS Installer (target-dir: ${TARGET_DIR})...`);
const cliDir = path.join(localAppData, "enco-tauri-cli");
if (!fs.existsSync(path.join(cliDir, "node_modules", "@tauri-apps", "cli"))) {
  fs.mkdirSync(cliDir, { recursive: true });
  fs.writeFileSync(path.join(cliDir, "package.json"), JSON.stringify({ name: "enco-tauri-cli", private: true }), "utf8");
  execSync("npm install --no-audit --no-fund @tauri-apps/cli@2", {
    cwd: cliDir,
    stdio: "inherit"
  });
}

const tauriBin = path.join(cliDir, "node_modules", ".bin", process.platform === "win32" ? "tauri.cmd" : "tauri");
execSync(`"${tauriBin}" build --bundles nsis`, {
  cwd: SRC_TAURI_DIR,
  stdio: "inherit",
  env: {
    ...process.env,
    CARGO_TARGET_DIR: TARGET_DIR,
    ENCO_DESKTOP_BUILD: String(buildNumber)
  }
});

const nsisDir = path.join(TARGET_DIR, "release", "bundle", "nsis");
const nsisFiles = fs.existsSync(nsisDir)
  ? fs.readdirSync(nsisDir).filter((f) => f.toLowerCase().endsWith("-setup.exe"))
  : [];
if (!nsisFiles.length) {
  throw new Error(`File NSIS Setup.exe tidak ditemukan di: ${nsisDir}`);
}
const builtSetup = (() => {
  const exact = nsisFiles.find((f) => f.includes(`_${version}_`));
  if (exact) return path.join(nsisDir, exact);
  return path.join(
    nsisDir,
    nsisFiles
      .map((f) => ({ f, mtime: fs.statSync(path.join(nsisDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0].f
  );
})();

fs.mkdirSync(DIST_DIR, { recursive: true });
const exeName = `ENCO-Desktop-v${version}-Setup.exe`;
const outExe = path.join(DIST_DIR, exeName);
fs.copyFileSync(builtSetup, outExe);

const exeBuf = fs.readFileSync(outExe);
const sha256 = crypto.createHash("sha256").update(exeBuf).digest("hex");
const notesPath = path.join(TAURI_APP_DIR, "release-notes.txt");
const changelog = fs.existsSync(notesPath)
  ? fs
      .readFileSync(notesPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  : [`Pembaruan aplikasi ENCO Desktop ke versi v${version}`];

const metaPath = path.join(DIST_DIR, "latest.json");
fs.writeFileSync(
  metaPath,
  JSON.stringify(
    {
      version,
      build: buildNumber,
      installType: "nsis",
      exeUrl: `https://github.com/oziepuskesmas/encosiap/releases/latest/download/${exeName}?b=${buildNumber}`,
      sha256,
      changelog,
      updatedAt: new Date().toISOString()
    },
    null,
    2
  ),
  "utf8"
);

const sizeMb = (exeBuf.length / (1024 * 1024)).toFixed(2);
console.log(`\n[build-native] 3/3 SUKSES! Installer Windows tersimpan di:\n  ${outExe} (${sizeMb} MB)\n  SHA-256 : ${sha256}\n  Metadata: ${metaPath}`);
