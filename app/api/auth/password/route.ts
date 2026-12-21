import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { hashPassword, requireSession, verifyPassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const oldPassword = String(body?.old_password ?? "");
    const newPassword = String(body?.new_password ?? "");

    if (!oldPassword || !newPassword) {
      return NextResponse.json(
        { error: "Password lama dan password baru wajib diisi." },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password baru minimal 6 karakter." },
        { status: 400 }
      );
    }

    const db = getDb();
    const res = await db.execute({
      sql: "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
      args: [auth.user.id],
    });
    const storedHash = res.rows[0]?.password_hash ? String(res.rows[0].password_hash) : null;
    if (!verifyPassword(oldPassword, storedHash)) {
      return NextResponse.json(
        { error: "Password lama tidak sesuai." },
        { status: 400 }
      );
    }

    await db.execute({
      sql: "UPDATE users SET password_hash = ? WHERE id = ?",
      args: [hashPassword(newPassword), auth.user.id],
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui password.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
