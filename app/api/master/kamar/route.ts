import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { canManageMaster, canViewAllAngkatan, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope");

  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT k.id, k.nama_kamar, k.angkatan, k.musyrif_id, u.nama AS nama_musyrif,
           (SELECT COUNT(*) FROM santri s WHERE s.kamar_id = k.id AND s.is_active = 1) AS jumlah_santri
    FROM kamar k
    LEFT JOIN users u ON u.id = k.musyrif_id
    WHERE 1 = 1
  `;

  if (scope === "binaan" && !canViewAllAngkatan(user)) {
    if (hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND k.angkatan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND k.musyrif_id = ?`;
      args.push(user.id);
    }
  }

  sql += ` ORDER BY k.angkatan ASC, k.nama_kamar ASC`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    kamar: res.rows.map((r) => ({
      id: Number(r.id),
      nama_kamar: String(r.nama_kamar),
      angkatan: Number(r.angkatan),
      musyrif_id: r.musyrif_id !== null ? Number(r.musyrif_id) : null,
      nama_musyrif: r.nama_musyrif ? String(r.nama_musyrif) : null,
      jumlah_santri: Number(r.jumlah_santri ?? 0),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const namaKamar = String(body?.nama_kamar ?? "").trim();
    const angkatan = Number(body?.angkatan);
    const musyrifId = body?.musyrif_id ? Number(body.musyrif_id) : null;

    if (!namaKamar || ![10, 11, 12].includes(angkatan)) {
      return NextResponse.json({ error: "Nama kamar dan angkatan (10/11/12) wajib diisi." }, { status: 400 });
    }

    const db = getDb();
    if (musyrifId) {
      const cntRes = await db.execute({
        sql: `SELECT COUNT(*) AS cnt FROM kamar WHERE musyrif_id = ?`,
        args: [musyrifId],
      });
      if (Number(cntRes.rows[0]?.cnt ?? 0) >= 4) {
        return NextResponse.json(
          { error: "Setiap musyrif maksimal memegang 4 kamar." },
          { status: 400 }
        );
      }
    }
    const inserted = await db.execute({
      sql: `INSERT INTO kamar (nama_kamar, angkatan, musyrif_id) VALUES (?, ?, ?)`,
      args: [namaKamar, angkatan, musyrifId],
    });
    return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menambah kamar.";
    if (msg.toLowerCase().includes("unique")) {
      return NextResponse.json({ error: "Nama kamar sudah ada." }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const body = await req.json();
  const id = Number(body?.id);
  const namaKamar = String(body?.nama_kamar ?? "").trim();
  const angkatan = Number(body?.angkatan);
  const musyrifId = body?.musyrif_id ? Number(body.musyrif_id) : null;
  if (!id || !namaKamar || ![10, 11, 12].includes(angkatan)) {
    return NextResponse.json({ error: "Data kamar tidak lengkap." }, { status: 400 });
  }
  const db = getDb();
  if (musyrifId) {
    const cntRes = await db.execute({
      sql: `SELECT COUNT(*) AS cnt FROM kamar WHERE musyrif_id = ? AND id != ?`,
      args: [musyrifId, id],
    });
    if (Number(cntRes.rows[0]?.cnt ?? 0) >= 4) {
      return NextResponse.json(
        { error: "Setiap musyrif maksimal memegang 4 kamar." },
        { status: 400 }
      );
    }
  }
  await db.execute({
    sql: `UPDATE kamar SET nama_kamar = ?, angkatan = ?, musyrif_id = ? WHERE id = ?`,
    args: [namaKamar, angkatan, musyrifId, id],
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  const db = getDb();
  await db.execute({ sql: `DELETE FROM kamar WHERE id = ?`, args: [id] });
  return NextResponse.json({ ok: true });
}
