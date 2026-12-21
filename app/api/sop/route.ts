import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { canManageMaster, hasRole } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  const db = getDb();
  const isManager = canManageMaster(user) || hasRole(user, "wks_pembinaan");

  const [sopRes, totalUserRes] = await Promise.all([
    db.execute({
      sql: `SELECT b.id, b.judul, b.kategori, b.versi, b.file_url, b.status_approval, b.created_at,
                   u.nama AS uploaded_by_nama,
                   (SELECT COUNT(*) FROM sop_konfirmasi sk WHERE sk.sop_id = b.id) AS total_konfirmasi,
                   (SELECT COUNT(*) FROM sop_konfirmasi sk WHERE sk.sop_id = b.id AND sk.user_id = ?) AS sudah_saya_baca
            FROM berkas_sop b
            LEFT JOIN users u ON u.id = b.uploaded_by
            ${isManager ? "" : "WHERE b.status_approval = 'disetujui'"}
            ORDER BY b.created_at DESC`,
      args: [user.id],
    }),
    db.execute({ sql: `SELECT COUNT(*) AS total FROM users WHERE is_active = 1`, args: [] }),
  ]);

  return NextResponse.json({
    total_staf_aktif: Number(totalUserRes.rows[0]?.total ?? 0),
    sops: sopRes.rows.map((r) => ({
      id: Number(r.id),
      judul: String(r.judul),
      kategori: String(r.kategori),
      versi: String(r.versi),
      file_url: String(r.file_url),
      status_approval: String(r.status_approval),
      uploaded_by_nama: r.uploaded_by_nama ? String(r.uploaded_by_nama) : "-",
      total_konfirmasi: Number(r.total_konfirmasi ?? 0),
      sudah_saya_baca: Number(r.sudah_saya_baca ?? 0) > 0,
      created_at: String(r.created_at),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user) && !hasRole(auth.user, "wks_pembinaan")) {
    return NextResponse.json({ error: "Hanya Admin Pembinaan, WKS, atau Master Dev yang bisa menambah SOP." }, { status: 403 });
  }

  const body = await req.json();
  const judul = String(body?.judul ?? "").trim();
  const kategori = String(body?.kategori ?? "Umum").trim();
  const versi = String(body?.versi ?? "v1.0").trim();
  const fileUrl = String(body?.file_url ?? "").trim();

  if (!judul || !fileUrl) {
    return NextResponse.json({ error: "Judul dan tautan file SOP wajib diisi." }, { status: 400 });
  }
  try {
    const u = new URL(fileUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("invalid");
  } catch {
    return NextResponse.json({ error: "Tautan file SOP harus dimulai dengan https:// atau http://" }, { status: 400 });
  }

  const isApprover = hasRole(auth.user, "wks_pembinaan", "master_developer");
  const status = isApprover ? "disetujui" : "draft";

  const db = getDb();
  const inserted = await db.execute({
    sql: `INSERT INTO berkas_sop (judul, kategori, versi, file_url, status_approval, uploaded_by)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [judul, kategori, versi, fileUrl, status, auth.user.id],
  });
  return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await req.json();
  const action = String(body?.action ?? "konfirmasi");
  const sopId = Number(body?.sop_id);
  if (!sopId) return NextResponse.json({ error: "ID SOP tidak valid." }, { status: 400 });

  const db = getDb();
  if (action === "approve") {
    if (!hasRole(auth.user, "wks_pembinaan", "master_developer")) {
      return NextResponse.json({ error: "Hanya WKS Pembinaan yang dapat menyetujui SOP." }, { status: 403 });
    }
    await db.execute({
      sql: `UPDATE berkas_sop SET status_approval = 'disetujui' WHERE id = ?`,
      args: [sopId],
    });
    return NextResponse.json({ ok: true });
  }

  // Konfirmasi baca oleh user yang login
  await db.execute({
    sql: `INSERT OR IGNORE INTO sop_konfirmasi (sop_id, user_id) VALUES (?, ?)`,
    args: [sopId, auth.user.id],
  });
  return NextResponse.json({ ok: true });
}
