import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { RIBAT_SCHEDULE_ITEMS } from "@/lib/checklist";
import { canMonitorMusyrif, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";
import { dispatchTelegramEvent } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseChecklist(raw: unknown): Record<string, boolean> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === "object") return parsed as Record<string, boolean>;
  } catch {
    // abaikan
  }
  return {};
}

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  await ensureExtraTables();
  const db = getDb();
  const args: (string | number)[] = [];
  let sql = `
    SELECT r.id, r.musyrif_id, r.tanggal, r.checklist_json, r.total_selesai, r.catatan, r.created_at,
           u.nama AS nama_musyrif, u.angkatan_binaan
    FROM ribat_logs r
    JOIN users u ON u.id = r.musyrif_id
    WHERE 1 = 1
  `;

  if (!canViewAllAngkatan(user)) {
    if (canMonitorMusyrif(user) && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND u.angkatan_binaan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND r.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY r.tanggal DESC, r.created_at DESC LIMIT 80`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    records: res.rows.map((row) => ({
      id: Number(row.id),
      musyrif_id: Number(row.musyrif_id),
      nama_musyrif: String(row.nama_musyrif),
      angkatan_binaan: row.angkatan_binaan !== null ? Number(row.angkatan_binaan) : null,
      tanggal: String(row.tanggal),
      checklist: parseChecklist(row.checklist_json),
      total_selesai: Number(row.total_selesai || 0),
      catatan: row.catatan ? String(row.catatan) : "",
      created_at: String(row.created_at),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!hasRole(user, "musyrif", "master_developer")) {
    return NextResponse.json({ error: "Input Ribat Malam hanya untuk Musyrif (atau Master Developer)." }, { status: 403 });
  }

  try {
    await ensureExtraTables();
    const body = await req.json();
    const tanggal = String(body?.tanggal || getTodayWIB());
    const catatan = body?.catatan ? String(body.catatan).trim() : null;
    const incoming = body?.checklist && typeof body.checklist === "object"
      ? (body.checklist as Record<string, unknown>)
      : {};

    const cleanChecklist: Record<string, boolean> = {};
    let totalSelesai = 0;
    for (const item of RIBAT_SCHEDULE_ITEMS) {
      const done = Boolean(incoming[item.key]);
      cleanChecklist[item.key] = done;
      if (done) totalSelesai += 1;
    }

    if (totalSelesai === 0) {
      return NextResponse.json({ error: "Centang minimal 1 jadwal ribat yang sudah dilaksanakan." }, { status: 400 });
    }

    const db = getDb();
    const inserted = await db.execute({
      sql: `INSERT INTO ribat_logs (musyrif_id, tanggal, checklist_json, total_selesai, catatan)
            VALUES (?, ?, ?, ?, ?)`,
      args: [user.id, tanggal, JSON.stringify(cleanChecklist), totalSelesai, catatan],
    });

    const lines = RIBAT_SCHEDULE_ITEMS.map(
      (it) => `${cleanChecklist[it.key] ? "✅" : "⬜"} [${it.waktu}] ${it.label}`
    ).join("\n");

    const message = [
      `🌙 LAPORAN RIBAT MALAM`,
      `Tanggal: ${tanggal}`,
      `Musyrif: ${user.nama}`,
      `Progres: ${totalSelesai}/${RIBAT_SCHEDULE_ITEMS.length} tugas selesai`,
      catatan ? `Catatan: ${catatan}` : `Catatan: -`,
      ``,
      lines,
    ].join("\n");

    const tg = await dispatchTelegramEvent("ribat_laporan", message);

    return NextResponse.json({
      ok: true,
      id: Number(inserted.lastInsertRowid),
      telegram_sent: tg.sent,
    });
  } catch (err) {
    console.error("RIBAT_POST_ERROR:", err);
    return NextResponse.json({ error: "Gagal menyimpan laporan Ribat Malam." }, { status: 500 });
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
    await db.execute({ sql: `DELETE FROM ribat_logs WHERE id = ?`, args: [id] });
  } else {
    await db.execute({ sql: `DELETE FROM ribat_logs WHERE id = ? AND musyrif_id = ?`, args: [id, auth.user.id] });
  }
  return NextResponse.json({ ok: true });
}
