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
                   COALESCE(k.nama_kamar, '-') AS nama_kamar
            FROM santri s
            LEFT JOIN kamar k ON k.id = s.kamar_id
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
