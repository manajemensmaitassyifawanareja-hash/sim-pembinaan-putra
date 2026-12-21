import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "./turso";
import type { RoleCode, SessionUser } from "./roles";

export const SESSION_COOKIE_NAME = "sim_pembinaan_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 hari

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET belum diatur (minimal 16 karakter) di Environment Variables Vercel / .env.local."
    );
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface TokenPayload {
  uid: number;
  exp: number;
}

export function createSessionToken(userId: number): string {
  const secret = getSessionSecret();
  const payload: TokenPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function parseSessionToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  try {
    const secret = getSessionSecret();
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    const bufA = Buffer.from(sig, "utf8");
    const bufB = Buffer.from(expectedSig, "utf8");
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = parseSessionToken(token);
    if (!payload) return null;

    const db = getDb();
    const res = await db.execute({
      sql: `SELECT id, nama, email, role_utama, role_tambahan, angkatan_binaan, is_active
            FROM users WHERE id = ? LIMIT 1`,
      args: [payload.uid],
    });
    const row = res.rows[0];
    if (!row || Number(row.is_active) !== 1) return null;

    return {
      id: Number(row.id),
      nama: String(row.nama),
      email: String(row.email),
      role_utama: String(row.role_utama) as RoleCode,
      role_tambahan: row.role_tambahan ? (String(row.role_tambahan) as RoleCode) : null,
      angkatan_binaan: row.angkatan_binaan !== null ? Number(row.angkatan_binaan) : null,
    };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSession();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 }),
    };
  }
  return { user, error: null };
}

export function attachSessionCookie(res: NextResponse, userId: number): void {
  const token = createSessionToken(userId);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
