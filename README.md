# TIM PEMBINAAN PUTRA — v3

Sistem Monitoring & Pengasuhan Asrama berbasis **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS**, dan **Turso (libSQL/SQLite)**.

> *Satu Hati Menginspirasi, Bersama Tuntaskan Misi.*

## Ringkasan Fitur v3

- **Tema Dinamis & Studio Master (`/master`, khusus `master_developer`):**
  - Warna default maroon `#7e0f26` & emas `#f1b70e`, frosted glass Light/Dark mode.
  - 7 pilihan Google Fonts, **Skala Ukuran Font** (`kecil` / `normal` / `besar`), **3 Gaya Animasi Loading** (`cincin-emas`, `pulse-logo`, `minimalis`), pesan loading berganti otomatis, dan **Teks Footer kustom**.
  - SSR branding di `app/layout.tsx` agar warna & logo langsung tampil tanpa kedipan tema lama.
- **Panel Admin 12 Modul (`/admin`, khusus `admin_pembinaan` & `master_developer`):**
  - Modal **Edit** untuk `santri` (pindah kamar, ortu, no WA, riwayat medis), `guru` (lengkapi email asli, password, maks. 2 amanah, angkatan binaan), dan `ruangan` (ganti musyrif).
  - Pencarian & filter (`Angkatan`, `Kamar`, `Status`) di `/admin`, `/paket`, `/laundry`, dan `/kesehatan`.
  - **Input Manual Lengkap** untuk semua 12 modul dari satu halaman.
  - Impor Excel (`.xlsx`/`.csv`) & link Google Sheets multi-tab dengan `parseKamarDanMusyrif()`, `expandMergedCells()`, dan opsi centang **`Mode Update Kontak/NIS saja (jangan timpa kamar)`**.
  - Tanpa fallback gambar eksternal (`via.placeholder.com` dihapus).
- **Matriks Kepatuhan 5R Bulanan & Export WKS:**
  - Tampilan tanggal `1–31` per bulan (`YYYY-MM`) di tab `rekap_5r` `/admin` lengkap total hari & persentase.
  - Tombol **Export Excel Bulanan** dan **Cetak / Save PDF** berlogo & slogan.
- **Penyempurnaan Operasional:**
  - **Ganti Password Mandiri** (`PATCH /api/auth/password`) dari modal di sidebar `AppShell`.
  - **Badge Notifikasi Sidebar** untuk `Paket Santri` (`menunggu`) dan `Keluhan Laundry` (`dilaporkan`/`diproses`).
  - **Tindak Lanjut Laundry** (`tindak_lanjut`) di `/laundry`.
  - **Edit Tindakan/Obat UKS** (`tindakan_obat`) di `/kesehatan` untuk `pj_uks` & `master_developer`.
  - **Tombol `Chat WA` Orang Tua** (`https://wa.me/62...`) otomatis di `/ortu` dan `/paket`.

## Environment Variables Wajib (Vercel / `.env.local`)

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `SESSION_SECRET` (minimal 16 karakter)
- `SETUP_KEY`

## Database (14 Tabel)

- 11 tabel inti di `schema.sql`: `users`, `kamar`, `santri`, `laporan_5r`, `room_visit`, `ibadah_sekolah`, `kesehatan_murid`, `face_to_face`, `komunikasi_ortu`, `berkas_sop`, `sop_konfirmasi`.
- 3 tabel tambahan otomatis dibuat via `lib/db-init.ts` (`ensureExtraTables()`): `app_settings`, `paket_santri`, `laundry_keluhan` (termasuk safe migration kolom `tindak_lanjut`).

## Deploy ke Vercel

1. Ekstrak `tim-pembinaan-putra-v3.zip` ke repository GitHub (`sim-pembinaan-putra`).
2. Import di Vercel dengan Framework Preset **`Next.js`**.
3. Isi 4 Environment Variables di atas.
4. Deploy — tidak perlu menjalankan SQL migrasi manual karena `ensureExtraTables()` berjalan otomatis.

## Cara Uji Coba Fitur Baru v3

1. Login sebagai `master_developer` → buka `/master`, uji toggle **Light/Dark Mode** pada panel pratinjau, ubah **Skala Font**, **Gaya Loading**, dan **Teks Footer**, lalu klik **Simpan & Terapkan**.
2. Uji akses `PUT /api/settings` menggunakan akun non-`master_developer` → harus mengembalikan **`403 Forbidden`**.
3. Buka `/admin` → uji tombol **Edit** pada `santri`, `guru`, dan `ruangan`, lalu uji **Input Manual** dan checkbox **Mode Update Kontak/NIS saja** saat impor santri.
4. Buka tab **Rekap 5R** di `/admin` → pilih bulan `YYYY-MM`, klik **Export Excel Bulanan** dan **Cetak / Save PDF**.
5. Buka `/paket` & `/ortu` → pastikan tombol **Chat WA** membuka `https://wa.me/62...` dan badge jumlah `menunggu` muncul di sidebar.
6. Buka `/laundry` → uji tombol **Update & Tindak Lanjut**; buka `/kesehatan` sebagai `pj_uks` → uji tombol **Edit Obat**.
7. Klik tombol **Password** di kiri bawah sidebar untuk mengganti password sendiri (verifikasi password lama).
