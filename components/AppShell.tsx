"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  DoorOpen,
  BookOpenCheck,
  HeartPulse,
  MessageCircleHeart,
  PhoneCall,
  FileText,
  Database,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  ShieldCheck,
} from "lucide-react";
import {
  canAccessFaceToFace,
  canManageMaster,
  formatAmanahBadge,
  type SessionUser,
} from "@/lib/roles";

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export default function AppShell({ title, subtitle, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);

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

  const navItems = user
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
        { href: "/5r", label: "Pendampingan 5R", icon: Sparkles, show: true },
        { href: "/room-visit", label: "Room Visit", icon: DoorOpen, show: true },
        { href: "/ibadah", label: "Ibadah & Sekolah", icon: BookOpenCheck, show: true },
        { href: "/kesehatan", label: "Kesehatan Murid", icon: HeartPulse, show: true },
        {
          href: "/face-to-face",
          label: "Face to Face (1H1S)",
          icon: MessageCircleHeart,
          show: canAccessFaceToFace(user),
        },
        { href: "/ortu", label: "Komunikasi Ortu", icon: PhoneCall, show: true },
        { href: "/sop", label: "Berkas SOP", icon: FileText, show: true },
        { href: "/master", label: "Master Data", icon: Database, show: canManageMaster(user) },
      ].filter((item) => item.show)
    : [];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="glass-panel flex items-center gap-3 px-6 py-4 text-sm font-medium text-slate-700 dark:text-slate-200">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
          Memuat SIM Pembinaan Putra...
        </div>
      </div>
    );
  }

  if (!user) return null;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-3 py-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-500 to-emerald-500 text-white shadow-lg shadow-sky-500/25">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            SIM Pembinaan
          </p>
          <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Asrama Putra
          </p>
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto pr-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-gradient-to-r from-sky-500/90 to-indigo-500/90 text-white shadow-md shadow-sky-500/20"
                  : "text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 rounded-2xl border border-white/70 bg-white/55 p-3 dark:border-white/10 dark:bg-white/5">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.nama}</p>
        <p className="mt-0.5 truncate text-[11px] font-semibold text-sky-700 dark:text-sky-300">
          {formatAmanahBadge(user)}
        </p>
        <button
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:p-4">
        <div className="glass-panel flex h-full flex-col p-4">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[82vw] flex-col p-3">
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
        <header className="sticky top-0 z-30 p-3 pb-0 sm:p-4 sm:pb-0">
          <div className="glass-card flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-white/70 bg-white/60 p-2 text-slate-700 lg:hidden dark:border-white/10 dark:bg-white/10 dark:text-slate-100"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden rounded-full border border-sky-200/80 bg-sky-50/80 px-3 py-1 text-[11px] font-semibold text-sky-700 sm:inline-flex dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-200">
                {formatAmanahBadge(user)}
              </span>
              <button
                onClick={toggleTheme}
                className="rounded-xl border border-white/80 bg-white/65 p-2 text-slate-700 transition hover:bg-white dark:border-white/15 dark:bg-white/10 dark:text-amber-300 dark:hover:bg-white/15"
                title={isDark ? "Ubah ke Light Glass" : "Ubah ke Dark Glass"}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-5">{children}</main>
      </div>
    </div>
  );
}
