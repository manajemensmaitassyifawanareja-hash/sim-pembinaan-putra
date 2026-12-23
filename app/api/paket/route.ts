import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { canAccessAdmin, canManagePaket, canViewAllAngkatan, getTodayWIB } from "@/lib/roles";
import { dispatchTelegramEvent } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  await ensureExtraTables();

  const db = getDb();
  const { searchParams } = new URL(req.url);
  const summaryOnly = searchParams.get("summary") === "1";

  const countArgs: (string | number)[] = [];
  let countSql = `
    SELECT COUNT(*) AS cnt
    FROM paket_santri p
    JOIN santri s ON s.id = p.santri_id
    WHERE p.status = 'menunggu'
  `;
  if (!canViewAllAngkatan(auth.user) && auth.user.angkatan_binaan) {
    countSql += ` AND s.angkatan = ?`;
    countArgs.push(auth.user.angkatan_binaan);
  }
  const countRes = await db.execute({ sql: countSql, args: countArgs });
  const menungguCount = Number(countRes.rows[0]?.cnt ?? 0);

  if (summaryOnly) {
    return NextResponse.json({ menunggu_count: menungguCount });
  }

  const args: (string | number)[] = [];
  let sql = `
    SELECT p.id, p.santri_id, p.kamar_id, p.tanggal_masuk, p.ekspedisi, p.jenis_paket,
           p.catatan, p.status, p.tanggal_diambil, p.created_at,
           s.nama AS nama_santri, s.nis, s.angkatan, s.no_wa_ortu, s.nama_ortu,
           COALESCE(k.nama_kamar, '-') AS nama_kamar,
           u.nama AS nama_penerima
    FROM paket_santri p
    JOIN santri s ON s.id = p.santri_id
    LEFT JOIN kamar k ON k.id = COALESCE(p.kamar_id, s.kamar_id)
    LEFT JOIN users u ON u.id = p.diterima_oleh
    WHERE 1 = 1
  `;
  if (!canViewAllAngkatan(auth.user) && auth.user.angkatan_binaan) {
    sql += ` AND s.angkatan = ?`;
    args.push(auth.user.angkatan_binaan);
  }
  sql += ` ORDER BY CASE WHEN p.status = 'menunggu' THEN 0 ELSE 1 END, p.tanggal_masuk DESC, p.id DESC LIMIT 300`;

  const res = await db.execute({ sql, args });
  return NextResponse.json({
    menunggu_count: menungguCount,
    can_manage: canManagePaket(auth.user),
    can_delete: canAccessAdmin(auth.user),
    records: res.rows.map((r) => ({
      id: Number(r.id),
      santri_id: Number(r.santri_id),
      kamar_id: r.kamar_id !== null ? Number(r.kamar_id) : null,
      nama_santri: String(r.nama_santri),
      nis: r.nis ? String(r.nis) : "",
      angkatan: Number(r.angkatan),
      no_wa_ortu: r.no_wa_ortu ? String(r.no_wa_ortu) : "",
      nama_ortu: r.nama_ortu ? String(r.nama_ortu) : "",
      nama_kamar: String(r.nama_kamar),
      tanggal_masuk: String(r.tanggal_masuk),
      ekspedisi: r.ekspedisi ? String(r.ekspedisi) : "",
      jenis_paket: r.jenis_paket ? String(r.jenis_paket) : "",
      catatan: r.catatan ? String(r.catatan) : "",
      status: String(r.status),
      tanggal_diambil: r.tanggal_diambil ? String(r.tanggal_diambil) : "",
      nama_penerima: r.nama_penerima ? String(r.nama_penerima) : "-",
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManagePaket(auth.user)) {
    return NextResponse.json(
      { error: "Mode lihat saja. Input paket khusus Tim Sarana, Admin Pembinaan, atau Master Developer." },
      { status: 403 }
    );
  }
  await ensureExtraTables();

  const body = await req.json();
  const santriId = Number(body?.santri_id);
  const kamarId = body?.kamar_id ? Number(body.kamar_id) : null;
  const tanggalMasuk = String(body?.tanggal_masuk || getTodayWIB());
  const ekspedisi = String(body?.ekspedisi ?? "").trim();
  const jenisPaket = String(body?.jenis_paket ?? "").trim();
  const catatan = String(body?.catatan ?? "").trim();
  const status = body?.status === "diambil" ? "diambil" : "menunggu";

  if (!santriId) {
    return NextResponse.json({ error: "Pilih santri penerima paket." }, { status: 400 });
  }

  const db = getDb();
  let resolvedKamarId = kamarId;
  if (!resolvedKamarId) {
    const sRes = await db.execute({ sql: "SELECT kamar_id FROM santri WHERE id = ? LIMIT 1", args: [santriId] });
    resolvedKamarId = sRes.rows[0]?.kamar_id ? Number(sRes.rows[0].kamar_id) : null;
  }

  const ins = await db.execute({
    sql: `INSERT INTO paket_santri (santri_id, kamar_id, tanggal_masuk, ekspedisi, jenis_paket, catatan, status, diterima_oleh, tanggal_diambil)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      santriId,
      resolvedKamarId,
      tanggalMasuk,
      ekspedisi || null,
      jenisPaket || null,
      catatan || null,
      status,
      auth.user.id,
      status === "diambil" ? getTodayWIB() : null,
    ],
  });
  // Kirim notif Telegram jika diaktifkan di /master (tidak memblokir respon)
  try {
    const infoRes = await db.execute({
      sql: `SELECT s.nama AS nama_santri, s.angkatan, COALESCE(k.nama_kamar, '-') AS nama_kamar
            FROM santri s LEFT JOIN kamar k ON k.id = COALESCE(?, s.kamar_id)
            WHERE s.id = ? LIMIT 1`,
      args: [resolvedKamarId, santriId],
    });
    const info = infoRes.rows[0];
    if (info) {
      await dispatchTelegramEvent(
        "paket_masuk",
        `📦 Paket Baru Masuk\nSantri: ${String(info.nama_santri)} (Kamar ${String(info.nama_kamar)} · Kls ${String(info.angkatan)})\nEkspedisi: ${ekspedisi || "-"}\nJenis: ${jenisPaket || "-"}\nCatatan: ${catatan || "-"}\nDicatat oleh: ${auth.user.nama}`
      );
    }
  } catch {
    // Abaikan kegagalan notif agar penyimpanan paket tetap berhasil
  }

  return NextResponse.json({ ok: true, id: Number(ins.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManagePaket(auth.user)) {
    return NextResponse.json(
      { error: "Mode lihat saja. Perubahan status paket khusus Tim Sarana, Admin Pembinaan, atau Master Developer." },
      { status: 403 }
    );
  }
  await ensureExtraTables();

  const body = await req.json();
  const id = Number(body?.id);
  const status = String(body?.status || "diambil");
  const catatan = body?.catatan !== undefined ? String(body.catatan).trim() : null;
  if (!id || !["menunggu", "diambil"].includes(status)) {
    return NextResponse.json({ error: "Data status paket tidak valid." }, { status: 400 });
  }

  const db = getDb();
  await db.execute({
    sql: `UPDATE paket_santri
          SET status = ?,
              tanggal_diambil = ?,
              catatan = COALESCE(?, catatan)
          WHERE id = ?`,
    args: [status, status === "diambil" ? getTodayWIB() : null, catatan, id],
  });
  if (status === "diambil") {
    try {
      const infoRes = await db.execute({
        sql: `SELECT s.nama AS nama_santri, COALESCE(k.nama_kamar, '-') AS nama_kamar
              FROM paket_santri p
              JOIN santri s ON s.id = p.santri_id
              LEFT JOIN kamar k ON k.id = COALESCE(p.kamar_id, s.kamar_id)
              WHERE p.id = ? LIMIT 1`,
        args: [id],
      });
      const info = infoRes.rows[0];
      if (info) {
        await dispatchTelegramEvent(
          "paket_diambil",
          `✅ Paket Sudah Diambil\nSantri: ${String(info.nama_santri)} (Kamar ${String(info.nama_kamar)})\nDiperbarui oleh: ${auth.user.nama}`
        );
      }
    } catch {
      // Abaikan kegagalan notif
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json({ error: "Hanya Admin / Master Developer yang dapat menghapus data paket." }, { status: 403 });
  }
  await ensureExtraTables();
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  const db = getDb();
  await db.execute({ sql: "DELETE FROM paket_santri WHERE id = ?", args: [id] });
  return NextResponse.json({ ok: true });
}
