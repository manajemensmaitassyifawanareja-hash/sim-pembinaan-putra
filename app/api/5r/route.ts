import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { isSafeImageOrUrl } from "@/lib/image";
import { canMonitorMusyrif, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  const { searchParams } = new URL(req.url);
  const tanggal = searchParams.get("tanggal") || getTodayWIB();

  const db = getDb();
  const isAll = canViewAllAngkatan(user);
  const isMonitor = canMonitorMusyrif(user);

  const args: (string | number)[] = [tanggal];
  let sql = `
    SELECT l.id, l.kamar_id, l.musyrif_id, l.tanggal, l.sudah_dibersihkan, l.foto_url, l.catatan, l.created_at,
           k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
    FROM laporan_5r l
    JOIN kamar k ON k.id = l.kamar_id
    JOIN users u ON u.id = l.musyrif_id
    WHERE l.tanggal = ?
  `;

  if (!isAll) {
    if (isMonitor && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND k.angkatan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND l.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY l.created_at DESC`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    tanggal,
    laporan: res.rows.map((r) => ({
      id: Number(r.id),
      kamar_id: Number(r.kamar_id),
      nama_kamar: String(r.nama_kamar),
      angkatan: Number(r.angkatan),
      musyrif_id: Number(r.musyrif_id),
      nama_musyrif: String(r.nama_musyrif),
      tanggal: String(r.tanggal),
      sudah_dibersihkan: Number(r.sudah_dibersihkan) === 1,
      foto_url: String(r.foto_url),
      catatan: r.catatan ? String(r.catatan) : "",
      created_at: String(r.created_at),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!hasRole(user, "musyrif", "master_developer")) {
    return NextResponse.json({ error: "Input 5R hanya untuk Musyrif (atau Master Developer)." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const kamarId = Number(body?.kamar_id);
    const sudahDibersihkan = body?.sudah_dibersihkan ? 1 : 0;
    const fotoUrl = String(body?.foto_url ?? "").trim();
    const catatan = body?.catatan ? String(body.catatan).trim() : null;
    const tanggal = String(body?.tanggal || getTodayWIB());

    if (!kamarId) {
      return NextResponse.json({ error: "Pilih kamar terlebih dahulu." }, { status: 400 });
    }
    if (sudahDibersihkan !== 1) {
      return NextResponse.json({ error: "Centang 'Kamar sudah dibersihkan' sebelum menyimpan." }, { status: 400 });
    }
    if (!isSafeImageOrUrl(fotoUrl)) {
      return NextResponse.json({ error: "Unggah foto bukti kamar (atau masukkan URL foto yang valid)." }, { status: 400 });
    }

    const db = getDb();
    const inserted = await db.execute({
      sql: `INSERT INTO laporan_5r (kamar_id, musyrif_id, tanggal, sudah_dibersihkan, foto_url, catatan)
            VALUES (?, ?, ?, 1, ?, ?)`,
      args: [kamarId, user.id, tanggal, fotoUrl, catatan],
    });
    return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
  } catch (err) {
    console.error("5R_POST_ERROR:", err);
    return NextResponse.json({ error: "Gagal menyimpan laporan 5R." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });

  const db = getDb();
  const isDevOrWks = hasRole(auth.user, "master_developer", "wks_pembinaan");
  if (isDevOrWks) {
    await db.execute({ sql: `DELETE FROM laporan_5r WHERE id = ?`, args: [id] });
  } else {
    await db.execute({ sql: `DELETE FROM laporan_5r WHERE id = ? AND musyrif_id = ?`, args: [id, auth.user.id] });
  }
  return NextResponse.json({ ok: true });
}
