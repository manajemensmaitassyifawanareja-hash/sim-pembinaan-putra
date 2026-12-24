import { getDb } from "./turso";
import { DEFAULT_BRANDING, sanitizeBranding, type BrandingSettings } from "./branding";

let ensured = false;

async function ensureColumn(
  db: ReturnType<typeof getDb>,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  try {
    const info = await db.execute(`PRAGMA table_info(${table})`);
    const exists = info.rows.some((r) => String(r.name) === column);
    if (!exists) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  } catch {
    // Abaikan jika kolom sudah ada atau driver menolak pragma
  }
}

export async function ensureExtraTables(): Promise<void> {
  if (ensured) return;
  const db = getDb();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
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
    )
  `);

  await db.execute(`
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
    )
  `);

  // Safe migration for v2 -> v3: laundry_keluhan.tindak_lanjut
  await ensureColumn(db, "laundry_keluhan", "tindak_lanjut", "TEXT");

  // Safe migrations for v4.0: laporan_5r (10-item checklist + 1-4 photos)
  await ensureColumn(db, "laporan_5r", "checklist_json", "TEXT");
  await ensureColumn(db, "laporan_5r", "foto_urls", "TEXT");

  // Safe migrations for v4.0: ibadah_sekolah split (Pendampingan Sholat & Berangkat Sekolah)
  await ensureColumn(db, "ibadah_sekolah", "jenis", "TEXT");
  await ensureColumn(db, "ibadah_sekolah", "waktu_sholat", "TEXT");
  await ensureColumn(db, "ibadah_sekolah", "santri_masbuk", "TEXT");
  await ensureColumn(db, "ibadah_sekolah", "santri_madol", "TEXT");
  await ensureColumn(db, "ibadah_sekolah", "santri_sakit", "TEXT");
  await ensureColumn(db, "ibadah_sekolah", "santri_telat", "TEXT");

  // New table for v4.0: Ribat Malam
  await db.execute(`
    CREATE TABLE IF NOT EXISTS ribat_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      musyrif_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tanggal DATE NOT NULL,
      checklist_json TEXT,
      total_selesai INTEGER DEFAULT 0,
      catatan TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  ensured = true;
}

export async function getAppSettings(): Promise<BrandingSettings> {
  try {
    await ensureExtraTables();
    const db = getDb();
    const res = await db.execute({
      sql: "SELECT value FROM app_settings WHERE key = 'branding' LIMIT 1",
      args: [],
    });
    const raw = res.rows[0]?.value;
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(String(raw)) as Partial<BrandingSettings>;
    return sanitizeBranding(parsed);
  } catch {
    return DEFAULT_BRANDING;
  }
}

export async function saveAppSettings(next: BrandingSettings): Promise<BrandingSettings> {
  await ensureExtraTables();
  const clean = sanitizeBranding(next);
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at)
          VALUES ('branding', ?, CURRENT_TIMESTAMP)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    args: [JSON.stringify(clean)],
  });
  return clean;
}
