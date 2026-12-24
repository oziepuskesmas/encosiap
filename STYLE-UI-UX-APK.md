# Style Guide UI/UX Aplikasi Mobile (Android)

> Panduan desain universal untuk membuat aplikasi mobile dengan tampilan dan pengalaman pengguna (**UI/UX**) bergaya **Material Design 3 modern**, bernuansa **Midnight Slate & Sky Blue** (mode gelap default) dengan dukungan **Clinical Teal** (mode terang).  
> Dokumen ini bersifat umum dan siap dipakai sebagai acuan untuk aplikasi apa pun.

---

## 1. Karakter & Prinsip Desain

1. **Modern, bersih, dan tenang** — latar gelap bernuansa biru malam (*midnight slate*), bukan hitam pekat, dengan aksen biru langit yang fokus dan aksen hijau untuk status berhasil.
2. **Mobile-first & aman di semua layar** — tampilan layar penuh (*fullscreen*) yang selalu memberi ruang aman di bagian atas (status bar / notch) dan bagian bawah (navigation bar / gesture bar).
3. **Nyaman dipakai satu tangan** — tombol aksi utama berukuran besar, berada di area bawah yang mudah dijangkau jempol, dengan area sentuh jelas dan respons tekan halus.
4. **Hirarki informasi tegas** — angka penting tampil paling menonjol, status selalu diberi warna berbeda yang konsisten, dan metadata pendukung tampil lebih kecil dan redup.
5. **Bahasa ramah pengguna awam** — semua label, notifikasi, dan pesan kesalahan memakai bahasa sehari-hari yang singkat, sopan, dan jelas tanpa istilah teknis.
6. **Gerak halus & ringan** — transisi cepat (200–300 ms) menggunakan perpindahan posisi dan transparansi saja agar tetap mulus (60fps) di perangkat spesifikasi menengah ke bawah.

---

## 2. Palet Warna

### A. Tema Gelap (Default)

| Peran | Hex / Nilai | Pemakaian |
| :--- | :--- | :--- |
| Latar Utama | `#090D16` | Background seluruh layar |
| Latar Terdalam | `#0B1222` | Lapisan bawah / area scroll belakang |
| Permukaan Dasar | `#0F172A` | Header, panel, kartu dasar |
| Permukaan Konten | `#131E36` | Kartu utama, input, modal, bottom sheet |
| Permukaan Elevated | `#1B2944` | State hover / kartu bertumpuk |
| Permukaan Aktif | `#233454` | Item aktif / highlight kontrol |
| Teks Utama | `#F8FAFC` | Judul, nama, angka utama |
| Teks Sekunder | `#94A3B8` | Deskripsi, label, metadata, placeholder |
| Garis Batas Lembut | `rgba(56, 189, 248, 0.26)` | Border kartu, pemisah halus |
| Garis Batas Tegas | `#475569` | Border input tidak aktif / outline |
| Aksen Utama (Primary) | `#38BDF8` | Tombol utama, fokus, tab/pill aktif |
| Teks di atas Primary | `#002740` | Kontras tinggi pada tombol solid terang |
| Wadah Primary | `rgba(14, 165, 233, 0.24)` | Background pill aktif, badge info |
| Teks Wadah Primary | `#E0F2FE` | Teks di dalam badge info / pill aktif |
| Sukses (Success) | `#34D399` | Status selesai, aktif, online |
| Wadah Sukses | `rgba(16, 185, 129, 0.20)` | Background badge selesai / banner positif |
| Peringatan (Warning) | `#FBBF24` | Status proses, sebagian, perhatian |
| Wadah Peringatan | `rgba(245, 158, 11, 0.18)` | Background badge warning |
| Bahaya / Error | `#F87171` | Status gagal, error, aksi hapus |
| Wadah Error | `rgba(239, 68, 68, 0.18)` | Background alert & badge error |
| Overlay Modal (Scrim) | `rgba(2, 6, 23, 0.78)` | Latar belakang gelap saat popup terbuka |

