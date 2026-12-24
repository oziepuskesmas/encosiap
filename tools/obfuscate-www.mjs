import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const TARGET_DIRS = process.argv.slice(2);
if (!TARGET_DIRS.length) {
  console.error("Usage: node tools/obfuscate-www.mjs <www/src dir> [...]");
  process.exit(1);
}

// File yang mengandung fungsi inject (executeScript/func.toString) atau library vendor dilewati agar bot 100% aman.
const SKIP_BASENAMES = new Set([
  "automation.js",
  "pendaftaranAutomation.js",
  "pelayananInstanAutomation.js",
  "asikLoginService.js",
  "pelayananScanner.js",
  "pendaftaranApi.js",
  "xlsx.mini.min.js",
  "sweetalert2.all.min.js"
]);

function collectJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "vendor" || entry.name === "node_modules") continue;
      collectJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      if (entry.name.endsWith(".min.js")) continue;
      if (SKIP_BASENAMES.has(entry.name)) continue;
      // Jangan pernah menyentuh folder src/ asli
      const rel = path.relative(ROOT, full).replace(/\\/g, "/");
      if (rel.startsWith("src/")) continue;
      out.push(full);
    }
  }
  return out;
}

const OBF_ARGS = [
  "--yes",
  "javascript-obfuscator",
  "--compact", "true",
  "--identifier-names-generator", "hexadecimal",
  "--string-array", "true",
  "--string-array-encoding", "base64",
  "--string-array-threshold", "0.75",
  "--rename-globals", "false",
  "--self-defending", "false",
  "--debug-protection", "false",
  "--control-flow-flattening", "false",
  "--dead-code-injection", "false",
  "--target", "browser"
];

let totalOk = 0;
let totalSkipped = 0;
const failed = [];

for (const rawDir of TARGET_DIRS) {
  const absDir = path.resolve(ROOT, rawDir);
  if (!fs.existsSync(absDir)) {
    console.warn(`[obfuscate] Skip (tidak ada): ${rawDir}`);
    continue;
  }
  const files = collectJsFiles(absDir);
  console.log(`[obfuscate] Memproses ${files.length} file di ${path.relative(ROOT, absDir)}...`);
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    // Lewati file kecil atau yang mengandung executeScript agar fungsi yang di-toString tidak rusak
    if (content.length < 200 || content.includes("executeScript(")) {
      totalSkipped++;
      continue;
    }
    const tmpOut = file.replace(/\.js$/, ".obf.tmp.js");
    const res = spawnSync("npx", [...OBF_ARGS, `"${file}"`, "--output", `"${tmpOut}"`], {
      shell: true,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    if (res.status !== 0 || !fs.existsSync(tmpOut)) {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      failed.push({ file: path.relative(ROOT, file), err: (res.stderr || res.stdout || "unknown").slice(0, 200) });
      continue;
    }
    const chk = spawnSync(process.execPath, ["--check", tmpOut], { encoding: "utf8" });
    if (chk.status !== 0) {
      fs.unlinkSync(tmpOut);
      failed.push({ file: path.relative(ROOT, file), err: (chk.stderr || "syntax check failed").slice(0, 200) });
      continue;
    }
    fs.renameSync(tmpOut, file);
    totalOk++;
  }
}

console.log(`[obfuscate] Selesai: ${totalOk} file ter-obfuscate, ${totalSkipped} dilewati (aman), ${failed.length} gagal.`);
if (failed.length) {
  for (const f of failed) console.error(`  FAIL ${f.file}: ${f.err}`);
  process.exit(1);
}
