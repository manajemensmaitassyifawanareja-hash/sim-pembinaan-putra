"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  HeartPulse,
  ShieldAlert,
  Camera,
  Users,
  FileText,
  ArrowRight,
  CalendarDays,
  Package,
  Shirt,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import DashboardBarChart from "@/components/DashboardBarChart";
import {
  canAccessAdmin,
  canMonitorMusyrif,
  canViewAllAngkatan,
  formatTanggalIndo,
  getTodayWIB,
  hasRole,
  type SessionUser,
} from "@/lib/roles";

interface MatriksRow {
  id: number;
  nama: string;
  angkatan: number | null;
  daftar_kamar: string;
  is_pj_juga: boolean;
  done_5r: boolean;
  done_visit: boolean;
  done_ibadah: boolean;
  done_f2f: boolean;
  done_ortu: boolean;
  skor_persen: number;
}

interface Rekap5rBulananRow {
  kamar_id: number;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  hari_lapor: number;
  days_in_month: number;
  persen: number;
}

interface GaleriItem {
  id: number;
  foto_url: string;
  catatan: string;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
}

interface SakitItem {
  id: number;
  nama_santri: string;
  nama_kamar: string;
  angkatan: number;
  status_penanganan: string;
  keluhan: string;
}

interface DashboardData {
  tanggal: string;
  month?: string;
  ringkasan: {
    total_musyrif: number;
    lengkap_100: number;
    lapor_5r: number;
    lapor_f2f: number;
    lapor_ortu: number;
    santri_sakit_aktif: number;
    catatan_sensitif_hari_ini: number | null;
    sop_disetujui: number;
    sop_dibaca_saya: number;
    paket_menunggu?: number;
    laundry_open?: number;
  };
  matriks: MatriksRow[];
  rekap_5r_bulanan?: Rekap5rBulananRow[];
  tugas_saya: {
    done_5r: boolean;
    done_visit: boolean;
    done_ibadah: boolean;
    done_f2f: boolean;
    done_ortu: boolean;
  } | null;
  santri_sakit: SakitItem[];
  galeri_5r: GaleriItem[];
}

function StatusPill({ done }: { done: boolean }) {
  return done ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" /> Sudah
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
      <XCircle className="h-3.5 w-3.5" /> Belum
    </span>
  );
}

