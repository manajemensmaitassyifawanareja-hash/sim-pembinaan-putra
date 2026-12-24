"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, ShieldCheck } from "lucide-react";
import { useBrand } from "@/components/BrandProvider";
import { DEFAULT_LOGO_DATA_URI } from "@/lib/logo-asset";

export default function LoginPage() {
  const router = useRouter();
  const { branding } = useBrand();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Email atau password tidak sesuai.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="glass-panel w-full max-w-md p-7 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <img
            src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }}
            alt={branding.app_name}
            className="h-20 w-20 rounded-full object-contain shadow-lg"
          />
          <h1 className="mt-4 text-xl font-extrabold tracking-wide text-slate-900 dark:text-white">
            {branding.app_name}
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            {branding.app_subtitle}
          </p>
          <span
            className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: "rgba(241, 183, 14, 0.18)",
              color: "#7e0f26",
              border: "1px solid rgba(241, 183, 14, 0.45)",
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {branding.slogan}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Email Akun
            </label>
            <input
              type="email"
              className="glass-input"
              placeholder="ustadz@sekolah.sch.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Password
            </label>
            <input
              type="password"
              className="glass-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="glass-btn-primary w-full py-3">
            <LogIn className="h-4 w-4" />
            {loading ? "Memverifikasi..." : "Masuk ke Portal"}
          </button>
        </form>

        <p className="mt-6 text-center text-[11px] text-slate-500 dark:text-slate-400">
          {branding.footer_text}
        </p>
      </div>
    </main>
  );
}
