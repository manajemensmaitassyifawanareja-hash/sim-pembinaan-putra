import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { isMasterDev } from "@/lib/roles";
import {
  getTelegramConfig,
  saveTelegramConfig,
  sendRawTelegramMessage,
  TELEGRAM_GROUP_META,
  type TelegramGroupKey,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isMasterDev(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Developer." },
      { status: 403 }
    );
  }
  const cfg = await getTelegramConfig();
  return NextResponse.json({
    config: {
      ...cfg,
      has_token: Boolean(cfg.bot_token),
      bot_token: "", // jangan kirim token mentah kembali ke browser
    },
  });
}

export async function PUT(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isMasterDev(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Developer." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const saved = await saveTelegramConfig(body?.config ?? body);
    return NextResponse.json({
      ok: true,
      config: {
        ...saved,
        has_token: Boolean(saved.bot_token),
        bot_token: "",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan konfigurasi Telegram.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isMasterDev(auth.user)) {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus Master Developer." },
      { status: 403 }
    );
  }
  const body = await req.json();
  const groupKey = String(body?.group || "") as TelegramGroupKey;
  const meta = TELEGRAM_GROUP_META.find((g) => g.key === groupKey);
  if (!meta) {
    return NextResponse.json({ error: "Grup Telegram tidak valid." }, { status: 400 });
  }

  const cfg = await getTelegramConfig();
  const token = String(body?.bot_token || "").trim() || cfg.bot_token;
  const chatId = String(body?.chat_id || "").trim() || cfg.chats[groupKey];
  const threadId = String(body?.message_thread_id ?? "").trim() || cfg.default_topics?.[groupKey] || "";

  if (!token) {
    return NextResponse.json({ error: "Bot Token belum diisi." }, { status: 400 });
  }
  if (!chatId) {
    return NextResponse.json({ error: `Chat ID untuk ${meta.label} belum diisi.` }, { status: 400 });
  }

  const topicInfo = threadId ? ` (Topik ID: ${threadId})` : "";
  const text = `🔔 Tes Notifikasi — TIM PEMBINAAN PUTRA\n\nKoneksi ke ${meta.label}${topicInfo} berhasil.\nPenguji: ${auth.user.nama}`;
  const res = await sendRawTelegramMessage(token, chatId, text, threadId);
  if (!res.ok) {
    return NextResponse.json({ error: res.error || "Gagal mengirim pesan tes." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