### B. Tema Terang (Opsional)

| Peran | Hex / Nilai | Pemakaian |
| :--- | :--- | :--- |
| Latar Utama | `#F5FBF8` | Background bersih bernuansa hijau-putih lembut |
| Permukaan Utama | `#FFFFFF` | Kartu utama |
| Permukaan Sekunder | `#EFF5F2` | Header & area pendukung |
| Permukaan Konten | `#E9F0EC` | Input & wadah elemen |
| Teks Utama | `#171D1B` | Judul & isi utama |
| Teks Sekunder | `#3F4946` | Label & metadata |
| Garis Batas Lembut | `#BFC9C4` | Border kartu & pemisah |
| Aksen Utama | `#006B58` | Hijau teal klinis |
| Wadah Primary | `#9FF2DC` | Background pill / tombol lunak aktif |
| Sukses | `#006E4B` | Status berhasil |
| Peringatan | `#825500` | Status perhatian |
| Bahaya / Error | `#BA1A1A` | Status gagal / hapus |

### C. Tekstur Latar Belakang
Agar layar tidak terasa polos tanpa mengganggu keterbacaan:
- **Mode gelap:** titik-titik halus (*dot grid*) jarak `18px` dengan opacity tipis (`~13%`) + dua pendaran lembut (*ambient radial glow*): biru di sudut kanan atas dan hijau tipis di sudut kiri bawah.
- **Mode terang:** pola titik yang sama dengan warna teal sangat tipis (`~6%`) + pendaran biru dan hijau lembut.

---

## 3. Tipografi

- **Font utama:** `Roboto` (fallback `system-ui, -apple-system, sans-serif`) — netral, tegas, dan terbaca jelas di layar ponsel kecil.
- **Angka sejajar (*tabular numbers*):** semua angka counter, statistik, nominal, dan persentase harus memiliki lebar karakter seragam agar tidak "melompat" saat nilainya berubah.
- **Hirarki ukuran:**
  - **Judul layar / judul modal:** `18px – 20px`, tebal (`700 – 800`)
  - **Subjudul / judul kartu:** `14px – 15.5px`, tebal (`700`)
  - **Teks isi & tombol:** `12.5px – 13.5px`, sedang (`500 – 600`)
  - **Label kecil, badge, metadata:** `10px – 11.5px`, tegas (`600 – 700`)
- **Spasi baris:** `1.4 – 1.55` untuk paragraf dan pesan popup; lebih rapat (`1.2`) untuk angka besar dan judul pendek.

---

## 4. Bentuk, Sudut, Bayangan & Spasi

### Sudut Membulat (*Border Radius*)
- **Kecil (`6px`):** badge mini, kontrol sangat ringkas
- **Sedang (`10px`):** input teks, dropdown, tombol standar, kotak ikon
- **Besar (`14px`):** kartu konten, panel info, banner identitas
- **Ekstra Besar (`18px`):** modal popup, kartu login, wadah ikon splash
- **Penuh (`9999px`):** tombol filter pill, badge status, tombol aksi bulat

### Kedalaman (*Elevation / Shadow*)
- **Tipis (kontrol & badge):** `0 4px 14px rgba(2, 6, 23, 0.35)`
- **Kartu:** `0 8px 24px rgba(2, 6, 23, 0.45)`
- **Modal / Bottom Sheet:** `0 16px 40px rgba(2, 6, 23, 0.65)`

### Jarak (*Spacing*)
- Padding layar kiri–kanan: `12px – 16px`
- Jarak antar elemen dalam 1 baris: `6px – 8px`
- Jarak antar kelompok / kartu: `8px – 12px`
- Padding dalam kartu: `12px – 16px`
- Padding popup/modal: `16px – 20px`
- Tinggi minimal tombol utama: `38px – 44px`
- Nonaktifkan highlight abu-abu bawaan WebView saat disentuh (*tap highlight transparan*).

---

