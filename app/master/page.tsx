"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import BrandLoader from "@/components/BrandLoader";
import TelegramSettingsPanel from "@/components/TelegramSettingsPanel";
import DevicePreviewPanel from "@/components/DevicePreviewPanel";
import { useBrand } from "@/components/BrandProvider";
import {
  DEFAULT_BRANDING,
  FONT_OPTIONS,
  FONT_SCALE_MAP,
  type BrandingSettings,
  type FontScale,
  type LoaderStyle,
} from "@/lib/branding";
import { isMasterDev, type SessionUser } from "@/lib/roles";
import { Moon, Palette, RotateCcw, Save, ShieldAlert, Sun } from "lucide-react";

export default function MasterStudioPage() {
  const { branding, setBranding } = useBrand();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<BrandingSettings>(branding);
  const [messagesText, setMessagesText] = useState(branding.loader_messages.join("\n"));
  const [previewDark, setPreviewDark] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setDraft(branding);
    setMessagesText(branding.loader_messages.join("\n"));
  }, [branding]);

  if (loading) {
    return (
      <AppShell title="Studio Master" subtitle="Memeriksa hak akses...">
        <BrandLoader compact />
      </AppShell>
    );
  }

  if (!user || !isMasterDev(user)) {
    return (
      <AppShell title="Studio Master" subtitle="Khusus Master Developer">
        <div className="glass-card mx-auto max-w-lg p-8 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">
            403 — Akses Ditolak
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Halaman Studio Tampilan hanya dapat diakses oleh akun <strong>Master Developer</strong>.
          </p>
        </div>
      </AppShell>
    );
  }

  async function handleSave() {
    setSaving(true);
    setMsg(null);
    const payload: BrandingSettings = {
      ...draft,
      loader_messages: messagesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || "Gagal menyimpan tema." });
      } else {
        setBranding(data.settings);
        setMsg({ type: "ok", text: "Pengaturan tampilan berhasil disimpan & langsung aktif!" });
      }
    } catch {
      setMsg({ type: "err", text: "Gagal terhubung ke server." });
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setDraft(DEFAULT_BRANDING);
    setMessagesText(DEFAULT_BRANDING.loader_messages.join("\n"));
  }

  const fontStack = FONT_OPTIONS.find((f) => f.value === draft.font_family)?.cssStack ?? FONT_OPTIONS[0].cssStack;

  return (
    <AppShell
      title="Studio Master Tampilan"
      subtitle="Atur branding, warna tema, skala font, gaya loading, dan footer secara langsung (khusus Master Developer)"
    >
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Form Pengaturan */}
        <section className="glass-card space-y-4 p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <h2 className="text-base font-extrabold">Identitas &amp; Tema Aplikasi</h2>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={handleReset} className="glass-btn-secondary px-3 py-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
              <button type="button" onClick={handleSave} disabled={saving} className="glass-btn-primary px-4 py-1.5 text-xs">
                <Save className="h-3.5 w-3.5" />
                {saving ? "Menyimpan..." : "Simpan & Terapkan"}
              </button>
            </div>
          </div>

          {msg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                msg.type === "ok"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                  : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
              }`}
            >
              {msg.text}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Nama Aplikasi</label>
              <input
                className="glass-input"
                value={draft.app_name}
                onChange={(e) => setDraft({ ...draft, app_name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Subjudul</label>
              <input
                className="glass-input"
                value={draft.app_subtitle}
                onChange={(e) => setDraft({ ...draft, app_subtitle: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Slogan</label>
              <input
                className="glass-input"
                value={draft.slogan}
                onChange={(e) => setDraft({ ...draft, slogan: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">URL Logo</label>
              <input
                className="glass-input"
                value={draft.logo_url}
                onChange={(e) => setDraft({ ...draft, logo_url: e.target.value })}
                placeholder="/logo-emblem.png"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Teks Footer Kustom</label>
              <input
                className="glass-input"
                value={draft.footer_text}
                onChange={(e) => setDraft({ ...draft, footer_text: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { key: "primary_color", label: "Warna Utama" },
              { key: "accent_color", label: "Warna Aksen" },
              { key: "light_bg", label: "Latar Terang" },
              { key: "dark_bg", label: "Latar Gelap" },
            ].map((c) => (
              <div key={c.key}>
                <label className="mb-1 block text-xs font-semibold">{c.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    className="h-9 w-11 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                    value={draft[c.key as keyof BrandingSettings] as string}
                    onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}
                  />
                  <input
                    className="glass-input py-1.5 text-xs"
                    value={draft[c.key as keyof BrandingSettings] as string}
                    onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Font Google (7 Pilihan)</label>
              <select
                className="glass-input"
                value={draft.font_family}
                onChange={(e) => setDraft({ ...draft, font_family: e.target.value })}
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Skala Ukuran Font</label>
              <select
                className="glass-input"
                value={draft.font_scale}
                onChange={(e) => setDraft({ ...draft, font_scale: e.target.value as FontScale })}
              >
                <option value="kecil">Kecil (14px)</option>
                <option value="normal">Normal (15px)</option>
                <option value="besar">Besar (16.5px)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Gaya Animasi Loading</label>
              <select
                className="glass-input"
                value={draft.loader_style}
                onChange={(e) => setDraft({ ...draft, loader_style: e.target.value as LoaderStyle })}
              >
                <option value="cincin-emas">Cincin Emas Ganda</option>
                <option value="pulse-logo">Pulse Logo</option>
                <option value="minimalis">Minimalis Dots</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Pesan Loading Screen (1 baris = 1 pesan)
            </label>
            <textarea
              rows={3}
              className="glass-input text-xs"
              value={messagesText}
              onChange={(e) => setMessagesText(e.target.value)}
            />
          </div>
        </section>

        {/* Pratinjau Langsung */}
        <section className="glass-card space-y-4 p-5 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">Pratinjau Langsung</h2>
            <button
              type="button"
              onClick={() => setPreviewDark((v) => !v)}
              className="glass-btn-secondary px-3 py-1.5 text-xs"
            >
              {previewDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              {previewDark ? "Light Mode" : "Dark Mode"}
            </button>
          </div>

          <div
            className="overflow-hidden rounded-2xl border p-4 transition-colors"
            style={{
              backgroundColor: previewDark ? draft.dark_bg : draft.light_bg,
              color: previewDark ? "#f9eff2" : "#1f1014",
              fontFamily: fontStack,
              fontSize: FONT_SCALE_MAP[draft.font_scale],
              borderColor: previewDark ? "rgba(255,255,255,0.12)" : "rgba(126,15,38,0.18)",
            }}
          >
            <div className="flex items-center gap-3">
              <img
                src={draft.logo_url || "/logo-emblem.png"}
                alt="Preview Logo"
                className="h-12 w-12 rounded-full object-contain"
              />
              <div>
                <p className="font-extrabold tracking-wide">{draft.app_name}</p>
                <p className="text-xs opacity-75">{draft.app_subtitle}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span
                className="rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: draft.primary_color }}
              >
                Tombol Utama
              </span>
              <span
                className="rounded-xl px-3.5 py-2 text-xs font-bold text-[#2b1a00]"
                style={{ backgroundColor: draft.accent_color }}
              >
                Aksen Emas
              </span>
            </div>

            <p className="mt-4 text-xs italic opacity-80">&ldquo;{draft.slogan}&rdquo;</p>

            <div className="mt-4 border-t pt-2.5 text-[11px] opacity-65" style={{ borderColor: previewDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)" }}>
              {draft.footer_text}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              Pratinjau Loading Screen ({draft.loader_style}):
            </p>
            <BrandLoader
              compact
              overrideStyle={draft.loader_style}
              overrideMessages={messagesText.split("\n").map((s) => s.trim()).filter(Boolean)}
            />
          </div>
        </section>
      </div>

      <DevicePreviewPanel />

      <TelegramSettingsPanel />
    </AppShell>
  );
}
