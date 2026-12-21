import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { canHandleKesehatan, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT km.id, km.kamar_id, km.santri_id, km.tanggal, km.keluhan, km.status_penanganan,
           km.tindakan_obat, km.created_at,
           k.nama_kamar, s.nama AS nama_santri, s.angkatan, s.riwayat_medis,
           p.nama AS nama_pelapor, uks.nama AS nama_penangan
    FROM kesehatan_murid km
    JOIN kamar k ON k.id = km.kamar_id
    JOIN santri s ON s.id = km.santri_id
    JOIN users p ON p.id = km.pelapor_id
    LEFT JOIN users uks ON uks.id = km.ditangani_oleh
    WHERE 1 = 1
  `;

  if (!canViewAllAngkatan(user) && !hasRole(user, "pj_uks") && user.angkatan_binaan) {
    sql += ` AND s.angkatan = ?`;
    args.push(user.angkatan_binaan);
  }
  sql += ` ORDER BY CASE WHEN km.status_penanganan = 'sembuh' THEN 1 ELSE 0 END, km.created_at DESC LIMIT 100`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    records: res.rows.map((r) => ({
      id: Number(r.id),
      kamar_id: Number(r.kamar_id),
      nama_kamar: String(r.nama_kamar),
      santri_id: Number(r.santri_id),
      nama_santri: String(r.nama_santri),
      angkatan: Number(r.angkatan),
      riwayat_medis: r.riwayat_medis ? String(r.riwayat_medis) : "",
      tanggal: String(r.tanggal),
      keluhan: String(r.keluhan),
      status_penanganan: String(r.status_penanganan),
      tindakan_obat: r.tindakan_obat ? String(r.tindakan_obat) : "",
      nama_pelapor: String(r.nama_pelapor),
      nama_penangan: r.nama_penangan ? String(r.nama_penangan) : "-",
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!hasRole(user, "pj_uks", "musyrif", "pj_angkatan", "master_developer")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const body = await req.json();
  const kamarId = Number(body?.kamar_id);
  const santriId = Number(body?.santri_id);
  const keluhan = String(body?.keluhan ?? "").trim();
  const tanggal = String(body?.tanggal || getTodayWIB());
  const tindakanObat = body?.tindakan_obat ? String(body.tindakan_obat).trim() : null;

  if (!kamarId || !santriId || !keluhan) {
    return NextResponse.json({ error: "Pilih kamar, santri, dan isi keluhan sakit." }, { status: 400 });
  }

  const isUks = canHandleKesehatan(user);
  const requestedStatus = String(body?.status_penanganan || "rawat_uks");
  const allowedStatuses = ["lapor_awal", "rawat_uks", "rawat_kamar", "rujuk_rs", "sembuh"];
  const status = isUks && allowedStatuses.includes(requestedStatus) ? requestedStatus : "lapor_awal";

  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO kesehatan_murid (kamar_id, santri_id, pelapor_id, tanggal, keluhan, status_penanganan, tindakan_obat, ditangani_oleh)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [kamarId, santriId, user.id, tanggal, keluhan, status, isUks ? tindakanObat : null, isUks ? user.id : null],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canHandleKesehatan(auth.user)) {
    return NextResponse.json({ error: "Hanya PJ UKS (atau Master Developer) yang dapat memperbarui status medis." }, { status: 403 });
  }

  const body = await req.json();
  const id = Number(body?.id);
  const status = String(body?.status_penanganan);
  const tindakanObat = body?.tindakan_obat ? String(body.tindakan_obat).trim() : null;
  if (!id || !["lapor_awal", "rawat_uks", "rawat_kamar", "rujuk_rs", "sembuh"].includes(status)) {
    return NextResponse.json({ error: "Data status medis tidak valid." }, { status: 400 });
  }

  const db = getDb();
  await db.execute({
    sql: `UPDATE kesehatan_murid
          SET status_penanganan = ?, tindakan_obat = COALESCE(?, tindakan_obat), ditangani_oleh = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
    args: [status, tindakanObat, auth.user.id, id],
  });
  return NextResponse.json({ ok: true });
}