export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [filterAngkatan, setFilterAngkatan] = useState("");
  const [mode, setMode] = useState<"pj" | "tugas">("pj");

  const loadDashboard = useCallback(async (tgl: string, ang: string) => {
    const qs = new URLSearchParams({ tanggal: tgl });
    if (ang) qs.set("angkatan", ang);
    const [meRes, dRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch(`/api/dashboard?${qs.toString()}`, { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const dJ = await dRes.json();
    if (meJ?.user) {
      setUser(meJ.user);
      const isBoth = hasRole(meJ.user, "musyrif") && hasRole(meJ.user, "pj_angkatan");
      if (!isBoth && hasRole(meJ.user, "musyrif") && !canMonitorMusyrif(meJ.user) && !canViewAllAngkatan(meJ.user)) {
        setMode("tugas");
      }
    }
    if (dJ?.ringkasan) setData(dJ);
  }, []);

  useEffect(() => {
    loadDashboard(tanggal, filterAngkatan);
  }, [tanggal, filterAngkatan, loadDashboard]);

  const isDualMode = user ? hasRole(user, "musyrif") && hasRole(user, "pj_angkatan") : false;
  const isAllScope = user ? canViewAllAngkatan(user) : false;

  return (
    <AppShell
      title="Dashboard Pembinaan"
      subtitle={`Monitoring harian & ringkasan kepatuhan 5R bulanan — ${formatTanggalIndo(tanggal)}`}
    >
      <div className="space-y-4">
        {/* Filter Bar & Dual-Mode Switch */}
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <input
                type="date"
                className="glass-input w-auto py-1.5 text-xs"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
              />
            </div>
            {isAllScope && (
              <select
                className="glass-input w-auto py-1.5 text-xs"
                value={filterAngkatan}
                onChange={(e) => setFilterAngkatan(e.target.value)}
              >
                <option value="">Semua Angkatan</option>
                <option value="10">Kelas 10</option>
                <option value="11">Kelas 11</option>
                <option value="12">Kelas 12</option>
              </select>
            )}
          </div>

          {isDualMode && (
            <div className="inline-flex rounded-xl border border-rose-200/70 bg-white/70 p-1 dark:border-white/15 dark:bg-white/5">
              <button
                type="button"
                onClick={() => setMode("pj")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  mode === "pj" ? "bg-[var(--brand-primary)] text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Pantauan PJ
              </button>
              <button
                type="button"
                onClick={() => setMode("tugas")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  mode === "tugas" ? "bg-[var(--brand-primary)] text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Tugas Saya
              </button>
            </div>
          )}
        </div>

        {/* KPI Cards */}
        {data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="glass-card p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Musyrif Lengkap</span>
                <Users className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">{data.ringkasan.lengkap_100}/{data.ringkasan.total_musyrif}</p>
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Lapor 5R Hari Ini</span>
                <Camera className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">{data.ringkasan.lapor_5r}</p>
            </div>

            <Link href="/kesehatan" className="glass-card block p-4 hover:border-rose-300">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Santri Sakit Aktif</span>
                <HeartPulse className="h-4 w-4 text-rose-500" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-rose-600 dark:text-rose-300">{data.ringkasan.santri_sakit_aktif}</p>
            </Link>

            <Link href="/paket" className="glass-card block p-4 hover:border-amber-300">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Paket Menunggu</span>
                <Package className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-300">{data.ringkasan.paket_menunggu ?? 0}</p>
            </Link>

            <Link href="/laundry" className="glass-card block p-4 hover:border-rose-300">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Laundry Terbuka</span>
                <Shirt className="h-4 w-4 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">{data.ringkasan.laundry_open ?? 0}</p>
            </Link>

            <Link href="/sop" className="glass-card block p-4 hover:border-sky-300">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>SOP Dibaca</span>
                <FileText className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 text-2xl font-extrabold">{data.ringkasan.sop_dibaca_saya}/{data.ringkasan.sop_disetujui}</p>
            </Link>
          </div>
        )}

        {/* Alert 1H1S Sensitif (hanya WKS / PJ Angkatan / Master Dev) */}
        {data && data.ringkasan.catatan_sensitif_hari_ini !== null && data.ringkasan.catatan_sensitif_hari_ini > 0 && (
          <Link
            href="/face-to-face"
            className="glass-card flex items-center justify-between gap-3 border-amber-300 bg-amber-50/80 p-3.5 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShieldAlert className="h-4 w-4" />
              Ada {data.ringkasan.catatan_sensitif_hari_ini} catatan 1H1S sensitif hari ini yang memerlukan perhatian pembinaan.
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        )}

        {/* Mode Tugas Saya */}
        {mode === "tugas" && data?.tugas_saya && (
          <section className="glass-card p-5">
            <h2 className="text-base font-extrabold">Checklist Tugas Harian Saya</h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: "Pendampingan 5R", done: data.tugas_saya.done_5r, href: "/5r" },
                { label: "Room Visit", done: data.tugas_saya.done_visit, href: "/room-visit" },
                { label: "Ibadah & Sekolah", done: data.tugas_saya.done_ibadah, href: "/ibadah" },
                { label: "1H1S (F2F)", done: data.tugas_saya.done_f2f, href: "/face-to-face" },
                { label: "Komunikasi Ortu", done: data.tugas_saya.done_ortu, href: "/ortu" },
              ].map((t) => (
                <Link key={t.href} href={t.href} className="rounded-2xl border border-rose-200/70 bg-white/70 p-3.5 hover:bg-white dark:border-white/10 dark:bg-white/5">
                  <p className="text-xs font-bold">{t.label}</p>
                  <div className="mt-2"><StatusPill done={t.done} /></div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Mode Pantauan PJ / WKS / Admin */}
        {mode === "pj" && data && (
          <section className="glass-card overflow-hidden p-0">
            <div className="border-b border-rose-100/80 px-4 py-3 dark:border-white/10">
              <h2 className="text-base font-extrabold">Matriks Pelaporan Harian Musyrif</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--brand-primary)] text-[11px] uppercase text-white">
                  <tr>
                    <th className="px-4 py-2.5">Musyrif &amp; Kamar</th>
                    <th className="px-3 py-2.5">5R</th>
                    <th className="px-3 py-2.5">Visit</th>
                    <th className="px-3 py-2.5">Ibadah</th>
                    <th className="px-3 py-2.5">1H1S</th>
                    <th className="px-3 py-2.5">Ortu</th>
                    <th className="px-4 py-2.5 text-right">Skor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100/70 dark:divide-white/10">
                  {data.matriks.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-bold">{m.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          Kamar: {m.daftar_kamar} {m.angkatan ? `· Kls ${m.angkatan}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2.5"><StatusPill done={m.done_5r} /></td>
                      <td className="px-3 py-2.5"><StatusPill done={m.done_visit} /></td>
                      <td className="px-3 py-2.5"><StatusPill done={m.done_ibadah} /></td>
                      <td className="px-3 py-2.5"><StatusPill done={m.done_f2f} /></td>
                      <td className="px-3 py-2.5"><StatusPill done={m.done_ortu} /></td>
                      <td className="px-4 py-2.5 text-right font-extrabold">{m.skor_persen}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Ringkasan Kepatuhan 5R Bulanan */}
        {data?.rekap_5r_bulanan && data.rekap_5r_bulanan.length > 0 && (
          <section className="glass-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold">Ringkasan Kepatuhan 5R Bulanan ({data.month})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Total hari melapor 5R per kamar bulan ini.
                </p>
              </div>
              {user && canAccessAdmin(user) && (
                <Link href="/admin" className="glass-btn-secondary px-3 py-1.5 text-xs">
                  Buka Matriks 31 Hari &amp; PDF
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {data.rekap_5r_bulanan.slice(0, 12).map((row) => (
                <div key={row.kamar_id} className="rounded-xl border border-rose-200/70 bg-white/70 p-3 dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold">Kamar {row.nama_kamar}</span>
                    <span className="font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">
                      {row.persen}%
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-500">{row.nama_musyrif}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-100 dark:bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, row.persen)}%`,
                        backgroundColor: row.persen >= 80 ? "#059669" : row.persen >= 50 ? "#d97706" : "#be123c",
                      }}
                    />
                  </div>
                  <p className="mt-1 text-[10.5px] text-slate-500">
                    {row.hari_lapor}/{row.days_in_month} hari
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Galeri Foto 5R Hari Ini */}
        {data && data.galeri_5r.length > 0 && (
          <section className="glass-card p-4">
            <h2 className="text-base font-extrabold">Galeri Foto 5R Hari Ini</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.galeri_5r.map((g) => (
                <div key={g.id} className="overflow-hidden rounded-2xl border border-rose-200/70 bg-white/75 dark:border-white/10 dark:bg-white/5">
                  {g.foto_url ? (
                    <img src={g.foto_url} alt={g.nama_kamar} className="h-44 w-full object-cover" />
                  ) : (
                    <div className="flex h-44 items-center justify-center bg-slate-100 text-xs text-slate-400 dark:bg-white/5">
                      Tanpa Foto
                    </div>
                  )}
                  <div className="p-3">
                    <p className="text-xs font-extrabold">Kamar {g.nama_kamar} · Kls {g.angkatan}</p>
                    <p className="text-[11px] text-slate-500">{g.nama_musyrif}</p>
                    {g.catatan && <p className="mt-1 text-[11px]">{g.catatan}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
        <DashboardBarChart />
      </div>
    </AppShell>
  );
}
