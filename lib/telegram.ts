import { getDb } from "@/lib/turso";
import { ensureExtraTables } from "@/lib/db-init";

export type TelegramGroupKey = "musyrif" | "uks" | "admin" | "wks" | "sarana" | "piket_murid";

export type TelegramEventKey =
  | "paket_masuk"
  | "paket_diambil"
  | "uks_kasus_baru"
  | "laporan_5r"
  | "ribat_laporan"
  | "kartu_izin"
  | "room_visit_temuan"
  | "laundry_keluhan"
  | "f2f_baru";

export interface TelegramEventRule {
  enabled: boolean;
  groups: TelegramGroupKey[];
  thread_ids?: Partial<Record<TelegramGroupKey, string>>;
}

export interface TelegramConfig {
  enabled: boolean;
  bot_token: string;
  chats: Record<TelegramGroupKey, string>;
  default_topics: Record<TelegramGroupKey, string>;
  events: Record<TelegramEventKey, TelegramEventRule>;
}

export const TELEGRAM_GROUP_META: { key: TelegramGroupKey; label: string; desc: string }[] = [
  { key: "musyrif", label: "Grup Musyrif", desc: "Operasional kamar, paket, & pengasuhan harian" },
  { key: "piket_murid", label: "Grup Piket Pendampingan Murid", desc: "Kartu izin PDF tidak pakai seragam & izin KBM ke klinik" },
  { key: "uks", label: "Grup UKS", desc: "Notifikasi kesehatan santri & penanganan medis" },
  { key: "admin", label: "Grup Admin", desc: "Rekap administrasi, layanan, & eskalasi data" },
  { key: "wks", label: "Grup WKS", desc: "Pantauan strategis, temuan penting, & tindak lanjut" },
  { key: "sarana", label: "Grup Tim Sarana", desc: "Opsional — koordinasi paket & temuan sarpras" },
];

export const TELEGRAM_EVENT_META: { key: TelegramEventKey; label: string; desc: string }[] = [
  { key: "paket_masuk", label: "Paket Santri Masuk", desc: "Saat Tim Sarana mencatat kiriman paket baru" },
  { key: "paket_diambil", label: "Paket Sudah Diambil", desc: "Saat status paket diubah menjadi diambil" },
  { key: "uks_kasus_baru", label: "Laporan Kesehatan / UKS", desc: "Saat ada santri baru tercatat sakit di UKS" },
  { key: "laporan_5r", label: "Laporan Kebersihan 5R", desc: "Saat musyrif mengirim ceklist 10 item 5R + 1–4 foto (1 pesan album)" },
  { key: "ribat_laporan", label: "Laporan Ribat Malam", desc: "Saat musyrif mengirim ceklist piket ribat malam" },
  { key: "kartu_izin", label: "Kartu Izin Sekolah (PDF)", desc: "Otomatis kirim PDF izin tidak pakai seragam / izin KBM ke klinik" },
  { key: "room_visit_temuan", label: "Temuan Room Visit", desc: "Saat ada kerusakan/temuan sarpras saat visit kamar" },
  { key: "laundry_keluhan", label: "Keluhan Laundry", desc: "Saat ada laporan/keluhan laundry santri" },
  { key: "f2f_baru", label: "Catatan 1H1S (Umum)", desc: "Ringkasan tanpa membuka detail sensitif" },
];

export const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  enabled: false,
  bot_token: "",
  chats: {
    musyrif: "",
    piket_murid: "",
    uks: "",
    admin: "",
    wks: "",
    sarana: "",
  },
  default_topics: {
    musyrif: "",
    piket_murid: "",
    uks: "",
    admin: "",
    wks: "",
    sarana: "",
  },
  events: {
    paket_masuk: { enabled: true, groups: ["musyrif"], thread_ids: {} },
    paket_diambil: { enabled: false, groups: ["musyrif"], thread_ids: {} },
    uks_kasus_baru: { enabled: false, groups: ["uks"], thread_ids: {} },
    laporan_5r: { enabled: false, groups: ["musyrif"], thread_ids: {} },
    ribat_laporan: { enabled: false, groups: ["musyrif"], thread_ids: {} },
    kartu_izin: { enabled: true, groups: ["piket_murid"], thread_ids: {} },
    room_visit_temuan: { enabled: false, groups: ["wks", "admin"], thread_ids: {} },
    laundry_keluhan: { enabled: false, groups: ["admin"], thread_ids: {} },
    f2f_baru: { enabled: false, groups: ["wks"], thread_ids: {} },
  },
};

