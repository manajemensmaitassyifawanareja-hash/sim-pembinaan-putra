import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { hashPassword, requireSession } from "@/lib/auth";
import { canManageMaster, isValidRole, type RoleCode } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validateAmanah(rolesInput: unknown): {
  role_utama: RoleCode;
  role_tambahan: RoleCode | null;
} | { error: string } {
  if (!Array.isArray(rolesInput) || rolesInput.length === 0) {
    return { error: "Pilih minimal 1 amanah." };
  }
  if (rolesInput.length > 2) {
    return { error: "Setiap ustadz maksimal hanya boleh memegang 2 amanah." };
  }
  const unique = Array.from(new Set(rolesInput.map((r) => String(r))));
  for (const r of unique) {
    if (!isValidRole(r)) {
      return { error: `Amanah tidak dikenal: ${r}` };
    }
  }
  return {
    role_utama: unique[0] as RoleCode,
    role_tambahan: unique[1] ? (unique[1] as RoleCode) : null,
  };
}

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak. Hanya Master Developer & Admin Pembinaan." }, { status: 403 });
  }

  const db = getDb();
  const res = await db.execute({
    sql: `SELECT id, nama, email, role_utama, role_tambahan, angkatan_binaan, is_active, created_at
          FROM users ORDER BY is_active DESC, nama ASC`,
    args: [],
  });
  return NextResponse.json({
    users: res.rows.map((r) => ({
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

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const nama = String(body?.nama ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const angkatanRaw = body?.angkatan_binaan;

    if (!nama || !email) {
      return NextResponse.json({ error: "Nama dan email wajib diisi." }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password awal minimal 6 karakter." }, { status: 400 });
    }

    const amanah = validateAmanah(body?.roles);
    if ("error" in amanah) {
      return NextResponse.json({ error: amanah.error }, { status: 400 });
    }

    // Admin pembinaan tidak boleh membuat master_developer
    if (
      auth.user.role_utama !== "master_developer" &&
      auth.user.role_tambahan !== "master_developer" &&
      (amanah.role_utama === "master_developer" || amanah.role_tambahan === "master_developer")
    ) {
      return NextResponse.json({ error: "Hanya Master Developer yang bisa menetapkan role Master Developer." }, { status: 403 });
    }

    const butuhAngkatan =
      amanah.role_utama === "musyrif" ||
      amanah.role_utama === "pj_angkatan" ||
      amanah.role_tambahan === "musyrif" ||
      amanah.role_tambahan === "pj_angkatan";

    const angkatan = butuhAngkatan && angkatanRaw ? Number(angkatanRaw) : null;
    if (butuhAngkatan && (!angkatan || ![10, 11, 12].includes(angkatan))) {
      return NextResponse.json({ error: "Pilih angkatan binaan (10, 11, atau 12) untuk Musyrif / PJ Angkatan." }, { status: 400 });
    }

    const db = getDb();
    const pwHash = hashPassword(password);
    const inserted = await db.execute({
      sql: `INSERT INTO users (nama, email, password_hash, role_utama, role_tambahan, angkatan_binaan, is_active)
            VALUES (?, ?, ?, ?, ?, ?, 1)`,
      args: [nama, email, pwHash, amanah.role_utama, amanah.role_tambahan, angkatan],
    });
    return NextResponse.json({ ok: true, id: Number(inserted.lastInsertRowid) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menambahkan ustadz.";
    if (msg.toLowerCase().includes("unique")) {
      return NextResponse.json({ error: "Email tersebut sudah terdaftar." }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = Number(body?.id);
    if (!id) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });

    const nama = String(body?.nama ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const isActive = body?.is_active === 0 ? 0 : 1;

    const amanah = validateAmanah(body?.roles);
    if ("error" in amanah) {
      return NextResponse.json({ error: amanah.error }, { status: 400 });
    }

    const isDev =
      auth.user.role_utama === "master_developer" || auth.user.role_tambahan === "master_developer";
    if (!isDev && (amanah.role_utama === "master_developer" || amanah.role_tambahan === "master_developer")) {
      return NextResponse.json({ error: "Hanya Master Developer yang bisa menetapkan role Master Developer." }, { status: 403 });
    }

    const butuhAngkatan =
      amanah.role_utama === "musyrif" ||
      amanah.role_utama === "pj_angkatan" ||
      amanah.role_tambahan === "musyrif" ||
      amanah.role_tambahan === "pj_angkatan";
    const angkatan = butuhAngkatan && body?.angkatan_binaan ? Number(body.angkatan_binaan) : null;
    if (butuhAngkatan && (!angkatan || ![10, 11, 12].includes(angkatan))) {
      return NextResponse.json({ error: "Pilih angkatan binaan (10, 11, atau 12)." }, { status: 400 });
    }

    const db = getDb();
    if (password.trim().length > 0) {
      if (password.length < 6) {
        return NextResponse.json({ error: "Password baru minimal 6 karakter." }, { status: 400 });
      }
      await db.execute({
        sql: `UPDATE users SET nama = ?, email = ?, password_hash = ?, role_utama = ?, role_tambahan = ?, angkatan_binaan = ?, is_active = ? WHERE id = ?`,
        args: [nama, email, hashPassword(password), amanah.role_utama, amanah.role_tambahan, angkatan, isActive, id],
      });
    } else {
      await db.execute({
        sql: `UPDATE users SET nama = ?, email = ?, role_utama = ?, role_tambahan = ?, angkatan_binaan = ?, is_active = ? WHERE id = ?`,
        args: [nama, email, amanah.role_utama, amanah.role_tambahan, angkatan, isActive, id],
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui data ustadz.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canManageMaster(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id || id === auth.user.id) {
    return NextResponse.json({ error: "Tidak dapat menghapus akun sendiri atau ID tidak valid." }, { status: 400 });
  }
  const db = getDb();
  await db.execute({ sql: `UPDATE users SET is_active = 0 WHERE id = ?`, args: [id] });
  return NextResponse.json({ ok: true });
}
