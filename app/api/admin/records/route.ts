import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { canAccessAdmin, getCurrentMonthWIB, isMasterDev } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak. Khusus Admin Pembinaan & Master Developer." }, { status: 403 });
  }
  await ensureExtraTables();

  const { searchParams } = new URL(req.url);
  const mod = searchParams.get("module") || "santri";
  const month = searchParams.get("month") || getCurrentMonthWIB();
  const db = getDb();
  const canSeeSensitive = isMasterDev(auth.user);

  if (mod === "santri") {
    const res = await db.execute({
      sql: `SELECT s.id, s.nis, s.nama, s.kamar_id, s.angkatan, s.nama_ortu, s.no_wa_ortu, s.riwayat_medis, s.is_active,
                   COALESCE(k.nama_kamar, '-') AS nama_kamar,
                   COALESCE(u.nama, '-') AS nama_musyrif
            FROM santri s
            LEFT JOIN kamar k ON k.id = s.kamar_id
            LEFT JOIN users u ON u.id = k.musyrif_id
            ORDER BY s.is_active DESC, s.angkatan ASC, s.nama ASC`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        nis: r.nis ? String(r.nis) : "",
        nama: String(r.nama),
        kamar_id: r.kamar_id !== null ? Number(r.kamar_id) : null,
        nama_kamar: String(r.nama_kamar),
        nama_musyrif: String(r.nama_musyrif),
        angkatan: Number(r.angkatan),
        nama_ortu: r.nama_ortu ? String(r.nama_ortu) : "",
        no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
        riwayat_medis: r.riwayat_medis ? String(r.riwayat_medis) : "",
        is_active: Number(r.is_active),
      })),
    });
  }

  if (mod === "guru") {
    const res = await db.execute({
      sql: `SELECT id, nama, email, role_utama, role_tambahan, angkatan_binaan, is_active
            FROM users ORDER BY is_active DESC, nama ASC`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        nama: String(r.nama),
        email: String(r.email),
        role_utama: String(r.role_utama),
        role_tambahan: r.role_tambahan ? String(r.role_tambahan) : null,
        angkatan_binaan: r.angkatan_binaan !== null ? Number(r.angkatan_binaan) : null,
        is_active: Number(r.is_active),
      })),
    });
  }

  if (mod === "ruangan") {
    const res = await db.execute({
      sql: `SELECT k.id, k.nama_kamar, k.angkatan, k.musyrif_id,
                   COALESCE(u.nama, '-') AS nama_musyrif,
                   (SELECT COUNT(*) FROM santri s WHERE s.kamar_id = k.id AND s.is_active = 1) AS jumlah_santri
            FROM kamar k
            LEFT JOIN users u ON u.id = k.musyrif_id
            ORDER BY k.angkatan ASC, k.nama_kamar ASC`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        musyrif_id: r.musyrif_id !== null ? Number(r.musyrif_id) : null,
        nama_musyrif: String(r.nama_musyrif),
        jumlah_santri: Number(r.jumlah_santri ?? 0),
      })),
    });
  }

  if (mod === "sop") {
    const res = await db.execute({
      sql: `SELECT id, judul, kategori, versi, file_url, status_approval, created_at
            FROM berkas_sop ORDER BY created_at DESC`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        judul: String(r.judul),
        kategori: String(r.kategori),
        versi: String(r.versi),
        file_url: String(r.file_url),
        status_approval: String(r.status_approval),
        created_at: String(r.created_at),
      })),
    });
  }

  if (mod === "rekap_5r") {
    const safeMonth = /^\d{4}-\d{2}$/.test(month) ? month : getCurrentMonthWIB();
    const [yearStr, monStr] = safeMonth.split("-");
    const daysInMonth = new Date(Number(yearStr), Number(monStr), 0).getDate();

    const [kamarRes, logRes] = await Promise.all([
      db.execute({
        sql: `SELECT k.id, k.nama_kamar, k.angkatan, COALESCE(u.nama, '-') AS nama_musyrif
              FROM kamar k
              LEFT JOIN users u ON u.id = k.musyrif_id
              ORDER BY k.angkatan ASC, k.nama_kamar ASC`,
        args: [],
      }),
      db.execute({
        sql: `SELECT l.id, l.kamar_id, l.musyrif_id, l.tanggal, l.sudah_dibersihkan, l.foto_url, l.catatan,
                     k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
              FROM laporan_5r l
              JOIN kamar k ON k.id = l.kamar_id
              JOIN users u ON u.id = l.musyrif_id
              WHERE l.tanggal LIKE ?
              ORDER BY l.tanggal DESC, l.id DESC`,
        args: [`${safeMonth}%`],
      }),
    ]);

    const matrixMap = new Map<number, Set<number>>();
    for (const r of logRes.rows) {
      if (Number(r.sudah_dibersihkan) !== 1) continue;
      const kid = Number(r.kamar_id);
      const day = Number(String(r.tanggal).slice(8, 10));
      if (!day || day < 1 || day > daysInMonth) continue;
      if (!matrixMap.has(kid)) matrixMap.set(kid, new Set<number>());
      matrixMap.get(kid)!.add(day);
    }

    const matrix = kamarRes.rows.map((k) => {
      const kid = Number(k.id);
      const doneDays = Array.from(matrixMap.get(kid) ?? []).sort((a, b) => a - b);
      const totalHari = doneDays.length;
      const persen = daysInMonth > 0 ? Math.round((totalHari / daysInMonth) * 100) : 0;
      return {
        kamar_id: kid,
        nama_kamar: String(k.nama_kamar),
        angkatan: Number(k.angkatan),
        nama_musyrif: String(k.nama_musyrif),
        days_done: doneDays,
        total_hari: totalHari,
        days_in_month: daysInMonth,
        persen,
      };
    });

    return NextResponse.json({
      month: safeMonth,
      days_in_month: daysInMonth,
      matrix,
      records: logRes.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        nama_musyrif: String(r.nama_musyrif),
        sudah_dibersihkan: Number(r.sudah_dibersihkan),
        foto_url: r.foto_url ? String(r.foto_url) : "",
        catatan: r.catatan ? String(r.catatan) : "",
      })),
    });
  }

  if (mod === "ibadah") {
    const res = await db.execute({
      sql: `SELECT i.id, i.tanggal, i.sholat_berjamaah, i.belajar_malam, i.persiapan_sekolah,
                   i.santri_bermasalah, i.catatan, u.nama AS nama_musyrif, u.angkatan_binaan AS angkatan
            FROM ibadah_sekolah i
            JOIN users u ON u.id = i.musyrif_id
            ORDER BY i.tanggal DESC, i.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_musyrif: String(r.nama_musyrif),
        angkatan: r.angkatan !== null ? Number(r.angkatan) : null,
        sholat_berjamaah: Number(r.sholat_berjamaah),
        belajar_malam: Number(r.belajar_malam),
        persiapan_sekolah: Number(r.persiapan_sekolah),
        santri_bermasalah: r.santri_bermasalah ? String(r.santri_bermasalah) : "",
        catatan: r.catatan ? String(r.catatan) : "",
      })),
    });
  }

  if (mod === "room_visit") {
    const res = await db.execute({
      sql: `SELECT rv.id, rv.tanggal, rv.status_sarpras, rv.temuan_sarpras, rv.catatan, rv.foto_url,
                   k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
            FROM room_visit rv
            JOIN kamar k ON k.id = rv.kamar_id
            JOIN users u ON u.id = rv.musyrif_id
            ORDER BY rv.tanggal DESC, rv.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        nama_musyrif: String(r.nama_musyrif),
        status_sarpras: String(r.status_sarpras),
        temuan_sarpras: r.temuan_sarpras ? String(r.temuan_sarpras) : "",
        catatan: r.catatan ? String(r.catatan) : "",
        foto_url: r.foto_url ? String(r.foto_url) : "",
      })),
    });
  }

  if (mod === "f2f") {
    const res = await db.execute({
      sql: `SELECT f.id, f.tanggal, f.topik, f.tindak_lanjut, f.is_sensitif,
                   s.nama AS nama_santri, s.angkatan, COALESCE(k.nama_kamar, '-') AS nama_kamar,
                   u.nama AS nama_musyrif
            FROM face_to_face f
            JOIN santri s ON s.id = f.santri_id
            LEFT JOIN kamar k ON k.id = s.kamar_id
            JOIN users u ON u.id = f.musyrif_id
            ORDER BY f.tanggal DESC, f.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => {
        const isSens = Number(r.is_sensitif) === 1;
        const masked = isSens && !canSeeSensitive;
        return {
          id: Number(r.id),
          tanggal: String(r.tanggal),
          nama_santri: String(r.nama_santri),
          nama_kamar: String(r.nama_kamar),
          angkatan: Number(r.angkatan),
          nama_musyrif: String(r.nama_musyrif),
          topik: masked ? "[Rahasia — Khusus WKS / PJ Angkatan / Master Dev]" : String(r.topik),
          tindak_lanjut: masked ? "[Disamarkan]" : r.tindak_lanjut ? String(r.tindak_lanjut) : "",
          is_sensitif: isSens ? 1 : 0,
        };
      }),
    });
  }

  if (mod === "ortu") {
    const res = await db.execute({
      sql: `SELECT o.id, o.tanggal, o.media, o.isi_laporan, o.respon_ortu,
                   s.nama AS nama_santri, s.angkatan, s.no_wa_ortu, COALESCE(k.nama_kamar, '-') AS nama_kamar,
                   u.nama AS nama_musyrif
            FROM komunikasi_ortu o
            JOIN santri s ON s.id = o.santri_id
            LEFT JOIN kamar k ON k.id = s.kamar_id
            JOIN users u ON u.id = o.musyrif_id
            ORDER BY o.tanggal DESC, o.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_santri: String(r.nama_santri),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
        nama_musyrif: String(r.nama_musyrif),
        media: String(r.media),
        isi_laporan: String(r.isi_laporan),
        respon_ortu: r.respon_ortu ? String(r.respon_ortu) : "",
      })),
    });
  }

  if (mod === "kesehatan") {
    const res = await db.execute({
      sql: `SELECT km.id, km.tanggal, km.keluhan, km.status_penanganan, km.tindakan_obat,
                   s.nama AS nama_santri, s.angkatan, k.nama_kamar, p.nama AS nama_pelapor
            FROM kesehatan_murid km
            JOIN santri s ON s.id = km.santri_id
            JOIN kamar k ON k.id = km.kamar_id
            JOIN users p ON p.id = km.pelapor_id
            ORDER BY km.tanggal DESC, km.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_santri: String(r.nama_santri),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        keluhan: String(r.keluhan),
        status_penanganan: String(r.status_penanganan),
        tindakan_obat: r.tindakan_obat ? String(r.tindakan_obat) : "",
        nama_pelapor: String(r.nama_pelapor),
      })),
    });
  }

  if (mod === "paket") {
    const res = await db.execute({
      sql: `SELECT p.id, p.tanggal_masuk, p.ekspedisi, p.jenis_paket, p.status, p.catatan, p.tanggal_diambil,
                   s.nama AS nama_santri, s.angkatan, s.no_wa_ortu, COALESCE(k.nama_kamar, '-') AS nama_kamar
            FROM paket_santri p
            JOIN santri s ON s.id = p.santri_id
            LEFT JOIN kamar k ON k.id = COALESCE(p.kamar_id, s.kamar_id)
            ORDER BY p.tanggal_masuk DESC, p.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal_masuk: String(r.tanggal_masuk),
        nama_santri: String(r.nama_santri),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
        ekspedisi: r.ekspedisi ? String(r.ekspedisi) : "",
        jenis_paket: r.jenis_paket ? String(r.jenis_paket) : "",
        status: String(r.status),
        tanggal_diambil: r.tanggal_diambil ? String(r.tanggal_diambil) : "",
        catatan: r.catatan ? String(r.catatan) : "",
      })),
    });
  }

  if (mod === "laundry") {
    const res = await db.execute({
      sql: `SELECT l.id, l.tanggal, l.jenis_keluhan, l.deskripsi, l.vendor_laundry, l.status, l.tindak_lanjut,
                   s.nama AS nama_santri, s.angkatan, COALESCE(k.nama_kamar, '-') AS nama_kamar
            FROM laundry_keluhan l
            JOIN santri s ON s.id = l.santri_id
            LEFT JOIN kamar k ON k.id = COALESCE(l.kamar_id, s.kamar_id)
            ORDER BY l.tanggal DESC, l.id DESC LIMIT 300`,
      args: [],
    });
    return NextResponse.json({
      records: res.rows.map((r) => ({
        id: Number(r.id),
        tanggal: String(r.tanggal),
        nama_santri: String(r.nama_santri),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        jenis_keluhan: String(r.jenis_keluhan),
        deskripsi: String(r.deskripsi),
        vendor_laundry: r.vendor_laundry ? String(r.vendor_laundry) : "",
        status: String(r.status),
        tindak_lanjut: r.tindak_lanjut ? String(r.tindak_lanjut) : "",
      })),
    });
  }

  return NextResponse.json({ records: [] });
}

