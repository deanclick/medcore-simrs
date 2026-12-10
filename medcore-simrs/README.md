# MedCore SIMRS: Rawat Jalan

SIMRS khusus **rawat jalan**. Modul lain (farmasi, inventory, logistik, radiologi/PACS, IGD, BDRS, sarana RS) dikerjakan kelompok lain.

## Alur
1. **Pasien daftar sendiri dari portal** (`/register`): isi data diri + email + sandi. **No. Rekam Medis dibuat otomatis oleh sistem**, pasien tidak perlu tahu atau mengetik nomor RM. Kalau NIK pernah didaftarkan di loket dan tanggal lahir cocok, akun ditautkan ke No. RM lama.
2. Pasien **daftar kunjungan online** (poli, dokter, tanggal). Untuk hari ini langsung dapat **nomor antrean poli** (mis. `GEN-007`); untuk hari lain, nomor diambil pada hari kunjungan lewat tombol **Ambil Nomor Antrean**. Petugas pendaftaran tetap bisa mendaftarkan pasien di loket.
3. **Nomor antrean dibuat per poli, per hari** (format `KODEPOLI-NNN`), reset tiap hari, tidak bisa bentrok.
4. **Perawat** mengukur dan menginput **tanda vital** (TD, suhu, berat badan wajib) + keluhan awal di menu Antrean, **lalu** memanggil pasien. Tombol Panggil nonaktif sebelum tanda vital diisi.
5. **Dokter** hanya melihat pasien miliknya, membuka rekam medis setelah dipanggil (tanda vital dari perawat tampil read-only), mengisi anamnesis, diagnosis ICD-10, resep, lab, lalu menerbitkan **surat kontrol / rujukan / surat sakit** (PDF), dan menyelesaikan kunjungan.
6. Resume kunjungan dan surat-surat (PDF) bisa diunduh dokter maupun pasien dari portal.

## Pembaruan v3
1. **Pendaftaran loket: Pasien Lama / Pasien Baru.** Pasien lama dicari dengan No. RM, NIK, nama, atau no. telepon, lalu langsung dibuatkan kunjungan + nomor antrean. Pasien baru dengan NIK yang sudah terdaftar ditolak dan diarahkan ke Pasien Lama (No. RM tidak ganda). Daftar dua kali di poli yang sama pada hari yang sama juga ditolak.
2. **Scan KTP** (pasien baru di loket dan di halaman daftar akun pasien): foto KTP dibaca dengan OCR di browser (tesseract.js), isian terisi otomatis dan ditandai biru. NIK dicocokkan silang dengan tanggal lahir & jenis kelamin (kode di dalam NIK). Foto KTP disimpan sebagai berkas pasien. **Hasil scan wajib diperiksa petugas.**
3. **Kontak keluarga / penanggung jawab**: bisa banyak, satu ditandai kontak darurat utama. Diisi saat pendaftaran, diubah petugas di Data Pasien, atau oleh pasien sendiri di Portal > Profil. Dokter melihatnya di RME.
4. **Berkas pasien**: unggah JPG/PNG/WEBP/PDF (maks 10 MB) per kategori (KTP, kartu BPJS, rujukan luar, hasil lab luar, ...). File disimpan di folder `server/uploads/`, database menyimpan datanya. Hapus = disembunyikan (arsip tetap ada untuk audit).
5. **Paket resep**: dokter klik paket → semua obat + aturan pakai terisi. Paket **pribadi per dokter** (hanya dokter itu yang lihat/ubah, menu *Paket Resep*) dan paket **bersama** buatan admin (semua poli atau satu poli). Bisa juga "Simpan sebagai paket" langsung dari resep yang sedang diisi. Jumlah obat dihitung otomatis dari dosis × frekuensi × hari.
6. **Data master dari database, diatur admin** (akun `sysadmin@medcore.local`): Dokter & Pengguna, Poli, Obat, Tes Lab, ICD-10, Paket Resep Bersama, dan **Opsi Pilihan** (penjamin, golongan darah, agama, status kawin, hubungan keluarga, kategori berkas, jenis kunjungan, dosis/rute/frekuensi/aturan pakai resep, bentuk & satuan obat). Tidak ada lagi daftar pilihan yang ditulis di kode halaman. Data yang sudah dipakai riwayat tidak dihapus, hanya dinonaktifkan.

**Wajib setelah update:** jalankan ulang `SETUP-PERTAMA.bat` (struktur database berubah dan ada paket baru `tesseract.js`). Database demo direset.