const VALID_GROUPS: TelegramGroupKey[] = ["musyrif", "piket_murid", "uks", "admin", "wks", "sarana"];

function cleanTopicId(val: unknown): string {
  const s = String(val ?? "").replace(/\D/g, "").trim();
  return s;
}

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

  if (raw.default_topics && typeof raw.default_topics === "object") {
    for (const g of VALID_GROUPS) {
      const val = (raw.default_topics as Record<string, unknown>)[g];
      base.default_topics[g] = cleanTopicId(val);
    }
  }

  if (raw.events && typeof raw.events === "object") {
    for (const ev of TELEGRAM_EVENT_META) {
      const rule = (raw.events as Record<string, unknown>)[ev.key] as Partial<TelegramEventRule> | undefined;
      if (!rule || typeof rule !== "object") continue;
      const groups = Array.isArray(rule.groups)
        ? rule.groups.filter((g): g is TelegramGroupKey => VALID_GROUPS.includes(g as TelegramGroupKey))
        : base.events[ev.key].groups;
      const threadIds: Partial<Record<TelegramGroupKey, string>> = {};
      if (rule.thread_ids && typeof rule.thread_ids === "object") {
        for (const g of VALID_GROUPS) {
          const tid = cleanTopicId((rule.thread_ids as Record<string, unknown>)[g]);
          if (tid) threadIds[g] = tid;
        }
      }
      base.events[ev.key] = {
        enabled: Boolean(rule.enabled),
        groups: Array.from(new Set(groups)),
        thread_ids: threadIds,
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

  if (!cfg.bot_token && process.env.TELEGRAM_BOT_TOKEN) {
    cfg.bot_token = process.env.TELEGRAM_BOT_TOKEN.trim();
  }
  const envMap: Record<TelegramGroupKey, string | undefined> = {
    musyrif: process.env.TELEGRAM_CHAT_MUSYRIF,
    piket_murid: process.env.TELEGRAM_CHAT_PIKET_MURID,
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
    default_topics: { ...existing.default_topics, ...(incoming.default_topics || {}) },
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

function dataUrlToBlob(dataUrl: string): { blob: Blob; filename: string } | null {
  const match = /^data:(image\/(jpeg|png|webp));base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext = match[2].toLowerCase() === "jpeg" ? "jpg" : match[2].toLowerCase();
  const buffer = Buffer.from(match[3], "base64");
  return {
    blob: new Blob([buffer], { type: mime }),
    filename: `foto.${ext}`,
  };
}

export async function sendRawTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  messageThreadId?: string | number | null
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken || !chatId) {
    return { ok: false, error: "Bot token atau Chat ID belum diisi." };
  }
  try {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    };
    const tid = cleanTopicId(messageThreadId);
    if (tid) {
      payload.message_thread_id = Number(tid);
    }

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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

export async function sendRawTelegramDocument(
  botToken: string,
  chatId: string,
  pdfBuffer: Buffer,
  filename: string,
  caption: string,
  messageThreadId?: string | number | null
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken || !chatId) {
    return { ok: false, error: "Bot token atau Chat ID belum diisi." };
  }
  try {
    const fd = new FormData();
    fd.append("chat_id", chatId);
    fd.append("caption", caption.slice(0, 1020));
    const tid = cleanTopicId(messageThreadId);
    if (tid) fd.append("message_thread_id", tid);
    const bytes = new Uint8Array(pdfBuffer);
    fd.append("document", new Blob([bytes], { type: "application/pdf" }), filename);

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: "POST",
      body: fd,
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal mengirim PDF ke Telegram." };
  }
}

export async function sendRawTelegramPhotos(
  botToken: string,
  chatId: string,
  photos: string[],
  caption: string,
  messageThreadId?: string | number | null
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken || !chatId) {
    return { ok: false, error: "Bot token atau Chat ID belum diisi." };
  }
  const cleanPhotos = photos.map((p) => String(p || "").trim()).filter(Boolean).slice(0, 4);
  if (cleanPhotos.length === 0) {
    return sendRawTelegramMessage(botToken, chatId, caption, messageThreadId);
  }
  const safeCaption = caption.slice(0, 1020);
  const tid = cleanTopicId(messageThreadId);

  try {
    if (cleanPhotos.length === 1) {
      const single = cleanPhotos[0];
      const converted = dataUrlToBlob(single);
      let res: Response;
      if (converted) {
        const fd = new FormData();
        fd.append("chat_id", chatId);
        fd.append("caption", safeCaption);
        if (tid) fd.append("message_thread_id", tid);
        fd.append("photo", converted.blob, converted.filename);
        res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: "POST",
          body: fd,
        });
      } else {
        const payload: Record<string, unknown> = {
          chat_id: chatId,
          photo: single,
          caption: safeCaption,
        };
        if (tid) payload.message_thread_id = Number(tid);
        res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      const data = (await res.json()) as { ok?: boolean; description?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.description || `HTTP ${res.status}` };
      }
      return { ok: true };
    }

    const fd = new FormData();
    fd.append("chat_id", chatId);
    if (tid) fd.append("message_thread_id", tid);

    const media: Record<string, unknown>[] = [];
    cleanPhotos.forEach((src, idx) => {
      const converted = dataUrlToBlob(src);
      const item: Record<string, unknown> = { type: "photo" };
      if (converted) {
        const fieldName = `photo${idx}`;
        fd.append(fieldName, converted.blob, `foto_${idx + 1}.jpg`);
        item.media = `attach://${fieldName}`;
      } else {
        item.media = src;
      }
      if (idx === 0) {
        item.caption = safeCaption;
      }
      media.push(item);
    });
    fd.append("media", JSON.stringify(media));

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMediaGroup`, {
      method: "POST",
      body: fd,
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal mengirim foto ke Telegram." };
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
        const topicId = rule.thread_ids?.[g] || cfg.default_topics?.[g] || "";
        const r = await sendRawTelegramMessage(cfg.bot_token, chatId, message, topicId);
        if (r.ok) sent.push(g);
      })
    );
    return { sent, skipped: "" };
  } catch (err) {
    console.error("Telegram dispatch error:", err);
    return { sent: [], skipped: "exception" };
  }
}

export async function dispatchTelegramDocument(
  event: TelegramEventKey,
  pdfBuffer: Buffer,
  filename: string,
  caption: string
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
        const topicId = rule.thread_ids?.[g] || cfg.default_topics?.[g] || "";
        const r = await sendRawTelegramDocument(cfg.bot_token, chatId, pdfBuffer, filename, caption, topicId);
        if (r.ok) sent.push(g);
      })
    );
    return { sent, skipped: "" };
  } catch (err) {
    console.error("Telegram document dispatch error:", err);
    return { sent: [], skipped: "exception" };
  }
}

export async function dispatchTelegramPhotos(
  event: TelegramEventKey,
  photos: string[],
  caption: string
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
        const topicId = rule.thread_ids?.[g] || cfg.default_topics?.[g] || "";
        const r = await sendRawTelegramPhotos(cfg.bot_token, chatId, photos, caption, topicId);
        if (r.ok) sent.push(g);
      })
    );
    return { sent, skipped: "" };
  } catch (err) {
    console.error("Telegram photo dispatch error:", err);
    return { sent: [], skipped: "exception" };
  }
}