const SIMPLE_TABLE_MAP: Record<string, string> = {
  sop: "berkas_sop",
  rekap_5r: "laporan_5r",
  ibadah: "ibadah_sekolah",
  room_visit: "room_visit",
  f2f: "face_to_face",
  ortu: "komunikasi_ortu",
  kesehatan: "kesehatan_murid",
  paket: "paket_santri",
  laundry: "laundry_keluhan",
};

function parseIds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const nums = raw
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
  return Array.from(new Set(nums));
}

function placeholders(arr: number[]): string {
  return arr.map(() => "?").join(",");
}

export async function PUT(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Admin Pembinaan & Master Developer." },
      { status: 403 }
    );
  }
  await ensureExtraTables();

  const body = (await req.json()) as Record<string, unknown>;
  const mod = String(body.module || "");
  const id = Number(body.id || 0);
  if (!id || id < 1) {
    return NextResponse.json({ error: "ID data tidak valid." }, { status: 400 });
  }

  const db = getDb();
  const canSeeSensitive = isMasterDev(auth.user);

  if (mod === "sop") {
    await db.execute({
      sql: `UPDATE berkas_sop
            SET judul = ?, kategori = ?, versi = ?, file_url = ?, status_approval = ?
            WHERE id = ?`,
      args: [
        String(body.judul ?? "").trim(),
        String(body.kategori ?? "Umum").trim(),
        String(body.versi ?? "v1.0").trim(),
        String(body.file_url ?? "").trim(),
        String(body.status_approval ?? "disetujui").trim(),
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "rekap_5r") {
    await db.execute({
      sql: `UPDATE laporan_5r
            SET tanggal = ?, sudah_dibersihkan = ?, foto_url = ?, catatan = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        Number(body.sudah_dibersihkan ?? 1) === 1 ? 1 : 0,
        String(body.foto_url ?? "").trim(),
        body.catatan ? String(body.catatan).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "ibadah") {
    await db.execute({
      sql: `UPDATE ibadah_sekolah
            SET tanggal = ?, sholat_berjamaah = ?, belajar_malam = ?, persiapan_sekolah = ?,
                santri_bermasalah = ?, catatan = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        Number(body.sholat_berjamaah ?? 1) === 1 ? 1 : 0,
        Number(body.belajar_malam ?? 1) === 1 ? 1 : 0,
        Number(body.persiapan_sekolah ?? 1) === 1 ? 1 : 0,
        body.santri_bermasalah ? String(body.santri_bermasalah).trim() : null,
        body.catatan ? String(body.catatan).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "room_visit") {
    await db.execute({
      sql: `UPDATE room_visit
            SET tanggal = ?, status_sarpras = ?, temuan_sarpras = ?, catatan = ?, foto_url = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        String(body.status_sarpras ?? "aman").trim(),
        body.temuan_sarpras ? String(body.temuan_sarpras).trim() : null,
        body.catatan ? String(body.catatan).trim() : null,
        body.foto_url ? String(body.foto_url).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "f2f") {
    const existing = await db.execute({
      sql: `SELECT is_sensitif FROM face_to_face WHERE id = ?`,
      args: [id],
    });
    if (existing.rows.length === 0) {
      return NextResponse.json({ error: "Data 1H1S tidak ditemukan." }, { status: 404 });
    }
    const isSens = Number(existing.rows[0].is_sensitif) === 1;
    if (isSens && !canSeeSensitive) {
      return NextResponse.json(
        { error: "Data sensitif 1H1S tidak dapat diubah oleh Admin Pembinaan." },
        { status: 403 }
      );
    }
    await db.execute({
      sql: `UPDATE face_to_face
            SET tanggal = ?, topik = ?, tindak_lanjut = ?, is_sensitif = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        String(body.topik ?? "").trim(),
        body.tindak_lanjut ? String(body.tindak_lanjut).trim() : null,
        Number(body.is_sensitif ?? 0) === 1 ? 1 : 0,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "ortu") {
    await db.execute({
      sql: `UPDATE komunikasi_ortu
            SET tanggal = ?, media = ?, isi_laporan = ?, respon_ortu = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        String(body.media ?? "WhatsApp").trim(),
        String(body.isi_laporan ?? "").trim(),
        body.respon_ortu ? String(body.respon_ortu).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "kesehatan") {
    await db.execute({
      sql: `UPDATE kesehatan_murid
            SET tanggal = ?, keluhan = ?, status_penanganan = ?, tindakan_obat = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        String(body.keluhan ?? "").trim(),
        String(body.status_penanganan ?? "rawat_uks").trim(),
        body.tindakan_obat ? String(body.tindakan_obat).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "paket") {
    await db.execute({
      sql: `UPDATE paket_santri
            SET tanggal_masuk = ?, ekspedisi = ?, jenis_paket = ?, status = ?, tanggal_diambil = ?, catatan = ?
            WHERE id = ?`,
      args: [
        String(body.tanggal_masuk ?? "").trim(),
        body.ekspedisi ? String(body.ekspedisi).trim() : null,
        body.jenis_paket ? String(body.jenis_paket).trim() : null,
        String(body.status ?? "menunggu").trim(),
        body.tanggal_diambil ? String(body.tanggal_diambil).trim() : null,
        body.catatan ? String(body.catatan).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  if (mod === "laundry") {
    await db.execute({
      sql: `UPDATE laundry_keluhan
            SET tanggal = ?, jenis_keluhan = ?, deskripsi = ?, vendor_laundry = ?, status = ?, tindak_lanjut = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
      args: [
        String(body.tanggal ?? "").trim(),
        String(body.jenis_keluhan ?? "").trim(),
        String(body.deskripsi ?? "").trim(),
        body.vendor_laundry ? String(body.vendor_laundry).trim() : null,
        String(body.status ?? "dilaporkan").trim(),
        body.tindak_lanjut ? String(body.tindak_lanjut).trim() : null,
        id,
      ],
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: `Modul '${mod}' tidak mendukung edit di endpoint ini.` }, { status: 400 });
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Admin Pembinaan & Master Developer." },
      { status: 403 }
    );
  }
  await ensureExtraTables();

  const body = (await req.json()) as {
    module?: string;
    ids?: unknown;
    deleteAll?: boolean;
  };
  const mod = String(body.module || "");
  const deleteAll = Boolean(body.deleteAll);
  const ids = parseIds(body.ids);

  if (!deleteAll && ids.length === 0) {
    return NextResponse.json({ error: "Pilih minimal 1 data untuk dihapus." }, { status: 400 });
  }

  const db = getDb();
  const canSeeSensitive = isMasterDev(auth.user);

  try {
    // 1. Master Santri (bersihkan tabel anak yang merujuk santri_id agar tidak gagal FK)
    if (mod === "santri") {
      if (deleteAll) {
        await db.execute("DELETE FROM kesehatan_murid");
        await db.execute("DELETE FROM face_to_face");
        await db.execute("DELETE FROM komunikasi_ortu");
        await db.execute("DELETE FROM paket_santri");
        await db.execute("DELETE FROM laundry_keluhan");
        const res = await db.execute("DELETE FROM santri");
        return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
      }
      const ph = placeholders(ids);
      await db.execute({ sql: `DELETE FROM kesehatan_murid WHERE santri_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM face_to_face WHERE santri_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM komunikasi_ortu WHERE santri_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM paket_santri WHERE santri_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM laundry_keluhan WHERE santri_id IN (${ph})`, args: ids });
      const res = await db.execute({ sql: `DELETE FROM santri WHERE id IN (${ph})`, args: ids });
      return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
    }

    // 2. Master Kamar / Ruangan
    if (mod === "ruangan") {
      if (deleteAll) {
        await db.execute("UPDATE santri SET kamar_id = NULL");
        await db.execute("UPDATE paket_santri SET kamar_id = NULL");
        await db.execute("UPDATE laundry_keluhan SET kamar_id = NULL");
        await db.execute("DELETE FROM laporan_5r");
        await db.execute("DELETE FROM room_visit");
        await db.execute("DELETE FROM kesehatan_murid");
        const res = await db.execute("DELETE FROM kamar");
        return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
      }
      const ph = placeholders(ids);
      await db.execute({ sql: `UPDATE santri SET kamar_id = NULL WHERE kamar_id IN (${ph})`, args: ids });
      await db.execute({ sql: `UPDATE paket_santri SET kamar_id = NULL WHERE kamar_id IN (${ph})`, args: ids });
      await db.execute({ sql: `UPDATE laundry_keluhan SET kamar_id = NULL WHERE kamar_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM laporan_5r WHERE kamar_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM room_visit WHERE kamar_id IN (${ph})`, args: ids });
      await db.execute({ sql: `DELETE FROM kesehatan_murid WHERE kamar_id IN (${ph})`, args: ids });
      const res = await db.execute({ sql: `DELETE FROM kamar WHERE id IN (${ph})`, args: ids });
      return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
    }

    // 3. Master Ustadz & Musyrif (lindungi akun sendiri & master_developer)
    if (mod === "guru") {
      const selfId = auth.user.id;
      let targetIds: number[] = [];
      let protectedCount = 0;

      if (deleteAll) {
        const allRes = await db.execute("SELECT id, role_utama FROM users");
        for (const row of allRes.rows) {
          const uid = Number(row.id);
          const role = String(row.role_utama || "");
          if (uid === selfId || (!canSeeSensitive && role === "master_developer")) {
            protectedCount++;
            continue;
          }
          targetIds.push(uid);
        }
      } else {
        const ph = placeholders(ids);
        const selRes = await db.execute({ sql: `SELECT id, role_utama FROM users WHERE id IN (${ph})`, args: ids });
        for (const row of selRes.rows) {
          const uid = Number(row.id);
          const role = String(row.role_utama || "");
          if (uid === selfId || (!canSeeSensitive && role === "master_developer")) {
            protectedCount++;
            continue;
          }
          targetIds.push(uid);
        }
      }

      if (targetIds.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            error: "Tidak ada akun yang bisa dihapus (akun Anda sendiri dan Master Developer dilindungi).",
          },
          { status: 400 }
        );
      }

      const ph = placeholders(targetIds);
      await db.execute({ sql: `UPDATE kamar SET musyrif_id = NULL WHERE musyrif_id IN (${ph})`, args: targetIds });
      await db.execute({ sql: `UPDATE paket_santri SET diterima_oleh = NULL WHERE diterima_oleh IN (${ph})`, args: targetIds });
      await db.execute({ sql: `UPDATE kesehatan_murid SET ditangani_oleh = NULL WHERE ditangani_oleh IN (${ph})`, args: targetIds });
      await db.execute({ sql: `UPDATE berkas_sop SET uploaded_by = NULL WHERE uploaded_by IN (${ph})`, args: targetIds });
      await db.execute({ sql: `DELETE FROM sop_konfirmasi WHERE user_id IN (${ph})`, args: targetIds });

      // Alihkan referensi wajib NOT NULL ke akun pelaku hapus agar riwayat operasional tidak error FK
      await db.execute({ sql: `UPDATE laporan_5r SET musyrif_id = ? WHERE musyrif_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE room_visit SET musyrif_id = ? WHERE musyrif_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE ibadah_sekolah SET musyrif_id = ? WHERE musyrif_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE kesehatan_murid SET pelapor_id = ? WHERE pelapor_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE face_to_face SET musyrif_id = ? WHERE musyrif_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE komunikasi_ortu SET musyrif_id = ? WHERE musyrif_id IN (${ph})`, args: [selfId, ...targetIds] });
      await db.execute({ sql: `UPDATE laundry_keluhan SET pelapor_id = ? WHERE pelapor_id IN (${ph})`, args: [selfId, ...targetIds] });

      const res = await db.execute({ sql: `DELETE FROM users WHERE id IN (${ph})`, args: targetIds });
      return NextResponse.json({
        ok: true,
        deleted: Number(res.rowsAffected ?? 0),
        protectedCount,
      });
    }

    // 4. Berkas SOP & 8 Modul Operasional
    const tableName = SIMPLE_TABLE_MAP[mod];
    if (!tableName) {
      return NextResponse.json({ error: `Modul '${mod}' tidak dikenal.` }, { status: 400 });
    }

    if (mod === "sop") {
      if (deleteAll) {
        await db.execute("DELETE FROM sop_konfirmasi");
        const res = await db.execute("DELETE FROM berkas_sop");
        return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
      }
      const ph = placeholders(ids);
      await db.execute({ sql: `DELETE FROM sop_konfirmasi WHERE sop_id IN (${ph})`, args: ids });
      const res = await db.execute({ sql: `DELETE FROM berkas_sop WHERE id IN (${ph})`, args: ids });
      return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
    }

    if (mod === "f2f" && !canSeeSensitive) {
      if (deleteAll) {
        const protRes = await db.execute("SELECT COUNT(*) AS c FROM face_to_face WHERE is_sensitif = 1");
        const protectedCount = Number(protRes.rows[0]?.c ?? 0);
        const res = await db.execute("DELETE FROM face_to_face WHERE is_sensitif = 0");
        return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0), protectedCount });
      }
      const ph = placeholders(ids);
      const protRes = await db.execute({
        sql: `SELECT COUNT(*) AS c FROM face_to_face WHERE id IN (${ph}) AND is_sensitif = 1`,
        args: ids,
      });
      const protectedCount = Number(protRes.rows[0]?.c ?? 0);
      const res = await db.execute({
        sql: `DELETE FROM face_to_face WHERE id IN (${ph}) AND is_sensitif = 0`,
        args: ids,
      });
      return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0), protectedCount });
    }

    if (deleteAll) {
      const res = await db.execute(`DELETE FROM ${tableName}`);
      return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
    }
    const ph = placeholders(ids);
    const res = await db.execute({ sql: `DELETE FROM ${tableName} WHERE id IN (${ph})`, args: ids });
    return NextResponse.json({ ok: true, deleted: Number(res.rowsAffected ?? 0) });
  } catch (err) {
    console.error("Admin DELETE error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus data. Periksa keterkaitan data atau coba lagi." },
      { status: 500 }
    );
  }
}
