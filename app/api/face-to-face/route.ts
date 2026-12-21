import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { canAccessFaceToFace, canViewSensitiveF2F, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!canAccessFaceToFace(user)) {
    return NextResponse.json(
      { error: "Menu Face to Face bersifat privat dan tidak dapat diakses oleh role ini." },
      { status: 403 }
    );
  }

  const db = getDb();
  const isFullMonitor = hasRole(user, "master_developer", "wks_pembinaan");
  const isPJ = hasRole(user, "pj_angkatan");

  const args: (string | number)[] = [];
  let sql = `
    SELECT f.id, f.santri_id, f.musyrif_id, f.tanggal, f.topik, f.tindak_lanjut, f.is_sensitif, f.created_at,
           s.nama AS nama_santri, s.angkatan, k.nama_kamar, u.nama AS nama_musyrif
    FROM face_to_face f
    JOIN santri s ON s.id = f.santri_id
    LEFT JOIN kamar k ON k.id = s.kamar_id
    JOIN users u ON u.id = f.musyrif_id
    WHERE 1 = 1
  `;

  if (!isFullMonitor) {
    if (isPJ && user.angkatan_binaan) {
      sql += ` AND (s.angkatan = ? OR f.musyrif_id = ?)`;
      args.push(user.angkatan_binaan, user.id);
    } else {
      sql += ` AND f.musyrif_id = ?`;
      args.push(user.id);
    }
  }
  sql += ` ORDER BY f.tanggal DESC, f.created_at DESC LIMIT 100`;

  const res = await db.execute({ sql, args });
  const records = res.rows
    .filter((r) => {
      const isSens = Number(r.is_sensitif) === 1;
      if (!isSens) return true;
      return canViewSensitiveF2F(user, Number(r.musyrif_id), r.angkatan !== null ? Number(r.angkatan) : null);
    })
    .map((r) => ({
      id: Number(r.id),
      santri_id: Number(r.santri_id),
      nama_santri: String(r.nama_santri),
      nama_kamar: r.nama_kamar ? String(r.nama_kamar) : "-",
      angkatan: Number(r.angkatan),
      nama_musyrif: String(r.nama_musyrif),
      tanggal: String(r.tanggal),
      topik: String(r.topik),
      tindak_lanjut: r.tindak_lanjut ? String(r.tindak_lanjut) : "",
      is_sensitif: Number(r.is_sensitif) === 1,
    }));

  return NextResponse.json({ records });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "musyrif", "pj_angkatan", "master_developer")) {
    return NextResponse.json({ error: "Input 1H1S hanya untuk Musyrif / PJ Angkatan." }, { status: 403 });
  }
  const body = await req.json();
  const santriId = Number(body?.santri_id);
  const topik = String(body?.topik ?? "").trim();
  const tindakLanjut = body?.tindak_lanjut ? String(body.tindak_lanjut).trim() : null;
  const isSensitif = body?.is_sensitif ? 1 : 0;
  const tanggal = String(body?.tanggal || getTodayWIB());

  if (!santriId || !topik) {
    return NextResponse.json({ error: "Pilih santri dan isi ringkasan topik obrolan." }, { status: 400 });
  }

  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO face_to_face (santri_id, musyrif_id, tanggal, topik, tindak_lanjut, is_sensitif)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [santriId, auth.user.id, tanggal, topik, tindakLanjut, isSensitif],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}
