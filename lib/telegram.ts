import { getDb } from "@/lib/turso";
import { ensureExtraTables } from "@/lib/db-init";

export type TelegramGroupKey = "musyrif" | "uks" | "admin" | "wks" | "sarana";

export type TelegramEventKey =
  | "paket_masuk"
  | "paket_diambil"
  | "uks_kasus_baru"
  | "laporan_5r"
  | "room_visit_temuan"
  | "laundry_keluhan"
  | "f2f_baru";

export interface TelegramEventRule {
  enabled: boolean;
  groups: TelegramGroupKey[];
}

export interface TelegramConfig {
  enabled: boolean;
  bot_token: string;
  chats: Record<TelegramGroupKey, string>;
  events: Record<TelegramEventKey, TelegramEventRule>;
}

export const TELEGRAM_GROUP_META: { key: TelegramGroupKey; label: string; desc: string }[] = [
  { key: "musyrif", label: "Grup Musyrif", desc: "Notifikasi operasional kamar, paket, dan pengasuhan harian" },
  { key: "uks", label: "Grup UKS", desc: "Notifikasi kesehatan santri & penanganan medis" },
  { key: "admin", label: "Grup Admin", desc: "Rekap administrasi, layanan, dan eskalasi data" },
  { key: "wks", label: "Grup WKS", desc: "Pantauan strategis, temuan penting, dan tindak lanjut" },
  { key: "sarana", label: "Grup Tim Sarana", desc: "Opsional — koordinasi paket & temuan sarpras" },
];

export const TELEGRAM_EVENT_META: { key: TelegramEventKey; label: string; desc: string }[] = [
  { key: "paket_masuk", label: "Paket Santri Masuk", desc: "Saat Tim Sarana mencatat kiriman paket baru" },
  { key: "paket_diambil", label: "Paket Sudah Diambil", desc: "Saat status paket diubah menjadi diambil" },
  { key: "uks_kasus_baru", label: "Laporan Kesehatan / UKS", desc: "Saat ada santri baru tercatat sakit di UKS" },
  { key: "laporan_5r", label: "Laporan Kebersihan 5R", desc: "Saat musyrif mengirim ceklist 5R harian" },
  { key: "room_visit_temuan", label: "Temuan Room Visit", desc: "Saat ada kerusakan/temuan sarpras saat visit kamar" },
  { key: "laundry_keluhan", label: "Keluhan Laundry", desc: "Saat ada laporan/keluhan laundry santri" },
  { key: "f2f_baru", label: "Catatan 1H1S (Umum)", desc: "Ringkasan tanpa membuka detail sensitif" },
];

export const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  enabled: false,
  bot_token: "",
  chats: {
    musyrif: "",
    uks: "",
    admin: "",
    wks: "",
    sarana: "",
  },
  events: {
    paket_masuk: { enabled: true, groups: ["musyrif"] },
    paket_diambil: { enabled: false, groups: ["musyrif"] },
    uks_kasus_baru: { enabled: false, groups: ["uks"] },
    laporan_5r: { enabled: false, groups: ["musyrif"] },
    room_visit_temuan: { enabled: false, groups: ["wks", "admin"] },
    laundry_keluhan: { enabled: false, groups: ["admin"] },
    f2f_baru: { enabled: false, groups: ["wks"] },
  },
};

const VALID_GROUPS: TelegramGroupKey[] = ["musyrif", "uks", "admin", "wks", "sarana"];