## 5. Pola Tata Letak Layar

### A. Splash Screen (Layar Pembuka)
- Latar gradasi diagonal lembut dengan lapisan gelombang halus di bagian bawah.
- Di tengah: ikon aplikasi dalam kotak membulat (*squircle*) dengan ring tipis, nama aplikasi, dan deskripsi satu baris.
- Di bawah: progress bar ramping bergradasi (biru tua → biru langit → hijau zamrud) dengan teks status singkat.

### B. Layar Login
- Kartu terpusat dengan elevasi lembut di atas latar bertekstur + glow halus.
- Susunan simpel dari atas ke bawah: ikon/brand → judul singkat → kolom input ber-label jelas → tombol utama lebar penuh (`100%`) berwarna aksen tegas.

### C. Bar Atas & Navigasi
- **Beranda:** bar status koneksi/akun di paling atas (titik hijau indikator aktif, nama pengguna, tombol refresh kecil, dan tombol keluar), diikuti judul aplikasi dan ikon utilitas (pengaturan, tema, notifikasi).
- **Sub-halaman:** tombol kembali (`←`) di kiri, judul halaman tegas di sebelah kiri, serta tombol ikon riwayat/log dengan badge angka kecil di kanan.

### D. Beranda (Menu Utama)
- Menggunakan **grid kartu (tile)** 2 kolom yang rapi dengan sudut membulat besar.
- Tiap kartu berisi: kotak ikon berwarna lembut di atas, judul pendek 1–3 kata, dan deskripsi ringkas 1 baris.
- Beri ruang bernapas antar kartu sehingga mudah dipindai dan tidak padat.

### E. Footer Aksi Tetap (*Sticky Bottom Bar*)
- Untuk halaman yang memiliki proses utama atau antrean, tombol aksi utama (**Mulai**, **Jeda**, **Stop**) ditempel di bagian bawah layar agar selalu mudah ditekan sambil menggulir daftar.
- Beri efek latar agak buram (*blur/translucent*) + garis batas atas tipis agar terpisah jelas dari daftar di belakangnya.

---

## 6. Pola Komponen Standar

### 1. Banner Konteks / Identitas
- Kotak horizontal ringkas di bagian atas konten dengan aksen warna lembut (misal hijau muda transparan untuk identitas aktif):
  - Kiri: kotak ikon `30px` membulat
  - Kanan: judul tebal 1 baris + keterangan kecil 1 baris (dipotong rapi dengan `...` jika terlalu panjang).

### 2. Kartu Statistik Ringkas (4 Kolom)
- Satu kartu gelap membulat (`radius 16px`) dibagi menjadi **4 kolom sejajar** dengan garis pemisah vertikal tipis di antaranya.
- Tiap kolom hanya berisi 2 elemen: **label kecil** di atas (`10.5px`, redup) dan **angka besar tebal** di bawah (`18px`, rata tengah).
- Warna angka membedakan makna:
  - Total: putih
  - Menunggu / Terdaftar: biru langit
  - Selesai / Berhasil: hijau
  - Gagal / Error: merah

### 3. Filter
- **Filter sedikit / pilihan cepat (≤ 6 opsi):** gunakan **baris tombol pill** yang bisa digeser horizontal tanpa menampilkan scrollbar. Pill aktif diberi background biru transparan + border biru terang.
- **Filter dengan banyak pilihan (misal daftar panjang/dinamis):** gunakan **dropdown** 2 kolom sejajar yang rapi agar layar tetap ringkas.

### 4. Kartu Baris Daftar (*List Item*)
Struktur standar tiap baris agar mudah dibaca cepat:
- **Kiri:** badge nomor urut bulat kecil.
- **Tengah (fleksibel):**
  - Judul utama (tebal, 1 baris)
  - Baris metadata sekunder (kecil, warna redup, pemisah titik tengah `·`)
  - Opsional: baris info tambahan berwarna aksen hijau/biru bila penting
  - Saat sedang berjalan: progress bar tipis `4px` + status proses
  - Saat error: teks pesan ramah berwarna merah lembut (maks. 2 baris)
