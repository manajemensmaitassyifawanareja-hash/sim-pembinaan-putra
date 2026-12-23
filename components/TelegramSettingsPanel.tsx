"use client";

import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, Save, Send } from "lucide-react";

type GroupKey = "musyrif" | "uks" | "admin" | "wks" | "sarana";
type EventKey =
  | "paket_masuk"
  | "paket_diambil"
  | "uks_kasus_baru"
  | "laporan_5r"
  | "room_visit_temuan"
  | "laundry_keluhan"
  | "f2f_baru";

interface TgConfig {
  enabled: boolean;
  bot_token: string;
  has_token?: boolean;
  chats: Record<GroupKey, string>;
  events: Record<EventKey, { enabled: boolean; groups: GroupKey[] }>;
}

const GROUPS: { key: GroupKey; label: string; desc: string }[] = [
  { key: "musyrif", label: "Grup Musyrif", desc: "Operasional kamar, paket, & pengasuhan harian" },
  { key: "uks", label: "Grup UKS", desc: "Laporan kesehatan santri & tindak lanjut medis" },
  { key: "admin", label: "Grup Admin", desc: "Rekap administrasi, layanan, & eskalasi data" },
  { key: "wks", label: "Grup WKS", desc: "Pantauan strategis, temuan penting, & tindak lanjut" },
  { key: "sarana", label: "Grup Tim Sarana", desc: "Opsional — koordinasi paket & temuan sarpras" },
];

const EVENTS: { key: EventKey; label: string; desc: string }[] = [
  { key: "paket_masuk", label: "Paket Santri Masuk", desc: "Saat Tim Sarana mencatat kiriman paket baru" },
  { key: "paket_diambil", label: "Paket Sudah Diambil", desc: "Saat status paket diubah menjadi diambil" },
  { key: "uks_kasus_baru", label: "Laporan Kesehatan / UKS", desc: "Saat santri baru tercatat sakit (opsional, belum diaktifkan)" },
  { key: "laporan_5r", label: "Laporan Kebersihan 5R", desc: "Saat musyrif mengirim ceklist 5R (opsional)" },
  { key: "room_visit_temuan", label: "Temuan Room Visit", desc: "Saat ada kerusakan sarpras (opsional)" },
  { key: "laundry_keluhan", label: "Keluhan Laundry", desc: "Saat ada keluhan laundry (opsional)" },
  { key: "f2f_baru", label: "Catatan 1H1S (Umum)", desc: "Ringkasan tanpa membuka detail sensitif (opsional)" },
];

const EMPTY_CFG: TgConfig = {
  enabled: false,
  bot_token: "",
  has_token: false,
  chats: { musyrif: "", uks: "", admin: "", wks: "", sarana: "" },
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

export default function TelegramSettingsPanel() {
  const [cfg, setCfg] = useState<TgConfig>(EMPTY_CFG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<GroupKey | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/telegram", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.config) setCfg(d.config);
      })
      .finally(() => setLoading(false));
  }, []);

  function toggleEventGroup(evKey: EventKey, gKey: GroupKey) {
    setCfg((prev) => {
      const rule = prev.events[evKey];
      const nextGroups = rule.groups.includes(gKey)
        ? rule.groups.filter((g) => g !== gKey)
        : [...rule.groups, gKey];
      return {
        ...prev,
        events: {
          ...prev.events,
          [evKey]: { ...rule, groups: nextGroups },
        },
      };
    });
  }

  async function handleSave() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: cfg }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || "Gagal menyimpan konfigurasi Telegram." });
      } else {
        setCfg(data.config);
        setMsg({ type: "ok", text: "Konfigurasi Notifikasi Telegram berhasil disimpan." });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(group: GroupKey) {
    setTesting(group);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group,
          bot_token: cfg.bot_token || "",
          chat_id: cfg.chats[group] || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || `Gagal mengirim tes ke grup ${group}.` });
      } else {
        setMsg({ type: "ok", text: `Pesan tes berhasil dikirim ke Grup ${group.toUpperCase()}!` });
      }
    } finally {
      setTesting(null);
    }
  }

  if (loading) return null;

  return (
    <section className="glass-card mt-5 space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-[var(--brand-primary)] p-2 text-white">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Notifikasi Telegram Grup (Sesuai Amanah)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Siap pakai untuk grup Musyrif, UKS, Admin, WKS (dan Tim Sarana). Alert mana saja yang aktif bisa diatur kapan pun tanpa mengubah kode.
            </p>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-bold dark:border-white/15 dark:bg-white/10">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
            className="h-4 w-4 accent-[#7e0f26]"
          />
          Aktifkan Notif Telegram
        </label>
      </div>

      {/* Bot Token */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold">
            Telegram Bot Token {cfg.has_token && <span className="text-emerald-600">(sudah tersimpan ✓)</span>}
          </label>
          <input
            type="password"
            className="glass-input text-xs"
            placeholder={cfg.has_token ? "Biarkan kosong jika tidak diganti" : "123456:ABC-DEF..."}
            value={cfg.bot_token}
            onChange={(e) => setCfg({ ...cfg, bot_token: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Bisa juga diisi lewat env var <code>TELEGRAM_BOT_TOKEN</code> di Vercel.
          </p>
        </div>
      </div>

      {/* Chat IDs per Group */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Chat ID Grup per Amanah
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <div
              key={g.key}
              className="rounded-xl border border-slate-200/80 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold">{g.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{g.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={testing === g.key}
                  onClick={() => handleTest(g.key)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#7e0f26] hover:bg-rose-50 disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-amber-300"
                >
                  <Send className="h-3 w-3" />
                  {testing === g.key ? "Mengirim..." : "Tes"}
                </button>
              </div>
              <input
                type="text"
                className="glass-input mt-2 text-xs"
                placeholder="Contoh: -1001234567890"
                value={cfg.chats[g.key] || ""}
                onChange={(e) =>
                  setCfg({ ...cfg, chats: { ...cfg.chats, [g.key]: e.target.value } })
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Event Routing Toggles */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Routing Alert (Atur Nanti Sesuai Kebutuhan)
        </h3>
        <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white/60 dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
          {EVENTS.map((ev) => {
            const rule = cfg.events[ev.key];
            return (
              <div key={ev.key} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) =>
                      setCfg({
                        ...cfg,
                        events: {
                          ...cfg.events,
                          [ev.key]: { ...rule, enabled: e.target.checked },
                        },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#7e0f26]"
                  />
                  <div>
                    <p className="text-xs font-bold">{ev.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{ev.desc}</p>
                  </div>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {GROUPS.map((g) => {
                    const active = rule.groups.includes(g.key);
                    return (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => toggleEventGroup(ev.key, g.key)}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                          active
                            ? "border-[#7e0f26] bg-[#7e0f26] text-white"
                            : "border-slate-300 bg-white text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                        }`}
                      >
                        {g.key.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
              : "bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
          }`}
        >
          {msg.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="glass-btn-primary px-4 py-2 text-xs"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Menyimpan..." : "Simpan Pengaturan Telegram"}
        </button>
      </div>
    </section>
  );
}
