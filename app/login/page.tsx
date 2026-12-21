"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, KeyRound, LogIn, Sparkles } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "setup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nama, setNama] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal masuk.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Koneksi ke server bermasalah.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, email, password, setup_key: setupKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Aktivasi gagal.");
        return;
      }
      setSuccess("Akun Master Developer aktif! Mengarahkan ke dashboard...");
      setTimeout(() => {
        router.replace("/dashboard");
        router.refresh();
      }, 600);
    } catch {
      setError("Koneksi ke server bermasalah.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="glass-panel w-full max-w-md p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-500 to-emerald-500 text-white shadow-xl shadow-sky-500/25">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            SIM Pembinaan Putra
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Sistem Monitoring Kinerja Musyrif &amp; Pengasuhan Asrama
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 rounded-xl border border-white/70 bg-white/50 p-1 text-xs font-semibold dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError("");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              tab === "login"
                ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("setup");
              setError("");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              tab === "setup"
                ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Aktivasi Awal
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300/80 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            {error}
          </div>
        )}
        {success && (
          <div className="mt-4 rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
            {success}
          </div>
        )}

        {tab === "login" ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ustadz@sekolah.sch.id"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="glass-input"
              />
            </div>
            <button type="submit" disabled={loading} className="glass-btn-primary w-full">
              {loading ? "Memproses..." : "Masuk ke SIM Pembinaan"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSetup} className="mt-5 space-y-3.5">
            <div className="flex items-start gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 text-xs text-sky-800 dark:border-sky-400/20 dark:bg-sky-500/10 dark:text-sky-200">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Hanya digunakan 1 kali untuk mengaktifkan akun <b>Master Developer</b> memakai
                variabel <code>SETUP_KEY</code> yang Anda atur di Vercel.
              </span>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama Master Developer"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email-sekolah@gmail.com"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Password Baru (min. 6 karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Buat password kuat"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Kode SETUP_KEY
              </label>
              <input
                type="password"
                required
                value={setupKey}
                onChange={(e) => setSetupKey(e.target.value)}
                placeholder="Sesuai SETUP_KEY di Vercel"
                className="glass-input"
              />
            </div>
            <button type="submit" disabled={loading} className="glass-btn-primary w-full">
              {loading ? "Mengaktifkan..." : "Aktifkan Akun Master Developer"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
