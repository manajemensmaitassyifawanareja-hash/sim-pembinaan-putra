"use client";

import { useState } from "react";
import { ExternalLink, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";

type DeviceMode = "mobile" | "tablet" | "desktop";

const PREVIEW_ROUTES = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/5r", label: "Pendampingan 5R" },
  { href: "/room-visit", label: "Room Visit" },
  { href: "/sholat", label: "Pendampingan Sholat" },
  { href: "/sekolah", label: "Berangkat Sekolah & Kartu Izin" },
  { href: "/ribat", label: "Ribat Malam" },
  { href: "/kesehatan", label: "Kesehatan Murid" },
  { href: "/face-to-face", label: "Face to Face (1H1S)" },
  { href: "/ortu", label: "Komunikasi Ortu" },
  { href: "/paket", label: "Paket Santri" },
  { href: "/laundry", label: "Keluhan Laundry" },
  { href: "/sop", label: "Berkas SOP" },
  { href: "/admin", label: "Panel Admin" },
  { href: "/login", label: "Halaman Login" },
];

const DEVICE_PRESETS: Record<
  DeviceMode,
  { label: string; width: number; height: number; icon: typeof Smartphone }
> = {
  mobile: { label: "HP (390×780)", width: 390, height: 780, icon: Smartphone },
  tablet: { label: "Tablet (768×900)", width: 768, height: 900, icon: Tablet },
  desktop: { label: "Desktop (1280×720)", width: 1280, height: 720, icon: Monitor },
};

export default function DevicePreviewPanel() {
  const [device, setDevice] = useState<DeviceMode>("mobile");
  const [route, setRoute] = useState<string>("/sekolah");
  const [reloadKey, setReloadKey] = useState(0);

  const preset = DEVICE_PRESETS[device];

  return (
    <section className="glass-card mt-5 space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Preview Responsif HP, Tablet &amp; Desktop
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Uji proporsionalitas semua menu SIM langsung dari akun Master Developer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white/80 p-1 dark:border-white/15 dark:bg-white/5">
            {(["mobile", "tablet", "desktop"] as DeviceMode[]).map((mode) => {
              const info = DEVICE_PRESETS[mode];
              const Icon = info.icon;
              const active = device === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDevice(mode)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#7e0f26] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{mode === "mobile" ? "HP" : mode === "tablet" ? "Tablet" : "Desktop"}</span>
                </button>
              );
            })}
          </div>

          <select
            value={route}
            onChange={(e) => setRoute(e.target.value)}
            className="glass-input w-auto py-1.5 text-xs font-semibold"
          >
            {PREVIEW_ROUTES.map((r) => (
              <option key={r.href} value={r.href}>
                {r.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="glass-btn-secondary px-2.5 py-1.5 text-xs"
            title="Muat ulang preview"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <a
            href={route}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-btn-secondary px-2.5 py-1.5 text-xs"
            title="Buka halaman di tab baru"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Live Preview Frame */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-100/80 p-3 dark:border-white/10 dark:bg-black/30">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span>{preset.label}</span>
          <code>{route}</code>
        </div>
        <div className="flex justify-center">
          <div
            style={{
              width: `${preset.width}px`,
              height: `${preset.height}px`,
              maxWidth: "100%",
            }}
            className={`overflow-hidden bg-white shadow-2xl transition-all duration-300 dark:bg-[#12060b] ${
              device === "mobile"
                ? "rounded-[2rem] border-[6px] border-slate-900"
                : device === "tablet"
                ? "rounded-[1.5rem] border-[6px] border-slate-800"
                : "rounded-xl border border-slate-300 dark:border-white/20"
            }`}
          >
            <iframe
              key={`${route}-${reloadKey}`}
              src={route}
              title={`Preview ${preset.label} - ${route}`}
              className="h-full w-full border-0"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
