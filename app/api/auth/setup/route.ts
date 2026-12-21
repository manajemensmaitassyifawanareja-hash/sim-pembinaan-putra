import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { attachSessionCookie, hashPassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: Request) {
  try {
    const configuredKey = process.env.SETUP_KEY;
    if (!configuredKey || configuredKey.length < 6) {
      return NextResponse.json(
        { error: "SETUP_KEY belum diatur di Environment Variables Vercel / .env.local." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const nama = String(body?.nama ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const setupKey = String(body?.setup_key ?? "");

    if (!safeCompare(setupKey, configuredKey)) {
      return NextResponse.json({ error: "Kode SETUP_KEY tidak cocok." }, { status: 403 });
    }
    if (!nama || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Nama, email, dan password (minimal 6 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    const db = getDb();
    // Cek apakah sudah ada master_developer yang sudah punya password aktif
    const activeMaster = await db.execute({
      sql: `SELECT id FROM users
            WHERE (role_utama = 'master_developer' OR role_tambahan = 'master_developer')
              AND password_hash IS NOT NULL AND password_hash != ''
            LIMIT 1`,
      args: [],
    });
    if (activeMaster.rows.length > 0) {
      return NextResponse.json(
        { error: "Aktivasi awal sudah selesai sebelumnya. Silakan login lewat tab Masuk." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const existing = await db.execute({
      sql: `SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1`,
      args: [email],
    });

    let userId: number;
    if (existing.rows.length > 0) {
      userId = Number(existing.rows[0].id);
      await db.execute({
        sql: `UPDATE users
              SET nama = ?, password_hash = ?, role_utama = 'master_developer', is_active = 1
              WHERE id = ?`,
        args: [nama, passwordHash, userId],
      });
    } else {
      const inserted = await db.execute({
        sql: `INSERT INTO users (nama, email, password_hash, role_utama, role_tambahan, angkatan_binaan, is_active)
              VALUES (?, ?, ?, 'master_developer', NULL, NULL, 1)`,
        args: [nama, email, passwordHash],
      });
      userId = Number(inserted.lastInsertRowid);
    }

    const res = NextResponse.json({
      ok: true,
      user: {
        id: userId,
        nama,
        email,
        role_utama: "master_developer",
        role_tambahan: null,
        angkatan_binaan: null,
      },
    });
    attachSessionCookie(res, userId);
    return res;
  } catch (err) {
    console.error("SETUP_ERROR:", err);
    const msg = err instanceof Error ? err.message : "Gagal melakukan aktivasi awal.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