- **Kanan:** badge status kecil + tombol aksi bulat (Play / Stop / Lainnya).

### 5. Modal & Bottom Sheet
- **Bottom Sheet** (muncul dari bawah, sudut atas membulat `18px–24px`): cocok untuk form cepat, ganti akun, atau pilih opsi.
- **Popup Card Terpusat** (lebar maksimal `~390px`, margin samping `16px`): cocok untuk konfirmasi penting, export file, dan notifikasi pembaruan.
- **Backdrop** selalu gelap dengan efek blur ringan (`blur(6px)`).
- Untuk form pengisian penting, **jangan tutup popup saat user tidak sengaja mengetuk area luar** — tutup hanya lewat tombol `Batal`, ikon `×`, atau setelah aksi berhasil.
- Susunan tombol footer: tombol sekunder/batal di kiri, tombol aksi utama di kanan (atau tumpuk vertikal lebar penuh pada popup sempit).

### 6. Pemilih Lokasi Simpan File
- Setiap kali pengguna mengunduh template atau mengekspor laporan, buka dialog simpan / bagikan bawaan sistem operasi sehingga pengguna selalu bisa memilih sendiri folder atau aplikasi tujuan penyimpanan.

---

## 7. Animasi & Transisi

- **Buka halaman / tab:** fade in lembut + geser tipis dari bawah (`8px → 0`, durasi `~220ms`).
- **Buka modal:** backdrop fade in, kartu scale halus (`0.96 → 1`, durasi `~220ms`).
- **Tombol ditekan:** sedikit mengecil (`scale(0.97–0.98)`) untuk umpan balik taktil.
- **Progress bar:** isi bar bergerak halus (`transition: width`) dan tidak berkedip.
- **Prinsip utama:** gunakan hanya `transform` dan `opacity`, hindari animasi berlebihan yang mengganggu pekerjaan.

---

## 8. Panduan Bahasa & Pesan (UX Writing)

- **Singkat & langsung ke inti:** gunakan judul 2–4 kata, tombol kata kerja jelas (*Mulai*, *Simpan*, *Export*, *Batal*, *Coba Lagi*).
- **Pesan error yang menenangkan & mudah dimengerti:**
  - Jelaskan apa yang terjadi dengan bahasa umum dan apa langkah selanjutnya.
  - Jangan pernah menampilkan kode teknis, alamat endpoint, istilah penyimpanan server, atau jejak error mentah.
  - Contoh:
    - *"Koneksi ke server sedang lambat. Silakan coba lagi."*
    - *"Terlalu banyak permintaan sekaligus. Tunggu sebentar lalu coba lagi."*
    - *"Sesi login sudah berakhir. Silakan keluar lalu masuk kembali."*
    - *"Hapus data ini secara permanen?"*

---

## 9. Checklist Do & Don't

**Lakukan (Do):**
- Gunakan token warna semantik yang sama di seluruh halaman agar konsisten.
- Pastikan tampilan nyaman dibaca di mode **gelap** maupun **terang**.
- Gunakan `tabular-nums` pada angka statistik dan persentase.
- Buat ukuran area sentuh minimal `38px` untuk aksi utama.
- Sembunyikan scrollbar di baris filter pill agar tetap bersih.
- Pastikan kontras teks dan background selalu kuat (terutama untuk status error dan sukses).

**Hindari (Don't):**
- Jangan pakai hitam murni (`#000000`) sebagai latar utama — gunakan biru malam lembut.
- Jangan menumpuk terlalu banyak baris filter pill; pakai dropdown untuk opsi yang panjang.
- Jangan memenuhi satu kartu dengan paragraf panjang; utamakan ringkasan padat + badge.
- Jangan menutup popup pengisian secara tidak sengaja ketika area luar tersentuh.
- Jangan tampilkan istilah teknis sistem di layar pengguna akhir.
