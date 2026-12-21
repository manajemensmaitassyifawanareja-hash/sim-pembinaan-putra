"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, CheckCircle2, XCircle } from "lucide-react";
import AppShell from "@/components/AppShell";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface IbadahRecord {
  id: number;
  nama_musyrif: string;
  angkatan_binaan: number | null;
  tanggal: string;
  sholat_berjamaah: boolean;
  belajar_malam: boolean;
  persiapan_sekolah: boolean;
  santri_bermasalah: string;
  catatan: string;
}

export default function IbadahPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [records, setRecords] = useState<IbadahRecord[]>([]);
  const [sholat, setSholat] = useState(true);
  const [belajar, setBelajar] = useState(true);
  const [sekolah, setSekolah] = useState(true);
  const [bermasalah, setBermasalah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, recRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/ibadah", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const recJ = await recRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (recJ?.records) setRecords(recJ.records);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "master_developer") : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/ibadah", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tanggal: getTodayWIB(),
          sholat_berjamaah: sholat,
          belajar_malam: belajar,
          persiapan_sekolah: sekolah,
          santri_bermasalah: bermasalah,
          catatan,
        }),
      });
      if (res.ok) {
        setMsg("Pendampingan ibadah & sekolah berhasil dicatat.");
        setBermasalah("");
        setCatatan("");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Ibadah & Sekolah"
      subtitle="Ceklis pengawalan harian & exception reporting santri yang perlu perhatian"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5 text-teal-500" />
              <h2 className="text-base font-bold">Lapor Pendampingan Harian</h2>
            </div>
            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}

            {[
              { label: "Salat berjamaah terkawal", val: sholat, set: setSholat },
              { label: "Belajar malam terlaksana", val: belajar, set: setBelajar },
              { label: "Persiapan berangkat sekolah lancar", val: sekolah, set: setSekolah },
            ].map((item) => (
              <label key={item.label} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/75 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5">
                <input type="checkbox" checked={item.val} onChange={(e) => item.set(e.target.checked)} className="h-4 w-4 accent-teal-600" />
                <span className="text-sm font-medium">{item.label}</span>
              </label>
            ))}

            <div>
              <label className="mb-1 block text-xs font-semibold">Santri Absen / Bermasalah (Opsional)</label>
              <input
                type="text"
                value={bermasalah}
                onChange={(e) => setBermasalah(e.target.value)}
                placeholder="Tulis nama santri yang terlambat/absen saja"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Catatan Tambahan</label>
              <textarea rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="glass-input" />
            </div>
            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Laporan"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Rekap Pengawalan Ibadah &amp; Sekolah</h2>
          <div className="mt-4 space-y-3">
            {records.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada laporan masuk.</p>
            ) : (
              records.map((r) => (
                <div key={r.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{r.nama_musyrif}</p>
                    <span className="text-[11px] text-slate-500">{formatTanggalIndo(r.tanggal)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                    {[
                      { label: "Berjamaah", ok: r.sholat_berjamaah },
                      { label: "Belajar Malam", ok: r.belajar_malam },
                      { label: "Sekolah", ok: r.persiapan_sekolah },
                    ].map((b) => (
                      <span key={b.label} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${b.ok ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300"}`}>
                        {b.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {b.label}
                      </span>
                    ))}
                  </div>
                  {r.santri_bermasalah && (
                    <p className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      Perlu Perhatian: {r.santri_bermasalah}
                    </p>
                  )}
                  {r.catatan && <p className="mt-1 text-xs">{r.catatan}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
