import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { canMonitorMusyrif, canViewAllAngkatan, getCurrentMonthWIB, getTodayWIB, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;
  await ensureExtraTables();

  try {
    const { searchParams } = new URL(req.url);
    const tanggal = searchParams.get("tanggal") || getTodayWIB();
    const filterAngkatanRaw = searchParams.get("angkatan");
    const month = tanggal.slice(0, 7) || getCurrentMonthWIB();
    const [yr, mo] = month.split("-").map(Number);
    const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;

    const db = getDb();
    const isAllScope = canViewAllAngkatan(user);
    const isPJ = hasRole(user, "pj_angkatan");
    const isMusyrif = hasRole(user, "musyrif");
    const isMonitor = canMonitorMusyrif(user);

    let scopedAngkatan: number | null = null;
    if (isAllScope) {
      scopedAngkatan = filterAngkatanRaw ? Number(filterAngkatanRaw) : null;
    } else if (isPJ || isMusyrif) {
      scopedAngkatan = user.angkatan_binaan;
    }

    const musyrifArgs: (string | number)[] = [];
    let musyrifSql = `
      SELECT u.id, u.nama, u.role_utama, u.role_tambahan, u.angkatan_binaan,
             GROUP_CONCAT(k.nama_kamar, ', ') AS daftar_kamar,
             COUNT(k.id) AS jumlah_kamar
      FROM users u
      LEFT JOIN kamar k ON k.musyrif_id = u.id
      WHERE u.is_active = 1
        AND (u.role_utama = 'musyrif' OR u.role_tambahan = 'musyrif')
    `;
    if (scopedAngkatan) {
      musyrifSql += ` AND u.angkatan_binaan = ?`;
      musyrifArgs.push(scopedAngkatan);
    }
    if (!isMonitor && !isAllScope && isMusyrif) {
      musyrifSql += ` AND u.id = ?`;
      musyrifArgs.push(user.id);
    }
    musyrifSql += ` GROUP BY u.id ORDER BY u.angkatan_binaan ASC, u.nama ASC`;

    const [
      musyrifRes,
      r5Res,
      visitRes,
      ibadahRes,
      f2fRes,
      ortuRes,
      sakitRes,
      sopRes,
      sopConfirmRes,
      galeriRes,
      paketBadgeRes,
      laundryBadgeRes,
      r5MonthRes,
    ] = await Promise.all([
      db.execute({ sql: musyrifSql, args: musyrifArgs }),
      db.execute({
        sql: `SELECT musyrif_id, COUNT(*) AS total FROM laporan_5r WHERE tanggal = ? AND sudah_dibersihkan = 1 GROUP BY musyrif_id`,
        args: [tanggal],
      }),
      db.execute({
        sql: `SELECT musyrif_id, COUNT(*) AS total FROM room_visit WHERE tanggal = ? GROUP BY musyrif_id`,
        args: [tanggal],
      }),
      db.execute({
        sql: `SELECT musyrif_id, COUNT(*) AS total FROM ibadah_sekolah WHERE tanggal = ? GROUP BY musyrif_id`,
        args: [tanggal],
      }),
      db.execute({
        sql: `SELECT musyrif_id, COUNT(*) AS total, SUM(CASE WHEN is_sensitif = 1 THEN 1 ELSE 0 END) AS sensitif
              FROM face_to_face WHERE tanggal = ? GROUP BY musyrif_id`,
        args: [tanggal],
      }),
      db.execute({
        sql: `SELECT musyrif_id, COUNT(*) AS total FROM komunikasi_ortu WHERE tanggal = ? GROUP BY musyrif_id`,
        args: [tanggal],
      }),
      db.execute(
        scopedAngkatan
          ? {
              sql: `SELECT km.id, s.nama AS nama_santri, k.nama_kamar, s.angkatan, km.status_penanganan, km.keluhan
                    FROM kesehatan_murid km JOIN santri s ON s.id = km.santri_id JOIN kamar k ON k.id = km.kamar_id
                    WHERE km.status_penanganan != 'sembuh' AND s.angkatan = ?
                    ORDER BY km.created_at DESC LIMIT 20`,
              args: [scopedAngkatan],
            }
          : {
              sql: `SELECT km.id, s.nama AS nama_santri, k.nama_kamar, s.angkatan, km.status_penanganan, km.keluhan
                    FROM kesehatan_murid km JOIN santri s ON s.id = km.santri_id JOIN kamar k ON k.id = km.kamar_id
                    WHERE km.status_penanganan != 'sembuh'
                    ORDER BY km.created_at DESC LIMIT 20`,
              args: [],
            }
      ),
      db.execute({ sql: `SELECT COUNT(*) AS total FROM berkas_sop WHERE status_approval = 'disetujui'`, args: [] }),
      db.execute({ sql: `SELECT COUNT(*) AS total FROM sop_konfirmasi WHERE user_id = ?`, args: [user.id] }),
      db.execute(
        scopedAngkatan
          ? {
              sql: `SELECT l.id, l.foto_url, l.catatan, l.tanggal, l.created_at, k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
                    FROM laporan_5r l JOIN kamar k ON k.id = l.kamar_id JOIN users u ON u.id = l.musyrif_id
                    WHERE l.tanggal = ? AND k.angkatan = ? ORDER BY l.created_at DESC LIMIT 18`,
              args: [tanggal, scopedAngkatan],
            }
          : {
              sql: `SELECT l.id, l.foto_url, l.catatan, l.tanggal, l.created_at, k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
                    FROM laporan_5r l JOIN kamar k ON k.id = l.kamar_id JOIN users u ON u.id = l.musyrif_id
                    WHERE l.tanggal = ? ORDER BY l.created_at DESC LIMIT 18`,
              args: [tanggal],
            }
      ),
      db.execute({ sql: `SELECT COUNT(*) AS cnt FROM paket_santri WHERE status = 'menunggu'`, args: [] }),
      db.execute({ sql: `SELECT COUNT(*) AS cnt FROM laundry_keluhan WHERE status IN ('dilaporkan','diproses')`, args: [] }),
      db.execute({
        sql: `SELECT l.kamar_id, COUNT(DISTINCT l.tanggal) AS hari_lapor, k.nama_kamar, k.angkatan, COALESCE(u.nama, '-') AS nama_musyrif
              FROM kamar k
              LEFT JOIN laporan_5r l ON l.kamar_id = k.id AND l.tanggal LIKE ? AND l.sudah_dibersihkan = 1
              LEFT JOIN users u ON u.id = k.musyrif_id
              ${scopedAngkatan ? "WHERE k.angkatan = ?" : ""}
              GROUP BY k.id ORDER BY k.angkatan ASC, k.nama_kamar ASC`,
        args: scopedAngkatan ? [`${month}%`, scopedAngkatan] : [`${month}%`],
      }),
    ]);

    const toMap = (rows: typeof r5Res.rows) => {
      const m = new Map<number, number>();
      for (const r of rows) m.set(Number(r.musyrif_id), Number(r.total));
      return m;
    };

    const r5Map = toMap(r5Res.rows);
    const visitMap = toMap(visitRes.rows);
    const ibadahMap = toMap(ibadahRes.rows);
    const f2fMap = toMap(f2fRes.rows);
    const ortuMap = toMap(ortuRes.rows);

    let sensitifTotal = 0;
    for (const r of f2fRes.rows) sensitifTotal += Number(r.sensitif ?? 0);

    const matriks = musyrifRes.rows.map((m) => {
      const id = Number(m.id);
      const done5r = (r5Map.get(id) ?? 0) > 0;
      const doneVisit = (visitMap.get(id) ?? 0) > 0;
      const doneIbadah = (ibadahMap.get(id) ?? 0) > 0;
      const doneF2F = (f2fMap.get(id) ?? 0) > 0;
      const doneOrtu = (ortuMap.get(id) ?? 0) > 0;
      const countDone = [done5r, doneVisit, doneIbadah, doneF2F, doneOrtu].filter(Boolean).length;
      return {
        id,
        nama: String(m.nama),
        angkatan: m.angkatan_binaan !== null ? Number(m.angkatan_binaan) : null,
        daftar_kamar: m.daftar_kamar ? String(m.daftar_kamar) : "-",
        is_pj_juga: m.role_utama === "pj_angkatan" || m.role_tambahan === "pj_angkatan",
        done_5r: done5r,
        done_visit: doneVisit,
        done_ibadah: doneIbadah,
        done_f2f: doneF2F,
        done_ortu: doneOrtu,
        skor_persen: Math.round((countDone / 5) * 100),
      };
    });

    const tugasSaya = isMusyrif
      ? {
          done_5r: (r5Map.get(user.id) ?? 0) > 0,
          done_visit: (visitMap.get(user.id) ?? 0) > 0,
          done_ibadah: (ibadahMap.get(user.id) ?? 0) > 0,
          done_f2f: (f2fMap.get(user.id) ?? 0) > 0,
          done_ortu: (ortuMap.get(user.id) ?? 0) > 0,
        }
      : null;

    const rekap5rBulanan = r5MonthRes.rows.map((r) => {
      const hari = Number(r.hari_lapor ?? 0);
      return {
        kamar_id: Number(r.kamar_id),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        nama_musyrif: String(r.nama_musyrif),
        hari_lapor: hari,
        days_in_month: daysInMonth,
        persen: daysInMonth > 0 ? Math.round((hari / daysInMonth) * 100) : 0,
      };
    });

    const canSeeGaleri = isMonitor || isAllScope;
    const hideF2FSensitiveAlert = !hasRole(user, "master_developer", "wks_pembinaan", "pj_angkatan");

    return NextResponse.json({
      tanggal,
      month,
      ringkasan: {
        total_musyrif: matriks.length,
        lengkap_100: matriks.filter((x) => x.skor_persen === 100).length,
        lapor_5r: matriks.filter((x) => x.done_5r).length,
        lapor_f2f: matriks.filter((x) => x.done_f2f).length,
        lapor_ortu: matriks.filter((x) => x.done_ortu).length,
        santri_sakit_aktif: sakitRes.rows.length,
        catatan_sensitif_hari_ini: hideF2FSensitiveAlert ? null : sensitifTotal,
        sop_disetujui: Number(sopRes.rows[0]?.total ?? 0),
        sop_dibaca_saya: Number(sopConfirmRes.rows[0]?.total ?? 0),
        paket_menunggu: Number(paketBadgeRes.rows[0]?.cnt ?? 0),
        laundry_open: Number(laundryBadgeRes.rows[0]?.cnt ?? 0),
      },
      matriks,
      rekap_5r_bulanan: rekap5rBulanan,
      tugas_saya: tugasSaya,
      santri_sakit: sakitRes.rows.map((r) => ({
        id: Number(r.id),
        nama_santri: String(r.nama_santri),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        status_penanganan: String(r.status_penanganan),
        keluhan: String(r.keluhan),
      })),
      galeri_5r: canSeeGaleri
        ? galeriRes.rows.map((g) => ({
            id: Number(g.id),
            foto_url: String(g.foto_url),
            catatan: g.catatan ? String(g.catatan) : "",
            nama_kamar: String(g.nama_kamar),
            angkatan: Number(g.angkatan),
            nama_musyrif: String(g.nama_musyrif),
            created_at: String(g.created_at),
          }))
        : [],
    });
  } catch (err) {
    console.error("DASHBOARD_ERROR:", err);
    return NextResponse.json({ error: "Gagal memuat dashboard." }, { status: 500 });
  }
}
