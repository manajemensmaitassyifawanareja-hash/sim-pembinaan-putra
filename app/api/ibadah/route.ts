import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { canMonitorMusyrif, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT i.id, i.musyrif_id, i.tanggal, i.sholat_berjamaah, i.belajar_malam, i.persiapan_sekolah,
           i.santri_bermasalah, i.catatan, i.created_at, u.nama AS nama_musyrif, u.angkatan_binaan
    FROM ibadah_sekolah i
    JOIN users u ON u.id = i.musyrif_id
    WHERE 1 = 1
  `;

  if (!canViewAllAngkatan(user)) {
    if (canMonitorMusyrif(user) && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND u.angkatan_binaan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND i.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY i.tanggal DESC, i.created_at DESC LIMIT 80`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    records: res.rows.map((r) => ({
      id: Number(r.id),
      nama_musyrif: String(r.nama_musyrif),
      angkatan_binaan: r.angkatan_binaan !== null ? Number(r.angkatan_binaan) : null,
      tanggal: String(r.tanggal),
      sholat_berjamaah: Number(r.sholat_berjamaah) === 1,
      belajar_malam: Number(r.belajar_malam) === 1,
      persiapan_sekolah: Number(r.persiapan_sekolah) === 1,
      santri_bermasalah: r.santri_bermasalah ? String(r.santri_bermasalah) : "",
      catatan: r.catatan ? String(r.catatan) : "",
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "musyrif", "master_developer")) {
    return NextResponse.json({ error: "Input Ibadah & Sekolah hanya untuk Musyrif." }, { status: 403 });
  }
  const body = await req.json();
  const tanggal = String(body?.tanggal || getTodayWIB());
  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO ibadah_sekolah (musyrif_id, tanggal, sholat_berjamaah, belajar_malam, persiapan_sekolah, santri_bermasalah, catatan)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      auth.user.id,
      tanggal,
      body?.sholat_berjamaah ? 1 : 0,
      body?.belajar_malam ? 1 : 0,
      body?.persiapan_sekolah ? 1 : 0,
      body?.santri_bermasalah ? String(body.santri_bermasalah).trim() : null,
      body?.catatan ? String(body.catatan).trim() : null,
    ],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}
