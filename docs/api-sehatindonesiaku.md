# Peta API Sehat Indonesiaku (hasil ekstraksi live)

Diekstrak dari bundle JS situs `https://sehatindonesiaku.kemkes.go.id` pada 15 Des 2026
(build `0eee1489-9a58-482a-a354-7016111f300a`, 277 chunk JS, 183 path `/api/...`).

Semua request dari frontend memakai cookie sesi (`credentials: include`), bukan header Authorization.

## 1. Autentikasi & sesi

| Cookie | Isi / fungsi |
| --- | --- |
| `asik_web_stk` | token sesi (httpOnly, tidak terlihat di `document.cookie`) |
| `asik_web_ctk` | base64(JSON `{csk, spk}`) untuk kripto payload SSI |
| `access_menu` | JWT daftar menu user (juga disimpan di localStorage) |
| `key_token` | token klien (CSRF) |

Endpoint auth:

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/user-management/captcha` | — (balikan `captcha_id`, `captcha_image`) |
| POST | `/api/user-management/login` | `{email, password, captcha_id, captcha_code}` |
| POST | `/api/user-management/refresh-token` | `{}` |
| POST | `/api/user-management/logout` | `{}` |
| GET | `/api/user-management/me` | — (profil + `organitazion_ihs`/faskes) |

## 2. Enkripsi payload `/api/pkg/ssi/*` (HPKE)

- Suite: DHKEM(P-256, HKDF-SHA256) + HKDF-SHA256 + ChaCha20-Poly1305 (library hpke-js di bundle).
- Kunci tersimpan di cookie `asik_web_ctk`:
  - `csk` = base64(JWK private key EC P-256 milik klien)
  - `spk` = base64(raw 65-byte public key P-256 milik server)
- Setiap body request dibungkus `{ "_d": "<ciphertext>" }`; response sukses juga `{ "_d": "...", ... }` lalu didekripsi dengan `csk`.
- Modul `useFetchSsi` juga menyisipkan objek `user` (`user_id`, `nik`, `fullname`, `faskes_code`, `partner_code`, `partner_category_code` dari localStorage `user_eksternal`) ke setiap payload.
- Bila server membalas kode `ENCRYPTED_PAYLOAD_REQUIRED`, frontend memuat ulang kunci via `GET /api/crypto-key` lalu mengirim ulang.
- Modul situs yang dipakai ulang ada di `src/vendor/` (lihat `tools/refresh-ssi-vendor.ps1`).

## 3. Endpoint CKG — Pendaftaran (daftar)

| Method | Path | Payload utama |
| --- | --- | --- |
| POST | `/api/pkg/ssi/check-nik` | `{nik, faskes_code, is_school}` |
| POST | `/api/pkg/ssi/register-pre` | `{nik, fullname, birth_date, gender, phone_number, screening_date, wali\|null}` |
| POST | `/api/pkg/ssi/register-ckg` | `{channel:"WEB", faskes_code, faskes_name, partner_code, partner_name, partner_category_code, is_fktp, patient{nik,fullname,birth_date,gender,mobile_number,is_disability}, patient_domicile{...}, patient_school\|null, patient_job, marital_status, screening_date, screening_location{...}, wali\|null, submitter{nik,name}}` |
| POST | `/api/pkg/ssi/register-bulk` | (tersedia di bundle) |
| POST | `/api/pkg/get-quota` | `{faskes_code, full_name, birth_date, gender, mobile_number}` (pakai `{data: hasilEnkripsi}`) |
| POST | `/api/pkg/search-people` | `{data: hasilEnkripsi}` (pencarian kandidat pasien) |
| POST | `/api/pkg/ssi/update-register-additional-info` | (tersedia di bundle) |
| POST | `/api/pkg/validasi/data-pasien` | (tersedia di bundle) |
| POST | `/api/pkg/ssi/list-job` | daftar pekerjaan (dipakai untuk `patient_job`) |
| POST | `/api/pkg/ssi/list-marital-status` | daftar status pernikahan |
| POST | `/api/pkg/ssi/list-sekolah` | `{search, faskes_code, page, limit}` |
| POST | `/api/pkg/ssi/list-kelas` | `{search, jenjang_code, page, limit}` |
| POST | `/api/pkg/ssi/list-master-students` | daftar siswa master |
| POST | `/api/pkg/ssi/sync-data-siswa` | sinkron data siswa |
| POST | `/api/pkg/anak-sekolah/get-specific-student` | ambil siswa tertentu |
| POST | `/api/pkg/anak-sekolah/update-data-siswa` | update siswa |
| POST | `/api/pkg/anak-sekolah/update-profile` | update profil siswa |
| POST | `/api/pkg/anak-sekolah/skip-form-pemeriksaan` | lewati form pemeriksaan |
| POST | `/api/pkg/update-profile` | update profil |

Konstanta dari bundle `C8qaLVWH.js`:
`gender` = `"LAKI-LAKI"` / `"PEREMPUAN"`; `phone_number` diawali `62`.

## 4. Endpoint CKG — Pelayanan (layanan & pemeriksaan)

| Method | Path | Payload utama |
| --- | --- | --- |
| POST | `/api/pkg/ssi/list-kunjungan-umum` | `{page, limit, faskes_code, screening_start_date, screening_end_date, partner_code, ticket_number, patient_nik, patient_name, status}` |
| POST | `/api/pkg/ssi/list-kunjungan-sekolah` | `{user_id, faskes_code, page, limit, school_code, class_code, status, ticket_number, patient_name, patient_nik}` |
| POST | `/api/pkg/ssi/set-status` | `{faskes_code, reg_id, status_code, backdate}` — `status_code`: `hadir`, `layanan-mulai`, `layanan-selesai` |
| POST | `/api/pkg/ssi/detail-screening-ssi` | `{reg_id}` → `screening_forms`, `screening_layanan[].list_pemeriksaan[]` (berisi `pemeriksaan_link`) |
| POST | `/api/pkg/skip-form` | `{reg_id, layanan_code, pemeriksaan_code}` |
| POST | `/api/pkg/ssi/sent-report` | `{ticket_number, birth_date, is_final}` |
| POST | `/api/pkg/generate-report` | generate rapor |
| POST | `/api/pkg/encrypt-report-param` | parameter rapor terenkripsi (`token_encrypt`) |
| POST | `/api/pkg/ssi/detail-tatalaksana` | detail tatalaksana |
| POST | `/api/pkg/ssi/list-tatalaksana` | daftar tatalaksana |
| POST | `/api/pkg/tatalaksana/list-cluster` | daftar cluster |
| POST | `/api/pkg/tatalaksana/list-screening` | daftar screening |

Status daftar kunjungan yang dipakai frontend: `pendaftaran` (Belum Pemeriksaan),
`hadir`, `layanan-mulai` (Sedang Pemeriksaan), `layanan-final` (Selesai Pemeriksaan).

## 5. Form pemeriksaan (form.kemkes.go.id)

Base: `https://form.kemkes.go.id` — payload Tink AES-GCM (`{ciphertext}`), header
`Authorization: Basic ...` (lihat `src/pelayananApi.js` untuk fallback keyset/AAD/basic auth).

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/proxy/kes-screening/asik/screening/asik/form-get-one` | `{id, ctx?}` → `form_json`, `form_result`, `program_code`, `sub_program_code` |
| POST | `/api/proxy/kes-screening/asik/screening/asik/form-submit` | `{id, program_code, sub_program_code, start_date, end_date, form_result, mitra?}` |
| POST | `/api/proxy/kes-screening/asik/screening/asik/intervensi-form-submit` | sama, untuk `program_code` = `tatalaksana` |

## 6. Endpoint CKG lain (laporan, dashboard, sarana, wilayah)

- Laporan: `/api/pkg/laporan-ckg/list-report`, `/last-updated`, `/download-agregat`, `/download-individu`
- Wilayah: `/api/teritorial-service/{province,city,district,subdistrict}`, `/api/pkg/location/search-district`, `/api/pkg/ssi/kategori-lokasi`
- Sarana/faskes: `/api/pkg/sarana/get-sarana-partner`, `/api/pkg/sarana/post-sarana-sekolah-all`, `/api/pkg/ssi/{list-jenis-sarana,list-sub-jenis-sarana,list-sub-faskes,claim-sarana}`, `/api/pkg/list-activity`, `/api/pkg/list-mitra`
- Catatan: `/api/pkg/ssi/update-data-siswa`

## 7. Peta endpoint modul lain (hasil scan 183 path)

- **Imunisasi / Posyandu / Bayi-Balita**: `/api/immunization*`, `/api/layanan-imunisasi/*`, `/api/pos-imunisasi`, `/api/posyandu-bayi/*`, `/api/faskes/{posyandu,posyandu-v1,posyandu-v2,puskesmas,puskesmas-v2,msi/posyandu-v1}`, `/api/riwayat-imunisasi/*`, `/api/tata-laksana/*` (termasuk `verification/create`, `monitoring/*`, `toodlers-*`, `growth-history`, `last-antropometri`), `/api/klaim-penginputan-toddler/*`, `/api/export-import-pengukuran-bayi-balita/*`, `/api/jadwal-layanan/*`
- **PTM**: `/api/layanan-ptm/*`, `/api/ptm-individu/download`
- **PE/IK & surveilans (SESASI)**: `/api/sesasi/pe-ik/*`, `/api/sesasi/surveilans/*`, `/api/sesasi/common/*`
- **People/location**: `/api/people/search-people`, `/api/people/search/{id}`, `/api/people-service/{id}`, `/api/location/*`, `/api/region/*`
- **User management**: `/api/user-management/account-user/*`, `/api/user-management/group-pengguna/*`, `/api/user-management/izin-akses*`, `/api/user-management/activity-log/get-logs`, `/api/user-management/roles`, `/api/user-management/menu`, `/api/user-management/user-onboarding`, `/api/user-management/account-user/change-password`, dsb.

## 8. Kaitannya dengan kode ENCO yang ada

- Transport & mode direct/tab: `src/services/apiClient.js`
- Enkripsi HPKE via offscreen: `src/services/ssiCryptoClient.js`, `src/offscreen.js`, `src/vendor/*`
- Pendaftaran: `src/pendaftaranApi.js`
- Pelayanan + form.kemkes.go.id: `src/pelayananApi.js`
- Login/captcha/refresh: `src/services/asikLoginService.js`
- Tatalaksana: `src/services/tatalaksanaApi.js`
