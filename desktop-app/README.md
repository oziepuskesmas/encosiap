# ENCO Desktop Standalone (Windows `.exe`)

Aplikasi Windows mandiri untuk **ENCO — Entry CKG Otomatis** yang berjalan **100% tanpa Chrome dan tanpa membuka tab eksternal**. Folder ini sepenuhnya terpisah dan tidak mengubah file ekstensi Chrome.

## Fitur Utama
- **0 Tab Browser**: Semua login ASIK, HPKE `/api/pkg/ssi/*`, dan formulir Tink `form.kemkes.go.id` berjalan langsung melalui HTTP client native Node.js + Cookie Jar persisten (`%APPDATA%\enco-desktop\asik-cookies.json`).
- **Tetap Jalan Saat Di-minimize**: `backgroundThrottling: false` memastikan antrean One-Stop CKG tidak tidur saat jendela diperkecil.
- **Ekspor Excel Native**: Tombol download template dan hasil *Rapihkan Data* langsung membuka dialog **Save As** Windows.
- **Folder Bersih**: `node_modules` Electron disimpan di cache NTFS lokal (`%LOCALAPPDATA%\enco-desktop-build`), sehingga Google Drive tetap ringan.

## Perintah
```powershell
# Build ulang file .exe portable -> desktop-app/dist/ENCO-Desktop-v1.1.0-Portable.exe
cd "g:\My Drive\GitHub\encosiap\desktop-app"
node scripts/build-exe.mjs

# Jalankan langsung untuk pengujian cepat (tanpa rebuild .exe)
node scripts/dev-run.mjs
```
