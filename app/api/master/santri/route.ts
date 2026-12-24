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
  const kamarId = searchParams.get("kamar_id");
  const scope = searchParams.get("scope");

  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT s.id, s.nis, s.nama, s.kamar_id, s.angkatan, s.nama_ortu, s.no_wa_ortu, s.riwayat_medis, s.is_active,
           k.nama_kamar
    FROM santri s
    LEFT JOIN kamar k ON k.id = s.kamar_id
    WHERE s.is_active = 1
  `;

  if (kamarId) {
    sql += ` AND s.kamar_id = ?`;
    args.push(Number(kamarId));
  }

  // scope=all mengizinkan seluruh santri 3 angkatan untuk menu piket lintas kamar (Sholat & Berangkat Sekolah)
  if (scope !== "all" && !canViewAllAngkatan(user) && !hasRole(user, "pj_uks") && user.angkatan_binaan) {
    sql += ` AND s.angkatan = ?`;
    args.push(user.angkatan_binaan);
  }

  sql += ` ORDER BY s.angkatan ASC, k.nama_kamar ASC, s.nama ASC`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    santri: res.rows.map((r) => ({
      id: Number(r.id),
      nis: r.nis ? String(r.nis) : "",
      nama: String(r.nama),
      kamar_id: r.kamar_id !== null ? Number(r.kamar_id) : null,
      nama_kamar: r.nama_kamar ? String(r.nama_kamar) : "-",
      angkatan: Number(r.angkatan),
      nama_ortu: r.nama_ortu ? String(r.nama_ortu) : "",
      no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
      riwayat_medis: r.riwayat_medis ? String(r.riwayat_medis) : "",
      is_active: Number(r.is_active),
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
    const nis = body?.nis ? String(body.nis).trim() : null;
    const nama = String(body?.nama ?? "").trim();
    const kamarId = body?.kamar_id ? Number(body.kamar_id) : null;
    const angkatan = Number(body?.angkatan);
    const namaOrtu = body?.nama_ortu ? String(body.nama_ortu).trim() : null;
    const noWaOrtu = body?.no_wa_ortu ? String(body.no_wa_ortu).trim() : null;
    const riwayatMedis = body?.riwayat_medis ? String(body.riwayat_medis).trim() : null;

    if (!nama || ![10, 11, 12].includes(angkatan)) {
      return NextResponse.json({ error: "Nama santri dan angkatan (10/11/12) wajib diisi." }, { status: 400 });
    }

    const db = getDb();
    const inserted = await db.execute({
      sql: `INSERT INTO santri (nis, nama, kamar_id, angkatan, nama_ortu, no_wa_ortu, riwayat_medis, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      args: [nis || null, nama, kamarId, angkatan, namaOrtu, noWaOrtu, riwayatMedis],
    });
    return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menambah santri.";
    if (msg.toLowerCase().includes("unique")) {
      return NextResponse.json({ error: "NIS sudah terdaftar." }, { status: 409 });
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
  const nama = String(body?.nama ?? "").trim();
  const angkatan = Number(body?.angkatan);
  if (!id || !nama || ![10, 11, 12].includes(angkatan)) {
    return NextResponse.json({ error: "Data santri tidak lengkap." }, { status: 400 });
  }
  const db = getDb();
  await db.execute({
    sql: `UPDATE santri SET nis = ?, nama = ?, kamar_id = ?, angkatan = ?, nama_ortu = ?, no_wa_ortu = ?, riwayat_medis = ? WHERE id = ?`,
    args: [
      body?.nis ? String(body.nis).trim() : null,
      nama,
      body?.kamar_id ? Number(body.kamar_id) : null,
      angkatan,
      body?.nama_ortu ? String(body.nama_ortu).trim() : null,
      body?.no_wa_ortu ? String(body.no_wa_ortu).trim() : null,
      body?.riwayat_medis ? String(body.riwayat_medis).trim() : null,
      id,
    ],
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
  await db.execute({ sql: `UPDATE santri SET is_active = 0 WHERE id = ?`, args: [id] });
  return NextResponse.json({ ok: true });
}
