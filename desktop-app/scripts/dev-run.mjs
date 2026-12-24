/**
 * dev-run.mjs
 * Sinkronkan aset terbaru lalu jalankan ENCO Desktop langsung menggunakan Electron cache di NTFS.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_APP_DIR = path.resolve(__dirname, "..");
const LOCAL_APP_DATA = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\Public", "AppData", "Local");
const BUILD_ROOT = path.join(LOCAL_APP_DATA, "enco-desktop-build");

fs.mkdirSync(BUILD_ROOT, { recursive: true });
fs.copyFileSync(path.join(DESKTOP_APP_DIR, "package.json"), path.join(BUILD_ROOT, "package.json"));
fs.copyFileSync(path.join(DESKTOP_APP_DIR, "main.js"), path.join(BUILD_ROOT, "main.js"));
fs.copyFileSync(path.join(DESKTOP_APP_DIR, "preload.js"), path.join(BUILD_ROOT, "preload.js"));

execSync(`node "${path.join(DESKTOP_APP_DIR, "scripts", "sync-web.mjs")}" --out "${path.join(BUILD_ROOT, "www")}"`, {
  cwd: DESKTOP_APP_DIR,
  stdio: "inherit"
});

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_SKIP_BINARY_DOWNLOAD;
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const electronExe = path.join(BUILD_ROOT, "node_modules", "electron", "dist", "electron.exe");
if (!fs.existsSync(path.join(BUILD_ROOT, "node_modules", "electron", "install.js"))) {
  execSync("npm install --no-audit --no-fund", { cwd: BUILD_ROOT, stdio: "inherit", env: cleanEnv });
}
if (!fs.existsSync(electronExe)) {
  execSync("node node_modules/electron/install.js", { cwd: BUILD_ROOT, stdio: "inherit", env: cleanEnv });
}

const args = ["."];
const extraEnv = { ...cleanEnv };
if (process.argv.includes("--devtools")) extraEnv.ENCO_DEVTOOLS = "1";
if (process.argv.includes("--cdp")) args.unshift("--remote-debugging-port=9444");

const child = spawn(electronExe, args, {
  cwd: BUILD_ROOT,
  stdio: "inherit",
  env: extraEnv
});
child.on("exit", (code) => process.exit(code ?? 0));
