"use client";

import { DEFAULT_LOGO_DATA_URI } from "@/lib/logo-asset";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  DoorOpen,
  Moon,
  GraduationCap,
  MoonStar,
  HeartPulse,
  MessageCircleHeart,
  PhoneCall,
  Package,
  Shirt,
  FileText,
  Database,
  Palette,
  LogOut,
  Menu,
  X,
  Sun,
  KeyRound,
} from "lucide-react";
import {
  canAccessAdmin,
  canAccessFaceToFace,
  formatAmanahBadge,
  isMasterDev,
  type SessionUser,
} from "@/lib/roles";
import { useBrand } from "./BrandProvider";
import BrandLoader from "./BrandLoader";

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export default function AppShell({ title, subtitle, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { branding } = useBrand();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [badges, setBadges] = useState({ paket: 0, laundry: 0 });

  // Modal Ganti Password
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => {
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (active && data?.user) {
          setUser(data.user);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function loadBadges() {
      try {
        const [pRes, lRes] = await Promise.all([
          fetch("/api/paket?summary=1", { cache: "no-store" }),
          fetch("/api/laundry?summary=1", { cache: "no-store" }),
        ]);
        const pData = pRes.ok ? await pRes.json() : null;
        const lData = lRes.ok ? await lRes.json() : null;
        if (active) {
          setBadges({
            paket: Number(pData?.menunggu_count ?? 0),
            laundry: Number(lData?.open_count ?? 0),
          });
        }
      } catch {
        // abaikan jika jaringan sementara sibuk
      }
    }
    loadBadges();
    const timer = setInterval(loadBadges, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, pathname]);

  function toggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("sim-theme", nextDark ? "dark" : "light");
    } catch {
      // abaikan
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 6) {
      setPwMsg({ type: "err", text: "Password baru minimal 6 karakter." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "err", text: "Konfirmasi password baru tidak cocok." });
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ type: "err", text: data?.error || "Gagal mengganti password." });
      } else {
        setPwMsg({ type: "ok", text: "Password berhasil diperbarui." });
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      setPwMsg({ type: "err", text: "Terjadi kendala koneksi." });
    } finally {
      setPwSaving(false);
    }
  }

  const navItems = user
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true, badge: 0 },
        { href: "/5r", label: "Pendampingan 5R", icon: Sparkles, show: true, badge: 0 },
        { href: "/room-visit", label: "Room Visit", icon: DoorOpen, show: true, badge: 0 },
        { href: "/sholat", label: "Pendampingan Sholat", icon: Moon, show: true, badge: 0 },
        { href: "/sekolah", label: "Berangkat Sekolah", icon: GraduationCap, show: true, badge: 0 },
        { href: "/ribat", label: "Ribat Malam", icon: MoonStar, show: true, badge: 0 },
        { href: "/kesehatan", label: "Kesehatan Murid", icon: HeartPulse, show: true, badge: 0 },
        {
          href: "/face-to-face",
          label: "Face to Face (1H1S)",
          icon: MessageCircleHeart,
          show: canAccessFaceToFace(user),
          badge: 0,
        },
        { href: "/ortu", label: "Komunikasi Ortu", icon: PhoneCall, show: true, badge: 0 },
        { href: "/paket", label: "Paket Santri", icon: Package, show: true, badge: badges.paket },
        { href: "/laundry", label: "Keluhan Laundry", icon: Shirt, show: true, badge: badges.laundry },
        { href: "/sop", label: "Berkas SOP", icon: FileText, show: true, badge: 0 },
        { href: "/admin", label: "Panel Admin", icon: Database, show: canAccessAdmin(user), badge: 0 },
        { href: "/master", label: "Studio Master", icon: Palette, show: isMasterDev(user), badge: 0 },
      ].filter((item) => item.show)
    : [];

  if (loading) {
    return <BrandLoader />;
  }

  if (!user) return null;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-2 py-1.5">
        <img
          src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }}
          alt={branding.app_name}
          className="h-11 w-11 shrink-0 rounded-full object-contain shadow-md"
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-extrabold tracking-wide text-slate-900 dark:text-white">
            {branding.app_name}
          </p>
          <p className="truncate text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
            {branding.app_subtitle}
          </p>
        </div>
      </div>

      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto pr-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "text-white shadow-md"
                  : "text-slate-700 hover:bg-white/70 dark:text-slate-200 dark:hover:bg-white/10"
              }`}
              style={
                active
                  ? {
                      background: `linear-gradient(135deg, ${branding.primary_color} 0%, color-mix(in srgb, ${branding.primary_color} 78%, #000) 100%)`,
                    }
                  : undefined
              }
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge > 0 && (
                <span
                  className="inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold"
                  style={{
                    backgroundColor: active ? branding.accent_color : "#dc2626",
                    color: active ? "#2b1a00" : "#ffffff",
                  }}
                >
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 rounded-2xl border border-rose-200/70 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5">
        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{user.nama}</p>
        <p
          className="mt-0.5 truncate text-[11px] font-semibold"
          style={{ color: isDark ? branding.accent_color : branding.primary_color }}
        >
          {formatAmanahBadge(user)}
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPwMsg(null);
              setPwModalOpen(true);
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50/80 px-2 py-2 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Password
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/80 px-2 py-2 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:p-4">
        <div className="glass-panel flex h-full flex-col p-3.5">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[84vw] flex-col p-3">
            <div className="glass-panel relative flex h-full flex-col p-4">
              <button
                onClick={() => setDrawerOpen(false)}
                className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-white/60 dark:text-slate-300"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebarContent}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-30 p-3 pb-0 sm:p-4 sm:pb-0">
          <div className="glass-card flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-rose-200/80 bg-white/70 p-2 text-slate-700 lg:hidden dark:border-white/10 dark:bg-white/10 dark:text-slate-100"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs text-slate-600 dark:text-slate-300">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="hidden rounded-full px-3 py-1 text-[11px] font-bold sm:inline-flex"
                style={{
                  backgroundColor: isDark ? "rgba(241,183,14,0.16)" : "rgba(126,15,38,0.09)",
                  color: isDark ? branding.accent_color : branding.primary_color,
                  border: `1px solid ${isDark ? "rgba(241,183,14,0.35)" : "rgba(126,15,38,0.22)"}`,
                }}
              >
                {formatAmanahBadge(user)}
              </span>
              <button
                onClick={toggleTheme}
                className="rounded-xl border border-rose-200/80 bg-white/75 p-2 text-slate-700 transition hover:bg-white dark:border-white/15 dark:bg-white/10 dark:text-amber-300 dark:hover:bg-white/15"
                title={isDark ? "Ubah ke Light Glass" : "Ubah ke Dark Glass"}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-5">{children}</main>

        <footer className="no-print px-4 pb-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
          {branding.footer_text}
        </footer>
      </div>

      {/* Modal Ganti Password Sendiri */}
      {pwModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Ganti Password Akun
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
              </div>
              <button
                onClick={() => setPwModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Password Lama
                </label>
                <input
                  type="password"
                  className="glass-input"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Password Baru (min. 6 karakter)
                </label>
                <input
                  type="password"
                  className="glass-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  className="glass-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              {pwMsg && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    pwMsg.type === "ok"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                      : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
                  }`}
                >
                  {pwMsg.text}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="glass-btn-secondary"
                >
                  Tutup
                </button>
                <button type="submit" disabled={pwSaving} className="glass-btn-primary">
                  {pwSaving ? "Menyimpan..." : "Simpan Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
