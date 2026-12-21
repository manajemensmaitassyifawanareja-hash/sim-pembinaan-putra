import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { canAccessAdmin, canUpdateLaundry, canViewAllAngkatan, getTodayWIB } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  await ensureExtraTables();

  const db = getDb();
  const { searchParams } = new URL(req.url);
  const summaryOnly = searchParams.get("summary") === "1";

  const countArgs: (string | number)[] = [];
  let countSql = `
    SELECT COUNT(*) AS cnt
    FROM laundry_keluhan l
    JOIN santri s ON s.id = l.santri_id
    WHERE l.status IN ('dilaporkan', 'diproses')
  `;
  if (!canViewAllAngkatan(auth.user) && auth.user.angkatan_binaan) {
    countSql += ` AND s.angkatan = ?`;
    countArgs.push(auth.user.angkatan_binaan);
  }
  const countRes = await db.execute({ sql: countSql, args: countArgs });
  const openCount = Number(countRes.rows[0]?.cnt ?? 0);

  if (summaryOnly) {
    return NextResponse.json({ open_count: openCount });
  }

  const args: (string | number)[] = [];
  let sql = `
    SELECT l.id, l.santri_id, l.kamar_id, l.tanggal, l.jenis_keluhan, l.deskripsi,
           l.vendor_laundry, l.status, l.tindak_lanjut, l.created_at,
           s.nama AS nama_santri, s.nis, s.angkatan,
           COALESCE(k.nama_kamar, '-') AS nama_kamar,
           u.nama AS nama_pelapor
    FROM laundry_keluhan l
    JOIN santri s ON s.id = l.santri_id
    LEFT JOIN kamar k ON k.id = COALESCE(l.kamar_id, s.kamar_id)
    JOIN users u ON u.id = l.pelapor_id
    WHERE 1 = 1
  `;
  if (!canViewAllAngkatan(auth.user) && auth.user.angkatan_binaan) {
    sql += ` AND s.angkatan = ?`;
    args.push(auth.user.angkatan_binaan);
  }
  sql += ` ORDER BY CASE WHEN l.status = 'selesai' THEN 1 ELSE 0 END, l.tanggal DESC, l.id DESC LIMIT 300`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    open_count: openCount,
    records: res.rows.map((r) => ({
      id: Number(r.id),
      santri_id: Number(r.santri_id),
      kamar_id: r.kamar_id !== null ? Number(r.kamar_id) : null,
      nama_santri: String(r.nama_santri),
      nis: r.nis ? String(r.nis) : "",
      angkatan: Number(r.angkatan),
      nama_kamar: String(r.nama_kamar),
      tanggal: String(r.tanggal),
      jenis_keluhan: String(r.jenis_keluhan),
      deskripsi: String(r.deskripsi),
      vendor_laundry: r.vendor_laundry ? String(r.vendor_laundry) : "",
      status: String(r.status),
      tindak_lanjut: r.tindak_lanjut ? String(r.tindak_lanjut) : "",
      nama_pelapor: String(r.nama_pelapor),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  await ensureExtraTables();

  const body = await req.json();
  const santriId = Number(body?.santri_id);
  const kamarId = body?.kamar_id ? Number(body.kamar_id) : null;
  const tanggal = String(body?.tanggal || getTodayWIB());
  const jenisKeluhan = String(body?.jenis_keluhan ?? "").trim();
  const deskripsi = String(body?.deskripsi ?? "").trim();
  const vendorLaundry = String(body?.vendor_laundry ?? "").trim();
  const tindakLanjut = String(body?.tindak_lanjut ?? "").trim();

  if (!santriId || !jenisKeluhan || !deskripsi) {
    return NextResponse.json(
      { error: "Pilih santri, jenis keluhan, dan isi deskripsi keluhan." },
      { status: 400 }
    );
  }

  const db = getDb();
  let resolvedKamarId = kamarId;
  if (!resolvedKamarId) {
    const sRes = await db.execute({ sql: "SELECT kamar_id FROM santri WHERE id = ? LIMIT 1", args: [santriId] });
    resolvedKamarId = sRes.rows[0]?.kamar_id ? Number(sRes.rows[0].kamar_id) : null;
  }

  const ins = await db.execute({
    sql: `INSERT INTO laundry_keluhan (santri_id, kamar_id, pelapor_id, tanggal, jenis_keluhan, deskripsi, vendor_laundry, status, tindak_lanjut)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'dilaporkan', ?)`,
    args: [santriId, resolvedKamarId, auth.user.id, tanggal, jenisKeluhan, deskripsi, vendorLaundry || null, tindakLanjut || null],
  });
  return NextResponse.json({ ok: true, id: Number(ins.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canUpdateLaundry(auth.user)) {
    return NextResponse.json(
      { error: "Hanya Admin, WKS, PJ Angkatan, atau Master Developer yang dapat memperbarui keluhan laundry." },
      { status: 403 }
    );
  }
  await ensureExtraTables();

  const body = await req.json();
  const id = Number(body?.id);
  const status = String(body?.status || "");
  const tindakLanjut = body?.tindak_lanjut !== undefined ? String(body.tindak_lanjut).trim() : null;
  if (!id || !["dilaporkan", "diproses", "selesai"].includes(status)) {
    return NextResponse.json({ error: "Data status keluhan tidak valid." }, { status: 400 });
  }

  const db = getDb();
  await db.execute({
    sql: `UPDATE laundry_keluhan
          SET status = ?,
              tindak_lanjut = CASE WHEN ? IS NULL THEN tindak_lanjut ELSE ? END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
    args: [status, tindakLanjut, tindakLanjut, id],
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  await ensureExtraTables();
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  const db = getDb();
  await db.execute({ sql: "DELETE FROM laundry_keluhan WHERE id = ?", args: [id] });
  return NextResponse.json({ ok: true });
}
