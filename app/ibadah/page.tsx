"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, CheckCircle2, GraduationCap, Moon, Trash2, XCircle } from "lucide-react";
import AppShell from "@/components/AppShell";
import { WAKTU_SHOLAT_OPTIONS } from "@/lib/checklist";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface IbadahRecord {
  id: number;
  musyrif_id: number;
  nama_musyrif: string;
  angkatan_binaan: number | null;
  tanggal: string;
  jenis: string;
  waktu_sholat: string;
  sholat_berjamaah: boolean;
  persiapan_sekolah: boolean;
  santri_masbuk: string;
  santri_madol: string;
  santri_sakit: string;
  santri_telat: string;
  santri_bermasalah: string;
  catatan: string;
}

export default function IbadahPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [records, setRecords] = useState<IbadahRecord[]>([]);
  const [tab, setTab] = useState<"sholat" | "sekolah">("sholat");
  const [tanggal, setTanggal] = useState(getTodayWIB());

  // State Pendampingan Sholat
  const [waktuSholat, setWaktuSholat] = useState<string>("Subuh");
  const [sholatTerkawal, setSholatTerkawal] = useState(true);
  const [santriMasbuk, setSantriMasbuk] = useState("");
  const [santriMadol, setSantriMadol] = useState("");
  const [catatanSholat, setCatatanSholat] = useState("");

  // State Berangkat Sekolah
  const [sekolahLancar, setSekolahLancar] = useState(true);
  const [santriSakit, setSantriSakit] = useState("");
  const [santriTelat, setSantriTelat] = useState("");
  const [catatanSekolah, setCatatanSekolah] = useState("");

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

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
  const filteredRecords = records.filter((r) => {
    if (tab === "sholat") return r.jenis === "sholat" || r.jenis === "gabungan";
    return r.jenis === "sekolah" || r.jenis === "gabungan";
  });

  async function handleSubmitSholat(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/ibadah", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenis: "sholat",
          tanggal,
          waktu_sholat: waktuSholat,
          sholat_berjamaah: sholatTerkawal,
          santri_masbuk: santriMasbuk,
          santri_madol: santriMadol,
          catatan: catatanSholat,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan sholat.");
        return;
      }
      setMsg(`Pendampingan Sholat ${waktuSholat} berhasil dicatat.`);
      setSantriMasbuk("");
      setSantriMadol("");
      setCatatanSholat("");
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitSekolah(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/ibadah", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenis: "sekolah",
          tanggal,
          persiapan_sekolah: sekolahLancar,
          santri_sakit: santriSakit,
          santri_telat: santriTelat,
          catatan: catatanSekolah,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan berangkat sekolah.");
        return;
      }
      setMsg("Laporan Berangkat Sekolah berhasil dicatat.");
      setSantriSakit("");
      setSantriTelat("");
      setCatatanSekolah("");
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Hapus catatan ini?")) return;
    await fetch(`/api/ibadah?id=${id}`, { method: "DELETE" });
    loadData();
  }

  return (
    <AppShell
      title="Ibadah & Sekolah"
      subtitle="Dipisah menjadi Pendampingan Sholat & Berangkat Sekolah (Belajar Malam disembunyikan sementara)"
    >
      {/* Switch Tabs */}
      <div className="mb-4 inline-flex rounded-2xl border border-slate-200/80 bg-white/70 p-1 shadow-sm dark:border-white/10 dark:bg-white/5">
        <button
          type="button"
          onClick={() => { setTab("sholat"); setMsg(""); setErr(""); }}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "sholat"
              ? "bg-[#7e0f26] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          }`}
        >
          <Moon className="h-4 w-4" />
          Pendampingan Sholat
        </button>
        <button
          type="button"
          onClick={() => { setTab("sekolah"); setMsg(""); setErr(""); }}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "sekolah"
              ? "bg-[#7e0f26] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          Berangkat Sekolah
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && tab === "sholat" && (
          <form onSubmit={handleSubmitSholat} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5 text-teal-500" />
              <h2 className="text-base font-bold">Lapor Pendampingan Sholat</h2>
            </div>

            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
            {err && <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{err}</p>}

            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="glass-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">Pilih Waktu Sholat</label>
              <div className="grid grid-cols-3 gap-1.5">
                {WAKTU_SHOLAT_OPTIONS.map((w) => {
                  const active = waktuSholat === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWaktuSholat(w)}
                      className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                        active
                          ? "border-[#7e0f26] bg-[#7e0f26] text-white shadow-sm"
                          : "border-slate-200 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <input
                type="checkbox"
                checked={sholatTerkawal}
                onChange={(e) => setSholatTerkawal(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                Sholat berjamaah terkawal
              </span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold">Santri Masbuk (Opsional)</label>
              <input
                type="text"
                value={santriMasbuk}
                onChange={(e) => setSantriMasbuk(e.target.value)}
                placeholder="Nama santri yang masbuk (pisahkan koma)"
                className="glass-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Santri Madol / Tidak Berjamaah (Opsional)</label>
              <input
                type="text"
                value={santriMadol}
                onChange={(e) => setSantriMadol(e.target.value)}
                placeholder="Nama santri madol atau tidak berjamaah"
                className="glass-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Catatan Tambahan (Opsional)</label>
              <textarea
                rows={2}
                value={catatanSholat}
                onChange={(e) => setCatatanSholat(e.target.value)}
                className="glass-input text-xs"
              />
            </div>

            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : `Simpan Sholat ${waktuSholat}`}
            </button>
          </form>
        )}

        {canInput && tab === "sekolah" && (
          <form onSubmit={handleSubmitSekolah} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-sky-500" />
              <h2 className="text-base font-bold">Lapor Berangkat Sekolah</h2>
            </div>

            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
            {err && <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{err}</p>}

            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="glass-input text-xs"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <input
                type="checkbox"
                checked={sekolahLancar}
                onChange={(e) => setSekolahLancar(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                Persiapan berangkat sekolah lancar
              </span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold">Santri Sakit (Opsional)</label>
              <input
                type="text"
                value={santriSakit}
                onChange={(e) => setSantriSakit(e.target.value)}
                placeholder="Nama santri yang sakit / izin tidak berangkat"
                className="glass-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Santri Telat (Opsional)</label>
              <input
                type="text"
                value={santriTelat}
                onChange={(e) => setSantriTelat(e.target.value)}
                placeholder="Nama santri yang terlambat berangkat"
                className="glass-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Catatan Tambahan (Opsional)</label>
              <textarea
                rows={2}
                value={catatanSekolah}
                onChange={(e) => setCatatanSekolah(e.target.value)}
                className="glass-input text-xs"
              />
            </div>

            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Laporan Sekolah"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">
            {tab === "sholat" ? "Rekap Pendampingan Sholat" : "Rekap Berangkat Sekolah"}
          </h2>
          <div className="mt-4 space-y-3">
            {filteredRecords.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Belum ada laporan {tab === "sholat" ? "pendampingan sholat" : "berangkat sekolah"} masuk.
              </p>
            ) : (
              filteredRecords.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold">{r.nama_musyrif}</p>
                        {tab === "sholat" && r.waktu_sholat && (
                          <span className="rounded-full bg-[#7e0f26]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#7e0f26] dark:bg-amber-400/15 dark:text-amber-300">
                            {r.waktu_sholat}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">{formatTanggalIndo(r.tanggal)}</span>
                    </div>
                    {user && (user.id === r.musyrif_id || hasRole(user, "master_developer", "wks_pembinaan")) && (
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title="Hapus"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {tab === "sholat" ? (
                    <div className="mt-2 space-y-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.sholat_berjamaah
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {r.sholat_berjamaah ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {r.sholat_berjamaah ? "Berjamaah terkawal" : "Belum terkawal penuh"}
                      </span>
                      {r.santri_masbuk && (
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                          Santri Masbuk: {r.santri_masbuk}
                        </p>
                      )}
                      {r.santri_madol && (
                        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                          Madol / Tidak Berjamaah: {r.santri_madol}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.persiapan_sekolah
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {r.persiapan_sekolah ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {r.persiapan_sekolah ? "Berangkat sekolah lancar" : "Ada kendala persiapan"}
                      </span>
                      {r.santri_sakit && (
                        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                          Santri Sakit: {r.santri_sakit}
                        </p>
                      )}
                      {r.santri_telat && (
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                          Santri Telat: {r.santri_telat}
                        </p>
                      )}
                    </div>
                  )}

                  {r.catatan && <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{r.catatan}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
