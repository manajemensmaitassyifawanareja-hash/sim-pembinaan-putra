-- Skema Database Turso TIM PEMBINAAN PUTRA (v3 — 14 Tabel)
-- 11 tabel inti + 3 tabel v2/v3 (otomatis dibuat juga oleh lib/db-init.ts -> ensureExtraTables())

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  role_utama TEXT NOT NULL,
  role_tambahan TEXT,
  angkatan_binaan INTEGER,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS kamar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_kamar TEXT UNIQUE NOT NULL,
  angkatan INTEGER NOT NULL,
  musyrif_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS santri (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nis TEXT UNIQUE,
  nama TEXT NOT NULL,
  kamar_id INTEGER REFERENCES kamar(id) ON DELETE SET NULL,
  angkatan INTEGER NOT NULL,
  nama_ortu TEXT,
  no_wa_ortu TEXT,
  riwayat_medis TEXT,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS laporan_5r (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kamar_id INTEGER NOT NULL REFERENCES kamar(id) ON DELETE CASCADE,
  musyrif_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  sudah_dibersihkan INTEGER DEFAULT 1,
  foto_url TEXT NOT NULL,
  catatan TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS room_visit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kamar_id INTEGER NOT NULL REFERENCES kamar(id) ON DELETE CASCADE,
  musyrif_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  foto_url TEXT,
  temuan_sarpras TEXT,
  status_sarpras TEXT DEFAULT 'aman',
  catatan TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ibadah_sekolah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  musyrif_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  sholat_berjamaah INTEGER DEFAULT 1,
  belajar_malam INTEGER DEFAULT 1,
  persiapan_sekolah INTEGER DEFAULT 1,
  santri_bermasalah TEXT,
  catatan TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS kesehatan_murid (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kamar_id INTEGER NOT NULL REFERENCES kamar(id),
  santri_id INTEGER NOT NULL REFERENCES santri(id),
  pelapor_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  keluhan TEXT NOT NULL,
  status_penanganan TEXT DEFAULT 'rawat_uks',
  tindakan_obat TEXT,
  ditangani_oleh INTEGER REFERENCES users(id),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS face_to_face (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  santri_id INTEGER NOT NULL REFERENCES santri(id),
  musyrif_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  topik TEXT NOT NULL,
  tindak_lanjut TEXT,
  is_sensitif INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS komunikasi_ortu (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  santri_id INTEGER NOT NULL REFERENCES santri(id),
  musyrif_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  media TEXT DEFAULT 'WhatsApp',
  isi_laporan TEXT NOT NULL,
  respon_ortu TEXT,
  bukti_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS berkas_sop (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  judul TEXT NOT NULL,
  kategori TEXT NOT NULL,
  versi TEXT DEFAULT 'v1.0',
  file_url TEXT NOT NULL,
  status_approval TEXT DEFAULT 'disetujui',
  uploaded_by INTEGER REFERENCES users(id),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sop_konfirmasi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sop_id INTEGER NOT NULL REFERENCES berkas_sop(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dibaca_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(sop_id, user_id)
);

-- 3 Tabel Tambahan v2 & v3
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS paket_santri (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE CASCADE,
  kamar_id INTEGER REFERENCES kamar(id) ON DELETE SET NULL,
  tanggal_masuk DATE NOT NULL,
  ekspedisi TEXT,
  jenis_paket TEXT,
  catatan TEXT,
  status TEXT DEFAULT 'menunggu',
  diterima_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL,
  tanggal_diambil DATE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS laundry_keluhan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE CASCADE,
  kamar_id INTEGER REFERENCES kamar(id) ON DELETE SET NULL,
  pelapor_id INTEGER NOT NULL REFERENCES users(id),
  tanggal DATE NOT NULL,
  jenis_keluhan TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  vendor_laundry TEXT,
  status TEXT DEFAULT 'dilaporkan',
  tindak_lanjut TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
