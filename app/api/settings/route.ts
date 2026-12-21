import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { isMasterDev } from "@/lib/roles";
import { getAppSettings, saveAppSettings } from "@/lib/db-init";
import { sanitizeBranding } from "@/lib/branding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getAppSettings();
  return NextResponse.json({ settings });
}

export async function PUT(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isMasterDev(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Hanya Master Developer yang dapat mengubah pengaturan tampilan." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const cleaned = sanitizeBranding(body?.settings ?? body);
    const saved = await saveAppSettings(cleaned);
    return NextResponse.json({ ok: true, settings: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan pengaturan.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
