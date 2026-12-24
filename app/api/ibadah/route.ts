import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { WAKTU_SHOLAT_OPTIONS } from "@/lib/checklist";
import { canMonitorMusyrif, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  await ensureExtraTables();

  const { searchParams } = new URL(req.url);
  const jenisFilter = searchParams.get("jenis"); // "sholat" | "sekolah" | null

  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT i.id, i.musyrif_id, i.tanggal, i.jenis, i.waktu_sholat,
           i.sholat_berjamaah, i.belajar_malam, i.persiapan_sekolah,
           i.santri_masbuk, i.santri_madol, i.santri_sakit, i.santri_telat,
           i.santri_bermasalah, i.catatan, i.created_at,
           u.nama AS nama_musyrif, u.angkatan_binaan
    FROM ibadah_sekolah i
    JOIN users u ON u.id = i.musyrif_id
    WHERE 1 = 1
  `;

  if (jenisFilter === "sholat") {
    sql += ` AND (i.jenis = 'sholat' OR i.jenis IS NULL OR i.jenis = '')`;
  } else if (jenisFilter === "sekolah") {
    sql += ` AND (i.jenis = 'sekolah' OR i.jenis IS NULL OR i.jenis = '')`;
  }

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
  sql += ` ORDER BY i.tanggal DESC, i.created_at DESC LIMIT 100`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    records: res.rows.map((r) => ({
      id: Number(r.id),
      musyrif_id: Number(r.musyrif_id),
      nama_musyrif: String(r.nama_musyrif),
      angkatan_binaan: r.angkatan_binaan !== null ? Number(r.angkatan_binaan) : null,
      tanggal: String(r.tanggal),
      jenis: r.jenis ? String(r.jenis) : "gabungan",
      waktu_sholat: r.waktu_sholat ? String(r.waktu_sholat) : "",
      sholat_berjamaah: Number(r.sholat_berjamaah) === 1,
      persiapan_sekolah: Number(r.persiapan_sekolah) === 1,
      santri_masbuk: r.santri_masbuk ? String(r.santri_masbuk) : "",
      santri_madol: r.santri_madol ? String(r.santri_madol) : "",
      santri_sakit: r.santri_sakit ? String(r.santri_sakit) : "",
      santri_telat: r.santri_telat ? String(r.santri_telat) : "",
      santri_bermasalah: r.santri_bermasalah ? String(r.santri_bermasalah) : "",
      catatan: r.catatan ? String(r.catatan) : "",
      created_at: String(r.created_at),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "musyrif", "master_developer")) {
    return NextResponse.json({ error: "Input Ibadah & Sekolah hanya untuk Musyrif." }, { status: 403 });
  }

  await ensureExtraTables();
  const body = await req.json();
  const tanggal = String(body?.tanggal || getTodayWIB());
  const jenis = body?.jenis === "sekolah" ? "sekolah" : "sholat";
  const catatan = body?.catatan ? String(body.catatan).trim() : null;

  const db = getDb();

  if (jenis === "sholat") {
    const waktuSholat = String(body?.waktu_sholat || "").trim();
    if (!WAKTU_SHOLAT_OPTIONS.includes(waktuSholat as (typeof WAKTU_SHOLAT_OPTIONS)[number])) {
      return NextResponse.json({ error: "Pilih waktu sholat terlebih dahulu." }, { status: 400 });
    }
    const santriMasbuk = body?.santri_masbuk ? String(body.santri_masbuk).trim() : null;
    const santriMadol = body?.santri_madol ? String(body.santri_madol).trim() : null;
    const combined: string[] = [];
    if (santriMasbuk) combined.push(`Masbuk: ${santriMasbuk}`);
    if (santriMadol) combined.push(`Madol/Tidak berjamaah: ${santriMadol}`);
    const santriBermasalah = combined.length > 0 ? combined.join(" | ") : null;

    const inserted = await db.execute({
      sql: `INSERT INTO ibadah_sekolah
            (musyrif_id, tanggal, jenis, waktu_sholat, sholat_berjamaah, belajar_malam, persiapan_sekolah,
             santri_masbuk, santri_madol, santri_bermasalah, catatan)
            VALUES (?, ?, 'sholat', ?, ?, 0, 0, ?, ?, ?, ?)`,
      args: [
        auth.user.id,
        tanggal,
        waktuSholat,
        body?.sholat_berjamaah ? 1 : 0,
        santriMasbuk,
        santriMadol,
        santriBermasalah,
        catatan,
      ],
    });
    return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
  }

  // jenis === "sekolah"
  const santriSakit = body?.santri_sakit ? String(body.santri_sakit).trim() : null;
  const santriTelat = body?.santri_telat ? String(body.santri_telat).trim() : null;
  const combined: string[] = [];
  if (santriSakit) combined.push(`Sakit: ${santriSakit}`);
  if (santriTelat) combined.push(`Telat: ${santriTelat}`);
  const santriBermasalah = combined.length > 0 ? combined.join(" | ") : null;

  const inserted = await db.execute({
    sql: `INSERT INTO ibadah_sekolah
          (musyrif_id, tanggal, jenis, sholat_berjamaah, belajar_malam, persiapan_sekolah,
           santri_sakit, santri_telat, santri_bermasalah, catatan)
          VALUES (?, ?, 'sekolah', 0, 0, ?, ?, ?, ?, ?)`,
    args: [
      auth.user.id,
      tanggal,
      body?.persiapan_sekolah ? 1 : 0,
      santriSakit,
      santriTelat,
      santriBermasalah,
      catatan,
    ],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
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
    await db.execute({ sql: `DELETE FROM ibadah_sekolah WHERE id = ?`, args: [id] });
  } else {
    await db.execute({ sql: `DELETE FROM ibadah_sekolah WHERE id = ? AND musyrif_id = ?`, args: [id, auth.user.id] });
  }
  return NextResponse.json({ ok: true });
}
