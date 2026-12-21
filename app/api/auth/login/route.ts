import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { attachSessionCookie, verifyPassword } from "@/lib/auth";
import type { RoleCode } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email dan password wajib diisi." }, { status: 400 });
    }

    const db = getDb();
    const res = await db.execute({
      sql: `SELECT id, nama, email, password_hash, role_utama, role_tambahan, angkatan_binaan, is_active
            FROM users WHERE LOWER(email) = ? LIMIT 1`,
      args: [email],
    });

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Email atau password tidak sesuai." }, { status: 401 });
    }
    if (Number(row.is_active) !== 1) {
      return NextResponse.json({ error: "Akun ini sedang dinonaktifkan." }, { status: 403 });
    }
    if (!row.password_hash) {
      return NextResponse.json(
        { error: "Password akun ini belum diaktifkan. Gunakan tab Aktivasi Awal (untuk Master Developer) atau hubungi Admin." },
        { status: 401 }
      );
    }

    const ok = verifyPassword(password, String(row.password_hash));
    if (!ok) {
      return NextResponse.json({ error: "Email atau password tidak sesuai." }, { status: 401 });
    }

    const user = {
      id: Number(row.id),
      nama: String(row.nama),
      email: String(row.email),
      role_utama: String(row.role_utama) as RoleCode,
      role_tambahan: row.role_tambahan ? (String(row.role_tambahan) as RoleCode) : null,
      angkatan_binaan: row.angkatan_binaan !== null ? Number(row.angkatan_binaan) : null,
    };

    const response = NextResponse.json({ user });
    attachSessionCookie(response, user.id);
    return response;
  } catch (err) {
    console.error("LOGIN_ERROR:", err);
    const msg = err instanceof Error ? err.message : "Gagal masuk ke sistem.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
