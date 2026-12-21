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
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { canMonitorMusyrif, canViewAllAngkatan, formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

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
  };
  matriks: MatriksRow[];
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
  const [angkatan, setAngkatan] = useState("");
  const [mode, setMode] = useState<"monitor" | "musyrif">("monitor");
  const [loading, setLoading] = useState(true);
  const [previewFoto, setPreviewFoto] = useState<GaleriItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ tanggal });
      if (angkatan) params.set("angkatan", angkatan);
      const [meRes, dashRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" }),
      ]);
      const meJson = await meRes.json();
      const dashJson = await dashRes.json();
      if (meJson?.user) {
        setUser(meJson.user);
        const dual = hasRole(meJson.user, "musyrif") && hasRole(meJson.user, "pj_angkatan");
        if (!dual && hasRole(meJson.user, "musyrif") && !canMonitorMusyrif(meJson.user)) {
          setMode("musyrif");
        }
      }
      if (dashRes.ok) setData(dashJson);
    } finally {
      setLoading(false);
    }
  }, [tanggal, angkatan]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isDualRole = user ? hasRole(user, "musyrif") && hasRole(user, "pj_angkatan") : false;
  const showMonitorView = user
    ? (canMonitorMusyrif(user) || canViewAllAngkatan(user)) && (!isDualRole || mode === "monitor")
    : false;

  return (
    <AppShell
      title="Dashboard Monitoring"
      subtitle={`Rekap kepatuhan kinerja musyrif • ${formatTanggalIndo(tanggal)}`}
    >
      <div className="space-y-4">
        {/* Kontrol Tanggal, Angkatan & Switch Mode Ganda */}
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-white/80 bg-white/70 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-white/5">
              <CalendarDays className="h-4 w-4 text-sky-500" />
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="bg-transparent font-medium outline-none"
              />
            </div>

            {user && canViewAllAngkatan(user) && (
              <select
                value={angkatan}
                onChange={(e) => setAngkatan(e.target.value)}
                className="glass-input w-auto py-1.5 text-xs font-medium"
              >
                <option value="">Semua Angkatan (10–12)</option>
                <option value="10">Kelas 10</option>
                <option value="11">Kelas 11</option>
                <option value="12">Kelas 12</option>
              </select>
            )}
          </div>

          {isDualRole && (
            <div className="inline-flex rounded-xl border border-white/80 bg-white/60 p-1 text-xs font-semibold dark:border-white/10 dark:bg-white/5">
              <button
                onClick={() => setMode("monitor")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  mode === "monitor"
                    ? "bg-sky-500 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Pantauan Angkatan (PJ)
              </button>
              <button
                onClick={() => setMode("musyrif")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  mode === "musyrif"
                    ? "bg-indigo-500 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Tugas Harian Saya (Musyrif)
              </button>
            </div>
          )}
        </div>

        {loading || !data ? (
          <div className="glass-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat data pemantauan...
          </div>
        ) : (
          <>
            {/* Kartu Statistik */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-sky-600 dark:text-sky-300">
                  <span className="text-xs font-semibold">Laporan Lengkap</span>
                  <Users className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold">
                  {data.ringkasan.lengkap_100}
                  <span className="text-sm font-medium text-slate-500">
                    {" "}
                    / {data.ringkasan.total_musyrif}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Musyrif 100% lapor hari ini
                </p>
              </div>

              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-300">
                  <span className="text-xs font-semibold">5R Terlapor</span>
                  <Camera className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold">
                  {data.ringkasan.lapor_5r}
                  <span className="text-sm font-medium text-slate-500">
                    {" "}
                    / {data.ringkasan.total_musyrif}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Kamar bersih + foto bukti
                </p>
              </div>

              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-rose-600 dark:text-rose-300">
                  <span className="text-xs font-semibold">Santri Sakit Aktif</span>
                  <HeartPulse className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold">{data.ringkasan.santri_sakit_aktif}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Belum berstatus sembuh
                </p>
              </div>

              {data.ringkasan.catatan_sensitif_hari_ini !== null ? (
                <div className="glass-card p-4">
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-300">
                    <span className="text-xs font-semibold">1H1S Sensitif</span>
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold">
                    {data.ringkasan.catatan_sensitif_hari_ini}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Perlu perhatian WKS / PJ
                  </p>
                </div>
              ) : (
                <div className="glass-card p-4">
                  <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-300">
                    <span className="text-xs font-semibold">SOP Dibaca</span>
                    <FileText className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold">
                    {data.ringkasan.sop_dibaca_saya}
                    <span className="text-sm font-medium text-slate-500">
                      {" "}
                      / {data.ringkasan.sop_disetujui}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Konfirmasi SOP Anda
                  </p>
                </div>
              )}
            </div>

            {/* Mode Tugas Harian Musyrif */}
            {data.tugas_saya && !showMonitorView && (
              <div className="glass-card p-4 sm:p-5">
                <h2 className="text-base font-bold">Checklist Tugas Harian Saya</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Klik menu untuk langsung mengisi laporan cepat hari ini.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    { label: "Pendampingan 5R (Ceklis + Foto)", done: data.tugas_saya.done_5r, href: "/5r" },
                    { label: "Room Visit Kamar", done: data.tugas_saya.done_visit, href: "/room-visit" },
                    { label: "Ibadah & Sekolah", done: data.tugas_saya.done_ibadah, href: "/ibadah" },
                    { label: "Face to Face (1 Hari 1 Santri)", done: data.tugas_saya.done_f2f, href: "/face-to-face" },
                    { label: "Komunikasi Ortu (1 Hari 1 Ortu)", done: data.tugas_saya.done_ortu, href: "/ortu" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex items-center justify-between rounded-2xl border border-white/80 bg-white/60 p-3.5 transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
                    >
                      <div>
                        <p className="text-sm font-semibold">{item.label}</p>
                        <div className="mt-1.5">
                          <StatusPill done={item.done} />
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Matriks Kepatuhan Musyrif untuk WKS / PJ Angkatan */}
            {showMonitorView && (
              <div className="glass-card overflow-hidden">
                <div className="border-b border-white/60 px-4 py-3.5 sm:px-5 dark:border-white/10">
                  <h2 className="text-base font-bold">Matriks Kepatuhan Harian Musyrif</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Status hijau menandakan laporan sudah dikirim hari ini.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="bg-slate-900/5 text-[11px] uppercase tracking-wide text-slate-600 dark:bg-white/5 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Musyrif / Kamar</th>
                        <th className="px-3 py-3 text-center">5R</th>
                        <th className="px-3 py-3 text-center">Room Visit</th>
                        <th className="px-3 py-3 text-center">Ibadah &amp; Sekolah</th>
                        <th className="px-3 py-3 text-center">1H1S</th>
                        <th className="px-3 py-3 text-center">1H1O</th>
                        <th className="px-4 py-3 text-right">Skor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/50 dark:divide-white/10">
                      {data.matriks.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                            Belum ada akun Musyrif yang terdaftar. Tambahkan melalui menu Master Data.
                          </td>
                        </tr>
                      ) : (
                        data.matriks.map((m) => (
                          <tr key={m.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {m.nama}
                                </span>
                                {m.is_pj_juga && (
                                  <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    +PJ
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Kls {m.angkatan ?? "-"} • {m.daftar_kamar}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-center"><StatusPill done={m.done_5r} /></td>
                            <td className="px-3 py-3 text-center"><StatusPill done={m.done_visit} /></td>
                            <td className="px-3 py-3 text-center"><StatusPill done={m.done_ibadah} /></td>
                            <td className="px-3 py-3 text-center"><StatusPill done={m.done_f2f} /></td>
                            <td className="px-3 py-3 text-center"><StatusPill done={m.done_ortu} /></td>
                            <td className="px-4 py-3 text-right font-bold">
                              <span
                                className={
                                  m.skor_persen === 100
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : m.skor_persen >= 60
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-rose-600 dark:text-rose-400"
                                }
                              >
                                {m.skor_persen}%
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Galeri Foto 5R & Santri Sakit */}
            <div className="grid gap-4 lg:grid-cols-3">
              {showMonitorView && (
                <div className="glass-card p-4 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold">Galeri Bukti Foto 5R</h2>
                    <Link href="/5r" className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-300">
                      Lihat semua
                    </Link>
                  </div>
                  {data.galeri_5r.length === 0 ? (
                    <p className="mt-6 text-center text-xs text-slate-500">
                      Belum ada foto 5R masuk pada tanggal ini.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {data.galeri_5r.map((g) => (
                        <button
                          key={g.id}
                          onClick={() => setPreviewFoto(g)}
                          className="group overflow-hidden rounded-2xl border border-white/70 bg-white/50 text-left transition hover:shadow-md dark:border-white/10 dark:bg-white/5"
                        >
                          <img
                            src={g.foto_url}
                            alt={g.nama_kamar}
                            className="h-28 w-full object-cover transition group-hover:scale-105"
                          />
                          <div className="p-2">
                            <p className="truncate text-xs font-semibold">{g.nama_kamar}</p>
                            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                              Kls {g.angkatan} • {g.nama_musyrif}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className={`glass-card p-4 ${showMonitorView ? "" : "lg:col-span-3"}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Santri Sakit Aktif</h2>
                  <Link href="/kesehatan" className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-300">
                    Kelola
                  </Link>
                </div>
                {data.santri_sakit.length === 0 ? (
                  <p className="mt-6 text-center text-xs text-slate-500">
                    Alhamdulillah, tidak ada santri sakit aktif.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {data.santri_sakit.slice(0, 6).map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-white/70 bg-white/55 p-3 dark:border-white/10 dark:bg-white/5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold">{s.nama_santri}</p>
                          <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            {s.status_penanganan.replaceAll("_", " ")}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {s.nama_kamar} (Kls {s.angkatan}) • {s.keluhan}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {previewFoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setPreviewFoto(null)}
        >
          <div className="glass-panel max-w-lg p-4" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewFoto.foto_url}
              alt={previewFoto.nama_kamar}
              className="max-h-[70vh] w-full rounded-2xl object-contain"
            />
            <div className="mt-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold">{previewFoto.nama_kamar} (Kls {previewFoto.angkatan})</p>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  {previewFoto.nama_musyrif} {previewFoto.catatan ? `• ${previewFoto.catatan}` : ""}
                </p>
              </div>
              <button onClick={() => setPreviewFoto(null)} className="glass-btn-secondary">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
