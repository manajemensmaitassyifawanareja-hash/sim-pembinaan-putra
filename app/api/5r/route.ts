import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { isSafeImageOrUrl } from "@/lib/image";
import { CHECKLIST_5R_ITEMS } from "@/lib/checklist";
import { canMonitorMusyrif, canViewAllAngkatan, getTodayWIB, hasRole } from "@/lib/roles";
import { dispatchTelegramPhotos } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseJsonObject(raw: unknown): Record<string, boolean> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === "object") return parsed as Record<string, boolean>;
  } catch {
    // abaikan
  }
  return {};
}

function parseFotoUrls(fotoUrlsRaw: unknown, fallbackSingle: unknown): string[] {
  if (fotoUrlsRaw) {
    try {
      const parsed = JSON.parse(String(fotoUrlsRaw));
      if (Array.isArray(parsed)) {
        const list = parsed.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 4);
        if (list.length > 0) return list;
      }
    } catch {
      // abaikan
    }
  }
  const single = fallbackSingle ? String(fallbackSingle).trim() : "";
  return single ? [single] : [];
}

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  await ensureExtraTables();

  const { searchParams } = new URL(req.url);
  const tanggal = searchParams.get("tanggal") || getTodayWIB();

  const db = getDb();
  const isAll = canViewAllAngkatan(user);
  const isMonitor = canMonitorMusyrif(user);

  const args: (string | number)[] = [tanggal];
  let sql = `
    SELECT l.id, l.kamar_id, l.musyrif_id, l.tanggal, l.sudah_dibersihkan, l.foto_url,
           l.foto_urls, l.checklist_json, l.catatan, l.created_at,
           k.nama_kamar, k.angkatan, u.nama AS nama_musyrif
    FROM laporan_5r l
    JOIN kamar k ON k.id = l.kamar_id
    JOIN users u ON u.id = l.musyrif_id
    WHERE l.tanggal = ?
  `;

  if (!isAll) {
    if (isMonitor && hasRole(user, "pj_angkatan") && user.angkatan_binaan) {
      sql += ` AND k.angkatan = ?`;
      args.push(user.angkatan_binaan);
    } else if (hasRole(user, "musyrif")) {
      sql += ` AND l.musyrif_id = ?`;
      args.push(user.id);
    } else {
      sql += ` AND 1 = 0`;
    }
  }
  sql += ` ORDER BY l.created_at DESC`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    tanggal,
    laporan: res.rows.map((r) => {
      const fotos = parseFotoUrls(r.foto_urls, r.foto_url);
      return {
        id: Number(r.id),
        kamar_id: Number(r.kamar_id),
        nama_kamar: String(r.nama_kamar),
        angkatan: Number(r.angkatan),
        musyrif_id: Number(r.musyrif_id),
        nama_musyrif: String(r.nama_musyrif),
        tanggal: String(r.tanggal),
        sudah_dibersihkan: Number(r.sudah_dibersihkan) === 1,
        foto_url: fotos[0] || "",
        foto_urls: fotos,
        checklist: parseJsonObject(r.checklist_json),
        catatan: r.catatan ? String(r.catatan) : "",
        created_at: String(r.created_at),
      };
    }),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!hasRole(user, "musyrif", "master_developer")) {
    return NextResponse.json({ error: "Input 5R hanya untuk Musyrif (atau Master Developer)." }, { status: 403 });
  }

  try {
    await ensureExtraTables();
    const body = await req.json();
    const kamarId = Number(body?.kamar_id);
    const catatan = body?.catatan ? String(body.catatan).trim() : null;
    const tanggal = String(body?.tanggal || getTodayWIB());

    if (!kamarId) {
      return NextResponse.json({ error: "Pilih kamar terlebih dahulu." }, { status: 400 });
    }

    // Validate 10 mandatory checklist items
    const incomingChecklist = (body?.checklist && typeof body.checklist === "object")
      ? (body.checklist as Record<string, unknown>)
      : {};
    const cleanChecklist: Record<string, boolean> = {};
    let checkedCount = 0;
    for (const item of CHECKLIST_5R_ITEMS) {
      const val = Boolean(incomingChecklist[item.key]);
      cleanChecklist[item.key] = val;
      if (val) checkedCount += 1;
    }

    if (checkedCount < CHECKLIST_5R_ITEMS.length) {
      return NextResponse.json(
        { error: `Lengkapi semua ${CHECKLIST_5R_ITEMS.length} item ceklis 5R terlebih dahulu (${checkedCount}/${CHECKLIST_5R_ITEMS.length}).` },
        { status: 400 }
      );
    }

    // Validate 1 to 4 photos
    const rawFotos: string[] = Array.isArray(body?.foto_urls)
      ? body.foto_urls.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : body?.foto_url
      ? [String(body.foto_url).trim()]
      : [];

    if (rawFotos.length < 1) {
      return NextResponse.json({ error: "Unggah minimal 1 foto bukti kamar (maksimal 4 foto)." }, { status: 400 });
    }
    if (rawFotos.length > 4) {
      return NextResponse.json({ error: "Maksimal 4 foto bukti kamar per laporan." }, { status: 400 });
    }
    for (const f of rawFotos) {
      if (!isSafeImageOrUrl(f)) {
        return NextResponse.json({ error: "Salah satu foto atau URL foto tidak valid / terlalu besar." }, { status: 400 });
      }
    }

    const db = getDb();
    const kamarRes = await db.execute({
      sql: "SELECT nama_kamar, angkatan FROM kamar WHERE id = ? LIMIT 1",
      args: [kamarId],
    });
    const namaKamar = kamarRes.rows[0]?.nama_kamar ? String(kamarRes.rows[0].nama_kamar) : `Kamar #${kamarId}`;
    const angkatan = kamarRes.rows[0]?.angkatan ? Number(kamarRes.rows[0].angkatan) : 0;

    const inserted = await db.execute({
      sql: `INSERT INTO laporan_5r (kamar_id, musyrif_id, tanggal, sudah_dibersihkan, foto_url, foto_urls, checklist_json, catatan)
            VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        kamarId,
        user.id,
        tanggal,
        rawFotos[0],
        JSON.stringify(rawFotos),
        JSON.stringify(cleanChecklist),
        catatan,
      ],
    });

    const checklistSummary = CHECKLIST_5R_ITEMS.map((item) => `✅ ${item.label}`).join("\n");
    const caption = [
      `✅ LAPORAN 5R KAMAR HARIAN`,
      `Kamar: ${namaKamar}${angkatan ? ` (Kelas ${angkatan})` : ""}`,
      `Tanggal: ${tanggal}`,
      `Musyrif: ${user.nama}`,
      `Status: ${checkedCount}/${CHECKLIST_5R_ITEMS.length} Item Lengkap ✓`,
      `Foto: ${rawFotos.length} lampiran`,
      catatan ? `Catatan: ${catatan}` : `Catatan: -`,
      ``,
      checklistSummary,
    ].join("\n");

    const tg = await dispatchTelegramPhotos("laporan_5r", rawFotos, caption);

    return NextResponse.json({
      ok: true,
      id: Number(inserted.lastInsertRowid),
      telegram_sent: tg.sent,
    });
  } catch (err) {
    console.error("5R_POST_ERROR:", err);
    return NextResponse.json({ error: "Gagal menyimpan laporan 5R." }, { status: 500 });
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
    await db.execute({ sql: `DELETE FROM laporan_5r WHERE id = ?`, args: [id] });
  } else {
    await db.execute({ sql: `DELETE FROM laporan_5r WHERE id = ? AND musyrif_id = ?`, args: [id, auth.user.id] });
  }
  return NextResponse.json({ ok: true });
}
