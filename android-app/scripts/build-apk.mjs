/**
 * build-apk.mjs
 * Otomatis membangun file APK Android ENCO (Capacitor 6 + Gradle) di disk NTFS lokal
 * (%LOCALAPPDATA%\enco-android-build) agar bebas kendala lock Google DriveFS,
 * lalu menyalin APK final ke android-app/dist/ENCO-Android-v1.1.0-debug.apk.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ANDROID_APP_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(ANDROID_APP_DIR, "..");
const LOCAL_APP_DATA = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const BUILD_ROOT = path.join(LOCAL_APP_DATA, "enco-android-build");
const DIST_DIR = path.join(ANDROID_APP_DIR, "dist");

function findJdk17Or21() {
  const candidates = [
    process.env.ENCO_JAVA_HOME,
    path.join(os.homedir(), ".gradle", "jdks", "jetbrains_s_r_o_-17-amd64-windows.2"),
    "C:\\Program Files\\Eclipse Adoptium\\jdk-17",
    "C:\\Program Files\\Java\\jdk-17",
    "C:\\Program Files\\Java\\jdk-21"
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "bin", "java.exe"))) return c;
  }

  // Cari di ~/.gradle/jdks untuk JDK 17 atau 21
  const jdksDir = path.join(os.homedir(), ".gradle", "jdks");
  if (fs.existsSync(jdksDir)) {
    for (const d of fs.readdirSync(jdksDir)) {
      if (/-17-|-21-/.test(d)) {
        const p = path.join(jdksDir, d);
        if (fs.existsSync(path.join(p, "bin", "java.exe"))) return p;
      }
    }
  }
  return null;
}

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(LOCAL_APP_DATA, "Android", "Sdk")
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "platforms"))) return c;
  }
  return null;
}

function run(cmd, cwd, env = process.env) {
  console.log(`\n> [${cwd}] ${cmd}`);
  const res = spawnSync(cmd, { cwd, env, stdio: "inherit", shell: true });
  if (res.status !== 0) {
    throw new Error(`Command gagal (exit ${res.status}): ${cmd}`);
  }
}

const javaHome = findJdk17Or21();
if (!javaHome) {
  throw new Error("JDK 17/21 tidak ditemukan. Set ENCO_JAVA_HOME atau instal JDK 17.");
}
const androidSdk = findAndroidSdk();
if (!androidSdk) {
  throw new Error("Android SDK tidak ditemukan di %LOCALAPPDATA%\\Android\\Sdk.");
}

const args = process.argv.slice(2);
const isDebugBuild = args.includes("--debug");
const bumpArg = (args.find(a => a.startsWith("--bump=")) || "").split("=")[1] || "";
const notesArg = (args.find(a => a.startsWith("--notes=")) || "").slice("--notes=".length);
const r2BaseUrl = (process.env.ENCO_R2_APK_BASE || "https://github.com/oziepuskesmas/encosiap/releases/latest/download").replace(/\/+$/, "");

const pkgJsonPath = path.join(ANDROID_APP_DIR, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
let version = pkg.version || "1.1.0";
let versionCode = Number(pkg.versionCode) || 1;

if (bumpArg === "patch" || bumpArg === "minor" || bumpArg === "major") {
  const parts = version.split(".").map(n => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  if (bumpArg === "major") {
    parts[0] += 1; parts[1] = 0; parts[2] = 0;
  } else if (bumpArg === "minor") {
    parts[1] += 1; parts[2] = 0;
  } else {
    parts[2] += 1;
  }
  version = parts.slice(0, 3).join(".");
  versionCode += 1;
  pkg.version = version;
  pkg.versionCode = versionCode;
  fs.writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  console.log(`[build-apk] Version bumped -> v${version} (versionCode=${versionCode})`);
}

console.log(`[build-apk] Version     : v${version} (versionCode=${versionCode}, ${isDebugBuild ? "debug" : "release"})`);
console.log(`[build-apk] JAVA_HOME   : ${javaHome}`);
console.log(`[build-apk] ANDROID_HOME: ${androidSdk}`);
console.log(`[build-apk] BUILD_ROOT  : ${BUILD_ROOT}`);

fs.mkdirSync(BUILD_ROOT, { recursive: true });

// 1. Salin package.json & capacitor.config.json ke NTFS BUILD_ROOT
const pkgSrc = fs.readFileSync(path.join(ANDROID_APP_DIR, "package.json"), "utf8");
const pkgDstPath = path.join(BUILD_ROOT, "package.json");
const needNpmInstall =
  !fs.existsSync(path.join(BUILD_ROOT, "node_modules", "@capacitor", "android")) ||
  !fs.existsSync(pkgDstPath) ||
  fs.readFileSync(pkgDstPath, "utf8") !== pkgSrc;

fs.writeFileSync(pkgDstPath, pkgSrc, "utf8");
fs.copyFileSync(
  path.join(ANDROID_APP_DIR, "capacitor.config.json"),
  path.join(BUILD_ROOT, "capacitor.config.json")
);

if (needNpmInstall) {
  run("npm install --no-audit --no-fund", BUILD_ROOT);
} else {
  console.log("[build-apk] node_modules Capacitor sudah siap (cache NTFS).");
}

// 2. Sinkronisasi aset web ENCO terbaru ke BUILD_ROOT/www
run(`node "${path.join(__dirname, "sync-web.mjs")}" --out "${path.join(BUILD_ROOT, "www")}"`, ANDROID_APP_DIR);

// 2b. Obfuscate aman aset hasil salinan BUILD_ROOT/www/src (tidak menyentuh src/ asli)
const obfScript = path.join(ANDROID_APP_DIR, "..", "tools", "obfuscate-www.mjs");
if (!isDebugBuild && fs.existsSync(obfScript) && process.env.ENCO_SKIP_OBFUSCATE !== "1") {
  console.log("[build-apk] Obfuscate aman aset web BUILD_ROOT/www/src...");
  run(`node "${obfScript}" "${path.join(BUILD_ROOT, "www", "src")}"`, path.join(ANDROID_APP_DIR, ".."));
}

// 3. Tambahkan platform Android bila belum ada, lalu cap sync android
const androidDir = path.join(BUILD_ROOT, "android");
if (!fs.existsSync(androidDir)) {
  run("npx cap add android", BUILD_ROOT);
}
run("npx cap sync android", BUILD_ROOT);

// 3b. Salin plugin native ENCO (EncoNativePlugin + MainActivity) ke project Android
const nativeSrcDir = path.join(ANDROID_APP_DIR, "native-android");
const nativePkgDir = path.join(androidDir, "app", "src", "main", "java", "id", "web", "enco", "ckg");
if (fs.existsSync(nativeSrcDir) && fs.existsSync(nativePkgDir)) {
  for (const javaFile of fs.readdirSync(nativeSrcDir)) {
    if (javaFile.endsWith(".java")) {
      fs.copyFileSync(path.join(nativeSrcDir, javaFile), path.join(nativePkgDir, javaFile));
    }
  }
}

// 4. Generate crisp Adaptive & Legacy mipmap launcher icons dari icons/icon128.png (sesuai PNG asli, tidak kepotong)
const iconSrc = path.join(REPO_ROOT, "icons", "icon128.png");
const resDir = path.join(androidDir, "app", "src", "main", "res");
if (fs.existsSync(iconSrc) && fs.existsSync(resDir)) {
  const iconBgXmlPath = path.join(resDir, "values", "ic_launcher_background.xml");
  if (fs.existsSync(iconBgXmlPath)) {
    fs.writeFileSync(
      iconBgXmlPath,
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1857A4</color>\n</resources>\n',
      "utf8"
    );
  }

  const psScript = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Bitmap]::FromFile('${iconSrc.replace(/'/g, "''")}')
$bg = [System.Drawing.Color]::FromArgb(255, 24, 87, 164)

function Save-ScaledIcon([string]$outPath, [int]$size, [double]$scaleRatio, [bool]$fillBg, [bool]$roundClip) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  if ($roundClip) {
    $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
    $gp.AddEllipse(0, 0, $size, $size)
    $g.SetClip($gp)
  }
  if ($fillBg) {
    $g.Clear($bg)
  } else {
    $g.Clear([System.Drawing.Color]::Transparent)
  }
  $drawSize = [int][Math]::Round($size * $scaleRatio)
  $offset = [int][Math]::Round(($size - $drawSize) / 2.0)
  $g.DrawImage($src, $offset, $offset, $drawSize, $drawSize)
  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$sizes = @{
  "mipmap-mdpi"    = @(48, 108)
  "mipmap-hdpi"    = @(72, 162)
  "mipmap-xhdpi"   = @(96, 216)
  "mipmap-xxhdpi"  = @(144, 324)
  "mipmap-xxxhdpi" = @(192, 432)
}
foreach ($kv in $sizes.GetEnumerator()) {
  $dir = Join-Path '${resDir.replace(/'/g, "''")}' $kv.Key
  if (Test-Path $dir) {
    $leg = $kv.Value[0]
    $fg  = $kv.Value[1]
    Save-ScaledIcon (Join-Path $dir "ic_launcher.png") $leg 0.94 $true $false
    Save-ScaledIcon (Join-Path $dir "ic_launcher_round.png") $leg 0.88 $true $true
    Save-ScaledIcon (Join-Path $dir "ic_launcher_foreground.png") $fg 0.68 $false $false
  }
}
$src.Dispose()
`;
  const psRes = spawnSync("powershell", ["-NoProfile", "-Command", psScript], { stdio: "inherit" });
  if (psRes.status !== 0) {
    console.warn("[build-apk] Peringatan generate mipmap icon, fallback ke copy langsung.");
    for (const d of fs.readdirSync(resDir)) {
      if (d.startsWith("mipmap-") && !d.includes("anydpi")) {
        const mDir = path.join(resDir, d);
        fs.copyFileSync(iconSrc, path.join(mDir, "ic_launcher.png"));
        fs.copyFileSync(iconSrc, path.join(mDir, "ic_launcher_round.png"));
        fs.copyFileSync(iconSrc, path.join(mDir, "ic_launcher_foreground.png"));
      }
    }
  }
}

const splashJpgSrc = path.join(ANDROID_APP_DIR, "assets", "splash.jpg");
if (fs.existsSync(splashJpgSrc) && fs.existsSync(resDir)) {
  // Hapus duplikat splash.png bawaan Capacitor di 10+ folder densitas agar ukuran APK tetap ramping (~6 MB)
  for (const d of fs.readdirSync(resDir)) {
    if (d === "drawable" || d.startsWith("drawable-port") || d.startsWith("drawable-land") || d === "drawable-nodpi") {
      for (const oldName of ["splash.png", "splash.jpg"]) {
        const oldPath = path.join(resDir, d, oldName);
        if (fs.existsSync(oldPath)) fs.rmSync(oldPath, { force: true });
      }
    }
  }
  const nodpiDir = path.join(resDir, "drawable-nodpi");
  fs.mkdirSync(nodpiDir, { recursive: true });
  fs.copyFileSync(splashJpgSrc, path.join(nodpiDir, "splash.jpg"));

  const stylesPath = path.join(resDir, "values", "styles.xml");
  if (fs.existsSync(stylesPath)) {
    let stylesXml = fs.readFileSync(stylesPath, "utf8");
    stylesXml = stylesXml
      .replaceAll("#F5FBF8", "#090D16")
      .replaceAll("#060b16", "#090D16")
      .replace('<item name="android:windowLightStatusBar">true</item>', '<item name="android:windowLightStatusBar">false</item>');
    if (!stylesXml.includes("#090D16")) {
      stylesXml = stylesXml.replace(
        '<item name="android:background">@drawable/splash</item>',
        '<item name="android:background">@drawable/splash</item>\n        <item name="windowSplashScreenBackground">#090D16</item>\n        <item name="android:statusBarColor">#090D16</item>\n        <item name="android:navigationBarColor">#090D16</item>'
      );
    }
    fs.writeFileSync(stylesPath, stylesXml, "utf8");
  }
}

// 5. Pastikan AndroidManifest mengizinkan usesCleartextTraffic, Foreground Service, WakeLock, & Notification
const manifestPath = path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let manifestXml = fs.readFileSync(manifestPath, "utf8");
  let changed = false;
  if (!manifestXml.includes("android:usesCleartextTraffic")) {
    manifestXml = manifestXml.replace(
      "<application",
      '<application\n        android:usesCleartextTraffic="true"'
    );
    changed = true;
  }
  if (!manifestXml.includes("EncoBackgroundService")) {
    manifestXml = manifestXml.replace(
      "</application>",
      '        <service\n            android:name=".EncoBackgroundService"\n            android:exported="false"\n            android:foregroundServiceType="dataSync" />\n    </application>'
    );
    changed = true;
  }
  const requiredPerms = [
    { name: "android.permission.FOREGROUND_SERVICE", tag: '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />' },
    { name: "android.permission.FOREGROUND_SERVICE_DATA_SYNC", tag: '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />' },
    { name: "android.permission.POST_NOTIFICATIONS", tag: '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />' },
    { name: "android.permission.WAKE_LOCK", tag: '<uses-permission android:name="android.permission.WAKE_LOCK" />' },
    { name: "android.permission.REQUEST_INSTALL_PACKAGES", tag: '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />' },
    { name: "android.permission.READ_EXTERNAL_STORAGE", tag: '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />' },
    { name: "android.permission.WRITE_EXTERNAL_STORAGE", tag: '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="32" />' }
  ];
  for (const perm of requiredPerms) {
    if (!manifestXml.includes(perm.name)) {
      manifestXml = manifestXml.replace(
        "</manifest>",
        `    ${perm.tag}\n</manifest>`
      );
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(manifestPath, manifestXml, "utf8");
  }
}

// 5b. Pastikan release keystore tetap & versionCode/versionName masuk ke app/build.gradle
const keystoreDir = path.join(ANDROID_APP_DIR, "keystore");
const keystorePath = path.join(keystoreDir, "enco-release.jks");
const ksAlias = process.env.ENCO_KEY_ALIAS || "enco-release";
const ksStorePass = process.env.ENCO_STORE_PASS || "enco-ckg-release-2026";
const ksKeyPass = process.env.ENCO_KEY_PASS || ksStorePass;

if (!isDebugBuild && !fs.existsSync(keystorePath)) {
  fs.mkdirSync(keystoreDir, { recursive: true });
  const keytoolExe = path.join(javaHome, "bin", "keytool.exe");
  console.log("[build-apk] Membuat release keystore permanen di keystore/enco-release.jks...");
  const kt = spawnSync(
    keytoolExe,
    [
      "-genkeypair", "-v",
      "-keystore", keystorePath,
      "-alias", ksAlias,
      "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000",
      "-storepass", ksStorePass, "-keypass", ksKeyPass,
      "-dname", "CN=ENCO Android, OU=Puskesmas, O=ENCO, L=Bandung, ST=Jawa Barat, C=ID"
    ],
    { stdio: "inherit" }
  );
  if (kt.status !== 0 || !fs.existsSync(keystorePath)) {
    throw new Error("Gagal membuat release keystore via keytool.");
  }
}

const appGradlePath = path.join(androidDir, "app", "build.gradle");
if (fs.existsSync(appGradlePath)) {
  let gradleText = fs.readFileSync(appGradlePath, "utf8");
  gradleText = gradleText.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradleText = gradleText.replace(/versionName\s+"[^"]+"/, `versionName "${version}"`);
  if (!isDebugBuild) {
    const escapedKsPath = keystorePath.replace(/\\/g, "/").replace(/'/g, "\\'");
    const signingBlock = [
      "    signingConfigs {",
      "        release {",
      `            storeFile file('${escapedKsPath}')`,
      `            storePassword '${ksStorePass}'`,
      `            keyAlias '${ksAlias}'`,
      `            keyPassword '${ksKeyPass}'`,
      "        }",
      "    }"
    ].join("\n");

    const stripNamedBlock = (src, keyword) => {
      const idx = src.search(new RegExp(`^[ \\t]*${keyword}\\s*\\{`, "m"));
      if (idx === -1) return src;
      const openIdx = src.indexOf("{", idx);
      if (openIdx === -1) return src;
      let depth = 0;
      let endIdx = -1;
      for (let i = openIdx; i < src.length; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}") {
          depth--;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
      if (endIdx === -1) return src;
      let cutStart = idx;
      while (cutStart > 0 && (src[cutStart - 1] === "\n" || src[cutStart - 1] === "\r")) {
        cutStart--;
        break;
      }
      return src.slice(0, cutStart) + src.slice(endIdx);
    };

    gradleText = stripNamedBlock(gradleText, "signingConfigs");
    gradleText = gradleText.replace("    buildTypes {", `${signingBlock}\n    buildTypes {`);
    if (!gradleText.includes("signingConfig signingConfigs.release")) {
      gradleText = gradleText.replace(
        /buildTypes\s*\{\s*\n\s*release\s*\{/,
        "buildTypes {\n        release {\n            signingConfig signingConfigs.release"
      );
    }
  }
  fs.writeFileSync(appGradlePath, gradleText, "utf8");
}

// 6. Tulis local.properties dengan path Android SDK yang benar
const escapedSdk = androidSdk.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
fs.writeFileSync(path.join(androidDir, "local.properties"), `sdk.dir=${escapedSdk}\n`, "utf8");

// 7. Jalankan Gradle build (release signed secara default, atau debug bila --debug)
const buildEnv = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  PATH: `${path.join(javaHome, "bin")};${path.join(androidSdk, "platform-tools")};${process.env.PATH || ""}`
};

run(`gradlew.bat ${isDebugBuild ? "assembleDebug" : "assembleRelease"} --no-daemon`, androidDir, buildEnv);

// 8. Salin APK hasil ke workspace android-app/dist/ & buat latest.json untuk Cloudflare R2 (tokozie.web.id)
const builtApk = isDebugBuild
  ? path.join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk")
  : path.join(androidDir, "app", "build", "outputs", "apk", "release", "app-release.apk");
if (!fs.existsSync(builtApk)) {
  throw new Error(`APK hasil build tidak ditemukan di ${builtApk}`);
}

fs.mkdirSync(DIST_DIR, { recursive: true });
const outApkName = isDebugBuild ? `ENCO-Android-v${version}-debug.apk` : `ENCO-Android-v${version}.apk`;
const outApkPath = path.join(DIST_DIR, outApkName);
const apkBytes = fs.readFileSync(builtApk);
fs.writeFileSync(outApkPath, apkBytes);

const sha256 = crypto.createHash("sha256").update(apkBytes).digest("hex");
let changelog = [];
if (notesArg.trim()) {
  changelog = notesArg.split(";").map(s => s.trim()).filter(Boolean);
} else {
  const notesFile = path.join(ANDROID_APP_DIR, "release-notes.txt");
  if (fs.existsSync(notesFile)) {
    changelog = fs.readFileSync(notesFile, "utf8").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }
}
if (!changelog.length) {
  changelog = [`Pembaruan aplikasi ENCO Android ke versi v${version}`];
}

const latestJsonPath = path.join(DIST_DIR, "latest.json");
const latestMeta = {
  versionCode,
  versionName: version,
  changelog,
  apkUrl: `${r2BaseUrl}/${outApkName}?v=${versionCode}`,
  sha256,
  releasedAt: new Date().toISOString()
};
fs.writeFileSync(latestJsonPath, JSON.stringify(latestMeta, null, 2) + "\n", "utf8");

console.log(`\n[build-apk] SUKSES! APK & metadata R2 tersimpan di:`);
console.log(`  APK         : ${outApkPath} (${(apkBytes.length / (1024 * 1024)).toFixed(2)} MB)`);
console.log(`  SHA-256     : ${sha256}`);
console.log(`  R2 Metadata : ${latestJsonPath}`);
