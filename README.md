# encosiap

Ekstensi Chrome ENCO untuk entry CKG otomatis.

## Arsitektur API tanpa tab

Panggilan API Sehat Indonesiaku tidak lagi bergantung pada tab ASIK yang terbuka.

- `src/services/apiClient.js` — lapisan transport tunggal. Mode `auto` mencoba jalur
  langsung lebih dulu lalu memakai tab sebagai cadangan; `shadow` tetap memakai tab
  sambil mengirim jalur langsung untuk pembanding (log konsol); `tab` = perilaku lama.
- `src/services/ssiCryptoClient.js` + `offscreen.html` + `src/offscreen.js` — dokumen
  offscreen menjalankan enkripsi/dekripsi HPKE untuk endpoint `/api/pkg/ssi/*`.
  Payload dan respons dienkripsi dengan modul milik situs, bukan reimplementasi.
- `src/vendor/` — salinan modul kripto situs (`ssiCryptoCore.js`, `ssiFetchCore.js`)
  beserta shim pengganti runtime Nuxt (`ssiShim.js`, `ssiShimZod.js`).
- `src/pendaftaranApi.js` — semua POST/GET lewat `apiClient`; injeksi skrip hanya
  dipakai bila jalur langsung gagal. Form `form.kemkes.go.id` memang sudah dipanggil
  langsung dari service worker (tidak pernah butuh tab).
- `getCkgUser()` memakai `/me` langsung dan `refresh-token` untuk 401.

### Menyegarkan modul kripto

Build web Kemkes bisa berubah. Jalankan:

```powershell
pwsh -File tools/refresh-ssi-vendor.ps1
```

Skrip menelusuri chunk halaman, mengambil modul `postFetch` beserta modul intinya,
lalu menukar impor runtime dengan shim lokal. Bila nama ekspor minified berubah
(`bw`, `a`, `u`, `bx`, `c`, `aS`), sesuaikan alias di `src/vendor/ssiShim.js`.

Kunci HPKE diterbitkan server lewat `Set-Cookie` pada `/api/crypto-key`. Karena
dokumen offscreen tidak bisa membaca `document.cookie` milik situs, shim memakai
`setCookieRefresher()` (diisi `src/offscreen.js`) untuk membaca ulang cookie dari
keranjang browser setelah kunci baru diterbitkan.

Uji minimal setelah menyegarkan: login tanpa tab, satu `check-nik`, satu `list-job`,
dan satu submit pelayanan.

Popup punya tombol **Uji jalur langsung (tanpa tab)** pada kartu login: tombol itu
memanggil `/me` lewat jalur langsung dan menampilkan status HTTP, jumlah cookie yang
terbaca, serta mode aktif. Kalau status bukan 200, jalur langsung sedang bermasalah
dan antrean akan memakai tab.

Antrean panjang tahan tab tertutup: tab kerja divalidasi tiap pasien, dicari ulang,
atau dibuat baru otomatis, lalu langkah yang gagal karena "No tab with id" diulang
sekali. Tab **tidak** dibuka saat proses dimulai; tab hanya dibuat kalau jalur
langsung gagal dan langkah itu memang butuh DOM. Pemberitahuan privasi ASIK ikut
ditutup otomatis sebelum fallback DOM bekerja.