## Akun (sandi semua: `Password123!`)
| Peran | Akun | Bisa apa |
|---|---|---|
| Admin sistem | `sysadmin@medcore.local` | Data master: dokter & pengguna, poli, obat, tes lab, ICD-10, opsi pilihan, paket resep bersama. Tidak bisa membuka data klinis pasien. |
| Petugas pendaftaran | `admin@medcore.local` | Daftar pasien lama/baru (scan KTP), kontak keluarga, berkas pasien, buat janji temu + nomor antrean. Antrean hanya dilihat. |
| Perawat | `perawat@medcore.local` (juga `perawat2`, `perawat3`) | **Input tanda vital**, lalu **panggil / panggil ulang / lewati antrean.** Hanya perawat yang memanggil. |
| Dokter | `dokter1@medcore.local` = dr. Stephen Wijaya, dst. sampai `dokter12` | Hanya melihat pasien, antrean, janji temu, dan hasil lab miliknya. Buka RME setelah dipanggil perawat, diagnosis, resep, lab, surat kontrol/rujukan/sakit, selesaikan kunjungan, unduh resume. |
| Pasien | `pasien1@medcore.local` (atau daftar akun baru di `/register`) | Daftar online, ambil/batalkan antrean, nomor antrean live, janji temu, resume + surat (PDF), hasil lab, profil, ganti sandi. |

Dokter per poli (2 dokter di tiap poli):
| Poli | Dokter |
|---|---|
| Poli Umum | dokter1 dr. Stephen Wijaya, dokter2 dr. Ahmad Fauzi |
| Penyakit Dalam | dokter3 dr. Rina Kusuma, dokter4 dr. Hendra Gunawan |
| Kardiologi | dokter5 dr. Maria Susanti, dokter6 dr. Bambang Prasetyo |
| Anak | dokter7 dr. Dewi Anggraini, dokter8 dr. Yoga Pratama |
| Obstetri & Ginekologi | dokter9 dr. Lestari Handayani, dokter10 dr. Indah Permata |
| Bedah | dokter11 dr. Fajar Nugroho, dokter12 dr. Andi Setiawan |

## Cara menjalankan (Windows + XAMPP)
1. Install **Node.js 18+** (nodejs.org, versi LTS) dan **XAMPP**.
2. Buka XAMPP Control Panel, klik **Start** di baris **MySQL**.
3. Ekstrak zip ini, lalu klik dua kali **`SETUP-PERTAMA.bat`** (hanya sekali, tunggu sampai tulisan SELESAI).
4. Klik dua kali **`START-MEDCORE.bat`**. Browser terbuka di http://localhost:5173. Jangan tutup dua jendela hitam yang muncul.

**PENTING (pembaruan ini mengubah struktur database):** jalankan ulang `SETUP-PERTAMA.bat`. Skrip setup sekarang mereset database demo lalu mengisi ulang data. Manual: matikan aplikasi, lalu di folder `server` jalankan `npm run setup`.

## Mencoba alurnya
1. Buka http://localhost:5173/register, daftar akun pasien baru. Catat No. RM yang muncul, lalu masuk.
2. Di portal, tab **Daftar Online**: pilih Poli Umum, dokter **dr. Stephen Wijaya**, tanggal hari ini. Nomor antrean per poli langsung muncul (`GEN-0xx`).
3. Logout, login `perawat@medcore.local`, menu **Antrean**: pasien tadi tombol **Panggil**-nya abu-abu. Klik **Input Vital**, isi TD, suhu, berat badan, simpan, lalu **Panggil**.
4. Login `dokter1@medcore.local`, menu **Rekam Medis**: tombol **Buka Rekam Medis** aktif, tanda vital dari perawat tampil. Isi data, diagnosis, lalu di kartu **Surat** terbitkan Surat Kontrol / Rujukan / Sakit (PDF langsung terunduh). **Selesaikan Kunjungan**.
5. Login lagi sebagai pasien: tab **Resume & Surat** berisi resume dan surat; surat kontrol otomatis membuat janji temu kontrol di tab **Janji Temu**.
6. Uji akses dokter: login `dokter3@medcore.local`, menu **Pasien Saya** hanya berisi pasien dr. Rina; membuka ID kunjungan/pasien milik dokter lain ditolak (403).

