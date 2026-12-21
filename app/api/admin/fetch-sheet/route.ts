import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireSession } from "@/lib/auth";
import { canAccessAdmin } from "@/lib/roles";
import { expandMergedCells } from "@/lib/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toGoogleSheetExportUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (!u.hostname.includes("docs.google.com")) return null;
    const match = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!match) return null;
    const id = match[1];
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const url = String(body?.url ?? "").trim();
    const exportUrl = toGoogleSheetExportUrl(url);
    if (!exportUrl) {
      return NextResponse.json(
        { error: "Tautan Google Sheets tidak valid. Pastikan memakai URL docs.google.com/spreadsheets/d/..." },
        { status: 400 }
      );
    }

    const res = await fetch(exportUrl, { cache: "no-store" });
    if (!res.ok) {
      return NextResponse.json(
        { error: "Gagal mengambil spreadsheet. Pastikan akses berbagi disetel 'Siapa saja yang memiliki link dapat melihat'." },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await res.arrayBuffer());
    const wb = XLSX.read(buf, { type: "buffer" });
    const sheets = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const matrix = expandMergedCells(ws);
      return { name, rows: matrix.slice(0, 500) };
    });

    return NextResponse.json({ ok: true, sheets });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal membaca Google Sheets.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
