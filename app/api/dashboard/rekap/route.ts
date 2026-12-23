import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { getCurrentMonthWIB, getTodayWIB } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  await ensureExtraTables();

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "year" ? "year" : "month";
  const month = /^\d{4}-\d{2}$/.test(searchParams.get("month") || "")
    ? String(searchParams.get("month"))
    : getCurrentMonthWIB();
  const year = /^\d{4}$/.test(searchParams.get("year") || "")
    ? String(searchParams.get("year"))
    : getTodayWIB().slice(0, 4);

  const prefix = mode === "year" ? `${year}%` : `${month}%`;
  const db = getDb();

  const [
    r5Res,
    ibadahRes,
    visitRes,
    f2fRes,
    ortuRes,
    uksRes,
    paketRes,
    laundryRes,
    sopRes,
  ] = await Promise.all([
    db.execute({ sql: `SELECT COUNT(*) AS c FROM laporan_5r WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM ibadah_sekolah WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM room_visit WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM face_to_face WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM komunikasi_ortu WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM kesehatan_murid WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM paket_santri WHERE tanggal_masuk LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM laundry_keluhan WHERE tanggal LIKE ?`, args: [prefix] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM berkas_sop WHERE substr(created_at, 1, 10) LIKE ?`, args: [prefix] }),
  ]);

  const bars = [
    { key: "rekap_5r", label: "5R", count: Number(r5Res.rows[0]?.c ?? 0) },
    { key: "ibadah", label: "Ibadah", count: Number(ibadahRes.rows[0]?.c ?? 0) },
    { key: "room_visit", label: "Visit", count: Number(visitRes.rows[0]?.c ?? 0) },
    { key: "f2f", label: "1H1S", count: Number(f2fRes.rows[0]?.c ?? 0) },
    { key: "ortu", label: "Ortu", count: Number(ortuRes.rows[0]?.c ?? 0) },
    { key: "kesehatan", label: "UKS", count: Number(uksRes.rows[0]?.c ?? 0) },
    { key: "paket", label: "Paket", count: Number(paketRes.rows[0]?.c ?? 0) },
    { key: "laundry", label: "Laundry", count: Number(laundryRes.rows[0]?.c ?? 0) },
    { key: "sop", label: "SOP", count: Number(sopRes.rows[0]?.c ?? 0) },
  ];

  // If year mode, also compute 12-month stacked total bar trend
  let monthlyTrend: { label: string; count: number }[] = [];
  if (mode === "year") {
    const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    const names = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const unionRes = await db.execute({
      sql: `
        SELECT substr(tgl, 6, 2) AS mo, COUNT(*) AS c FROM (
          SELECT tanggal AS tgl FROM laporan_5r WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal FROM ibadah_sekolah WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal FROM room_visit WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal FROM face_to_face WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal FROM komunikasi_ortu WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal FROM kesehatan_murid WHERE tanggal LIKE ?
          UNION ALL SELECT tanggal_masuk FROM paket_santri WHERE tanggal_masuk LIKE ?
          UNION ALL SELECT tanggal FROM laundry_keluhan WHERE tanggal LIKE ?
        )
        GROUP BY mo
      `,
      args: [prefix, prefix, prefix, prefix, prefix, prefix, prefix, prefix],
    });
    const mMap = new Map<string, number>();
    for (const r of unionRes.rows) {
      mMap.set(String(r.mo), Number(r.c ?? 0));
    }
    monthlyTrend = months.map((m, idx) => ({
      label: names[idx],
      count: mMap.get(m) ?? 0,
    }));
  }

  return NextResponse.json({
    mode,
    period: mode === "year" ? year : month,
    total: bars.reduce((acc, b) => acc + b.count, 0),
    bars,
    monthly_trend: monthlyTrend,
  });
}
