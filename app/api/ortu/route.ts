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
    SELECT o.id, o.santri_id, o.musyrif_id, o.tanggal, o.media, o.isi_laporan, o.respon_ortu, o.bukti_url, o.created_at,
           s.nama AS nama_santri, s.nama_ortu, s.no_wa_ortu, s.angkatan, k.nama_kamar, u.nama AS nama_musyrif
    FROM komunikasi_ortu o
    JOIN santri s ON s.id = o.santri_id
    LEFT JOIN kamar k ON k.id = s.kamar_id
    JOIN users u ON u.id = o.musyrif_id
    WHERE 1 = 1
  `;

  if (!canViewAllAngkatan(user)) {
    if (canMonitorMusyrif(user) && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND s.angkatan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND o.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY o.tanggal DESC, o.created_at DESC LIMIT 100`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    records: res.rows.map((r) => ({
      id: Number(r.id),
      santri_id: Number(r.santri_id),
      nama_santri: String(r.nama_santri),
      nama_ortu: r.nama_ortu ? String(r.nama_ortu) : "-",
      no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
      nama_kamar: r.nama_kamar ? String(r.nama_kamar) : "-",
      angkatan: Number(r.angkatan),
      nama_musyrif: String(r.nama_musyrif),
      tanggal: String(r.tanggal),
      media: String(r.media),
      isi_laporan: String(r.isi_laporan),
      respon_ortu: r.respon_ortu ? String(r.respon_ortu) : "",
      bukti_url: r.bukti_url ? String(r.bukti_url) : "",
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!hasRole(auth.user, "musyrif", "pj_angkatan", "master_developer")) {
    return NextResponse.json({ error: "Input komunikasi ortu hanya untuk Musyrif / PJ Angkatan." }, { status: 403 });
  }
  const body = await req.json();
  const santriId = Number(body?.santri_id);
  const media = ["WhatsApp", "Telepon", "Tatap Muka"].includes(String(body?.media))
    ? String(body.media)
    : "WhatsApp";
  const isiLaporan = String(body?.isi_laporan ?? "").trim();
  const responOrtu = body?.respon_ortu ? String(body.respon_ortu).trim() : null;
  const buktiUrl = String(body?.bukti_url ?? "").trim();
  const tanggal = String(body?.tanggal || getTodayWIB());

  if (!santriId || !isiLaporan) {
    return NextResponse.json({ error: "Pilih santri dan isi ringkasan komunikasi." }, { status: 400 });
  }
  if (buktiUrl && !isSafeImageOrUrl(buktiUrl)) {
    return NextResponse.json({ error: "Bukti gambar/tautan tidak valid." }, { status: 400 });
  }

  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO komunikasi_ortu (santri_id, musyrif_id, tanggal, media, isi_laporan, respon_ortu, bukti_url)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [santriId, auth.user.id, tanggal, media, isiLaporan, responOrtu, buktiUrl || null],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}
