import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { isSafeImageOrUrl } from "@/lib/image";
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
    SELECT rv.id, rv.kamar_id, rv.musyrif_id, rv.tanggal, rv.foto_url, rv.temuan_sarpras, rv.status_sarpras, rv.catatan, rv.created_at,
           k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
    FROM room_visit rv
    JOIN kamar k ON k.id = rv.kamar_id
    JOIN users u ON u.id = rv.musyrif_id
    WHERE 1 = 1
  `;

  if (!canViewAllAngkatan(user)) {
    if (canMonitorMusyrif(user) && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND k.angkatan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND rv.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY rv.tanggal DESC, rv.created_at DESC LIMIT 80`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    visits: res.rows.map((r) => ({
      id: Number(r.id),
      kamar_id: Number(r.kamar_id),
      nama_kamar: String(r.nama_kamar),
      angkatan: Number(r.angkatan),
      nama_musyrif: String(r.nama_musyrif),
      tanggal: String(r.tanggal),
      foto_url: r.foto_url ? String(r.foto_url) : "",
      temuan_sarpras: r.temuan_sarpras ? String(r.temuan_sarpras) : "",
      status_sarpras: String(r.status_sarpras),
      catatan: r.catatan ? String(r.catatan) : "",
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "musyrif", "pj_angkatan", "master_developer")) {
    return NextResponse.json({ error: "Input Room Visit hanya untuk Musyrif / PJ Angkatan." }, { status: 403 });
  }
  const body = await req.json();
  const kamarId = Number(body?.kamar_id);
  const tanggal = String(body?.tanggal || getTodayWIB());
  const fotoUrl = String(body?.foto_url ?? "").trim();
  const temuanSarpras = body?.temuan_sarpras ? String(body.temuan_sarpras).trim() : null;
  const statusSarpras = ["aman", "rusak_dilaporkan", "selesai"].includes(String(body?.status_sarpras))
    ? String(body.status_sarpras)
    : temuanSarpras
      ? "rusak_dilaporkan"
      : "aman";
  const catatan = body?.catatan ? String(body.catatan).trim() : null;

  if (!kamarId) return NextResponse.json({ error: "Pilih kamar terlebih dahulu." }, { status: 400 });
  if (fotoUrl && !isSafeImageOrUrl(fotoUrl)) {
    return NextResponse.json({ error: "Foto tidak valid atau terlalu besar." }, { status: 400 });
  }

  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO room_visit (kamar_id, musyrif_id, tanggal, foto_url, temuan_sarpras, status_sarpras, catatan)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [kamarId, auth.user.id, tanggal, fotoUrl || null, temuanSarpras, statusSarpras, catatan],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "master_developer", "wks_pembinaan", "admin_pembinaan", "pj_angkatan")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const body = await req.json();
  const id = Number(body?.id);
  const status = String(body?.status_sarpras);
  if (!id || !["aman", "rusak_dilaporkan", "selesai"].includes(status)) {
    return NextResponse.json({ error: "Status tidak valid." }, { status: 400 });
  }
  const db = getDb();
  await db.execute({
    sql: `UPDATE room_visit SET status_sarpras = ? WHERE id = ?`,
    args: [status, id],
  });
  return NextResponse.json({ ok: true });
}
