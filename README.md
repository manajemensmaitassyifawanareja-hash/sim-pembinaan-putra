# SIM Pembinaan Putra — Monitoring Kinerja Musyrif

Aplikasi web **SIM Pembinaan Putra** berbasis **Next.js (App Router + TypeScript) + Tailwind CSS + Turso** dengan desain **Frosted Aurora Glass** (Light & Dark Glass).

## Fitur Utama
- **RBAC 10 Role & Maksimal 2 Amanah per Ustadz:** `master_developer`, `wks_pembinaan`, `admin_pembinaan`, `pj_uks`, `pj_angkatan` (10/11/12), dan `musyrif` (10/11/12). Ustadz bisa merangkap maksimal 2 amanah (misalnya `musyrif` + `pj_angkatan`).
- **Dashboard WKS & PJ Angkatan:** Matriks kepatuhan harian Musyrif (5R, Room Visit, Ibadah & Sekolah, 1H1S, 1H1O), Galeri Foto 5R, rekap santri sakit aktif, dan alert catatan sensitif. Mode ganda otomatis untuk Ustadz yang merangkap Musyrif + PJ Angkatan.
- **Master Data (Admin & Master Developer):** Kelola Ustadz (validasi maks 2 amanah), Ruangan/Kamar, dan Data Santri.
- **Pendampingan 5R:** Form cepat khusus Musyrif (hanya ceklis "Kamar Sudah Dibersihkan" + foto terkompresi otomatis + catatan opsional).
- **Room Visit:** Laporan kunjungan kamar & tracking kerusakan sarpras.
- **Pendampingan Ibadah & Sekolah:** Ceklis harian + *exception reporting* santri bermasalah/absen.
- **Kesehatan Murid (PJ UKS):** Dropdown berjenjang **Kamar -> Santri**, pencatatan keluhan, tindakan/obat, dan status penanganan.
- **Face to Face (1H1S):** Target 1 hari 1 santri dengan flag **Rahasia/Sensitif** (otomatis tersembunyi dari Admin & PJ UKS).
- **Komunikasi Orang Tua (1H1O):** Target 1 hari 1 orang tua + unggah tangkapan layar bukti.
- **Berkas SOP:** Tambah berkas SOP (Admin), persetujuan (WKS), dan tombol **"Sudah Membaca & Memahami"** bagi seluruh staf.

## Cara Upload ke GitHub (Paling Mudah — Tanpa CMD)
1. Ekstrak file `sim-pembinaan-putra.zip`.
2. Buka repository GitHub Anda (`sim-pembinaan-putra`).
3. Klik **uploading an existing file** (atau **Add file -> Upload files**).
4. Seret (*drag & drop*) semua isi folder hasil ekstrak (file `package.json`, `app`, `components`, `lib`, dll — **jangan** unggah folder `node_modules` atau `.env.local`).
5. Klik **Commit changes**.

## Cara Deploy ke Vercel
1. Buka **https://vercel.com** dan masuk dengan GitHub sekolah.
2. Klik **Add New -> Project** -> pilih repository `sim-pembinaan-putra`.
3. Buka bagian **Environment Variables**, lalu tambahkan 4 variabel wajib ini:
   - `TURSO_DATABASE_URL` = `libsql://sim-pembinaan-sarprassmaitabsw.aws-ap-southeast-1.turso.io`
   - `TURSO_AUTH_TOKEN` = *(Auth Token dari dashboard Turso Anda)*
   - `SESSION_SECRET` = *(string acak panjang minimal 32 karakter)*
   - `SETUP_KEY` = *(kode rahasia buatan Anda untuk aktivasi akun Master Developer pertama kali)*
4. Klik **Deploy**.

## Cara Mengaktifkan Akun Master Developer Pertama Kali
Setelah web online di Vercel:
1. Buka halaman `/login`, lalu klik tab **Aktivasi Awal**.
2. Isi **Nama**, **Email**, **Password Baru**, dan **Kode SETUP_KEY** (harus sama persis dengan variabel `SETUP_KEY` di Vercel).
3. Klik **Aktifkan Akun Master Developer**.
4. Masuk kembali lewat tab **Masuk**, lalu tambahkan akun WKS, Admin, PJ UKS, PJ Angkatan, dan Musyrif melalui menu **Master Data**.

> **Catatan Foto:** Secara default foto 5R, Room Visit, dan bukti 1H1O dikompresi otomatis di browser (maks ~80–120 KB JPEG) agar langsung jalan tanpa perlu daftar layanan tambahan. Anda juga bisa menempelkan tautan foto eksternal (Google Drive / Cloudinary). Jika nanti jumlah foto sudah sangat banyak (ribuan foto/tahun), disarankan memakai URL Cloudinary/penyimpanan objek.