function sanitizeConfig(raw: Partial<TelegramConfig> | null | undefined): TelegramConfig {
  const base = JSON.parse(JSON.stringify(DEFAULT_TELEGRAM_CONFIG)) as TelegramConfig;
  if (!raw || typeof raw !== "object") return base;

  base.enabled = Boolean(raw.enabled);
  base.bot_token = typeof raw.bot_token === "string" ? raw.bot_token.trim() : "";

  if (raw.chats && typeof raw.chats === "object") {
    for (const g of VALID_GROUPS) {
      const val = (raw.chats as Record<string, unknown>)[g];
      if (typeof val === "string") base.chats[g] = val.trim();
    }
  }

  if (raw.events && typeof raw.events === "object") {
    for (const ev of TELEGRAM_EVENT_META) {
      const rule = (raw.events as Record<string, unknown>)[ev.key] as Partial<TelegramEventRule> | undefined;
      if (!rule || typeof rule !== "object") continue;
      const groups = Array.isArray(rule.groups)
        ? rule.groups.filter((g): g is TelegramGroupKey => VALID_GROUPS.includes(g as TelegramGroupKey))
        : base.events[ev.key].groups;
      base.events[ev.key] = {
        enabled: Boolean(rule.enabled),
        groups: Array.from(new Set(groups)),
      };
    }
  }
  return base;
}

export async function getTelegramConfig(): Promise<TelegramConfig> {
  await ensureExtraTables();
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT value FROM app_settings WHERE key = 'telegram_config' LIMIT 1",
    args: [],
  });
  let cfg = sanitizeConfig(null);
  if (res.rows.length > 0) {
    try {
      cfg = sanitizeConfig(JSON.parse(String(res.rows[0].value)));
    } catch {
      cfg = sanitizeConfig(null);
    }
  }

  // Env var fallbacks when DB value is empty (never hardcode secrets!)
  if (!cfg.bot_token && process.env.TELEGRAM_BOT_TOKEN) {
    cfg.bot_token = process.env.TELEGRAM_BOT_TOKEN.trim();
  }
  const envMap: Record<TelegramGroupKey, string | undefined> = {
    musyrif: process.env.TELEGRAM_CHAT_MUSYRIF,
    uks: process.env.TELEGRAM_CHAT_UKS,
    admin: process.env.TELEGRAM_CHAT_ADMIN,
    wks: process.env.TELEGRAM_CHAT_WKS,
    sarana: process.env.TELEGRAM_CHAT_SARANA,
  };
  for (const g of VALID_GROUPS) {
    if (!cfg.chats[g] && envMap[g]) {
      cfg.chats[g] = String(envMap[g]).trim();
    }
  }
  return cfg;
}

export async function saveTelegramConfig(incoming: Partial<TelegramConfig>): Promise<TelegramConfig> {
  await ensureExtraTables();
  const existing = await getTelegramConfig();
  const merged = sanitizeConfig({
    ...existing,
    ...incoming,
    bot_token:
      typeof incoming.bot_token === "string" && incoming.bot_token.trim() !== ""
        ? incoming.bot_token.trim()
        : existing.bot_token,
    chats: { ...existing.chats, ...(incoming.chats || {}) },
    events: { ...existing.events, ...(incoming.events || {}) },
  });

  const db = getDb();
  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at)
          VALUES ('telegram_config', ?, CURRENT_TIMESTAMP)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    args: [JSON.stringify(merged)],
  });
  return merged;
}

export async function sendRawTelegramMessage(
  botToken: string,
  chatId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken || !chatId) {
    return { ok: false, error: "Bot token atau Chat ID belum diisi." };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menghubungi Telegram API." };
  }
}

export async function dispatchTelegramEvent(
  event: TelegramEventKey,
  message: string
): Promise<{ sent: TelegramGroupKey[]; skipped: string }> {
  try {
    const cfg = await getTelegramConfig();
    if (!cfg.enabled) return { sent: [], skipped: "global_disabled" };
    if (!cfg.bot_token) return { sent: [], skipped: "missing_token" };

    const rule = cfg.events[event];
    if (!rule || !rule.enabled || rule.groups.length === 0) {
      return { sent: [], skipped: "event_disabled" };
    }

    const sent: TelegramGroupKey[] = [];
    await Promise.all(
      rule.groups.map(async (g) => {
        const chatId = cfg.chats[g];
        if (!chatId) return;
        const r = await sendRawTelegramMessage(cfg.bot_token, chatId, message);
        if (r.ok) sent.push(g);
      })
    );
    return { sent, skipped: "" };
  } catch (err) {
    console.error("Telegram dispatch error:", err);
    return { sent: [], skipped: "exception" };
  }
}