## Mencoba fitur v3
1. Login `admin@medcore.local` → **Pendaftaran** → tab **Pasien Baru** → **Scan KTP** (foto KTP / gambar contoh). Periksa isian biru, tambah kontak keluarga, pilih poli & dokter, simpan.
2. Tab **Pasien Lama** → ketik nama/No. RM/NIK → pilih → buat antrean.
3. Buka pasien di menu **Pasien** → tab **Kontak Keluarga** dan **Berkas**.
4. Login `dokter1@medcore.local` → buka RME pasien yang sudah dipanggil → di kartu **Resep Obat** klik paket (mis. "Gastritis (paket dr. Stephen)") → Kirim. Menu **Paket Resep** untuk membuat/mengubah paket pribadi.
5. Login `sysadmin@medcore.local` → **Opsi Pilihan** → mis. tambah penjamin "BPJS Ketenagakerjaan" → langsung muncul di form pendaftaran. **Dokter & Pengguna** → tambah dokter baru → langsung bisa dipilih di pendaftaran.

## Catatan teknis
- Stack: React + TypeScript + Tailwind, Express + TypeScript, Prisma, MySQL. Semua data demo sintetis.
- Hak akses dicek di server (bukan hanya disembunyikan di UI). Dokter hanya bisa mengakses antrean, janji temu, daftar pasien, detail pasien (hanya kunjungan miliknya), kunjungan/RME, resume, surat, order lab, dan resep miliknya; akses ke milik dokter lain ditolak 403 dan tercatat di audit (`ACCESS_DENIED`). Server menolak pembukaan RME sebelum pasien dipanggil perawat, dan perawat tidak bisa memanggil sebelum tanda vital diinput.
- Tanda vital disimpan di tabel `Triage` (per antrean), diinput perawat lewat `PUT /api/queue/:id/vitals`. Catatan dokter (`MedicalRecord`) tidak lagi memuat tanda vital; data vital lama tetap terbaca di resume sebagai cadangan.
- Nomor antrean: `QueueEntry` punya unique `(poli, hari, nomor)`; pembuatan diulang otomatis kalau dua pendaftar mengambil nomor yang sama. No. RM juga dibuat server dengan pola yang sama.
- Surat (`Letter`) bernomor otomatis (`SKO/`, `RUJ/`, `SKS/` + tahun + urut), tidak bisa diubah setelah terbit. Surat sakit tidak mencantumkan diagnosis (kerahasiaan medis). Pasien melihat surat setelah kunjungan selesai.
- Hasil lab di portal pasien baru tampil setelah status VERIFIED.
- Hasil lab hanya ditampilkan; daftar obat hanya referensi peresepan (stok dan penyerahan obat milik modul farmasi).
- **Scan KTP**: OCR berjalan di browser petugas (gambar tidak dikirim ke layanan luar). Saat pertama dipakai, browser mengunduh data bahasa Indonesia (~10 MB) dari CDN jsDelivr, jadi perlu internet sekali; sesudahnya tersimpan di cache browser. Akurasi bergantung pada foto: tegak, terang, tidak silau, KTP memenuhi bingkai. Untuk akurasi tinggi di loket, pertimbangkan pembaca e-KTP (card reader) resmi Dukcapil.
- **Berkas**: dikirim sebagai base64 dalam JSON (batas 15 MB khusus rute berkas), isi file dicek dari "magic bytes" (bukan hanya ekstensi). Lokasi folder bisa diganti lewat `UPLOAD_DIR` di `.env`. `SETUP-PERTAMA.bat` mereset database tetapi **tidak** menghapus folder `uploads`.
- **Hak akses baru** (dicek di server): kontak & berkas pasien bisa dibaca petugas, perawat, dan dokter (hanya pasiennya sendiri); kontak diubah petugas; berkas dihapus petugas atau pengunggahnya. Paket resep pribadi hanya bisa dilihat/diubah dokter pemiliknya. Akun ADMIN diblokir dari API klinis (`/api/patients`, `/api/queue`, `/api/encounters`, ...).
- **Opsi pilihan**: tabel `MasterOption` (`group` + `label` + urutan + aktif). Daftar *kelompok* ada di `server/src/lib/optionGroups.ts` (karena tiap kelompok terhubung ke field di form); *isi* kelompok sepenuhnya diatur admin. Endpoint publik `GET /api/options?groups=...` (hanya label, bukan data pasien).
- Tabel sisa dari proyek dasar (tagihan, inventori, SATUSEHAT) masih ada di `schema.prisma` tetapi tidak dipakai.
