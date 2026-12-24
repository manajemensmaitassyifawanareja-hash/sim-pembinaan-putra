"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Sparkles, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import PhotoInput from "@/components/PhotoInput";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface KamarItem {
  id: number;
  nama_kamar: string;
  angkatan: number;
  musyrif_id: number | null;
}

interface Laporan5R {
  id: number;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  musyrif_id: number;
  tanggal: string;
  foto_url: string;
  catatan: string;
}

export default function LimaRPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [kamarList, setKamarList] = useState<KamarItem[]>([]);
  const [laporan, setLaporan] = useState<Laporan5R[]>([]);
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [kamarId, setKamarId] = useState("");
  const [sudah, setSudah] = useState(true);
  const [fotoUrl, setFotoUrl] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, kamarRes, lapRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/kamar", { cache: "no-store" }),
      fetch(`/api/5r?tanggal=${tanggal}`, { cache: "no-store" }),
    ]);
    const meJson = await meRes.json();
    const kamarJson = await kamarRes.json();
    const lapJson = await lapRes.json();
    if (meJson?.user) setUser(meJson.user);
    if (kamarJson?.kamar) {
      setKamarList(kamarJson.kamar);
      if (meJson?.user && !kamarId) {
        const own = kamarJson.kamar.find((k: KamarItem) => k.musyrif_id === meJson.user.id);
        if (own) setKamarId(String(own.id));
      }
    }
    if (lapJson?.laporan) setLaporan(lapJson.laporan);
  }, [tanggal, kamarId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "master_developer") : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/5r", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kamar_id: Number(kamarId),
          sudah_dibersihkan: sudah,
          foto_url: fotoUrl,
          catatan,
          tanggal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan 5R.");
        return;
      }
      setMsg("Laporan 5R berhasil dikirim ke WKS Pembinaan.");
      setFotoUrl("");
      setCatatan("");
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Hapus laporan 5R ini?")) return;
    await fetch(`/api/5r?id=${id}`, { method: "DELETE" });
    loadData();
  }

  return (
    <AppShell
      title="Pendampingan 5R"
      subtitle="Ringkas untuk Musyrif: ceklis kamar sudah dibersihkan & unggah foto bukti"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-4 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-500" />
              <h2 className="text-base font-bold">Lapor 5R Hari Ini</h2>
            </div>

            {msg && (
              <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {msg}
              </div>
            )}
            {err && (
              <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {err}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Pilih Kamar
              </label>
              <SearchableSelect
                required
                value={kamarId}
                onChange={setKamarId}
                placeholder="-- Cari & Pilih Kamar --"
                searchPlaceholder="Ketik nama kamar atau kelas..."
                options={kamarList.map((k) => ({
                  value: String(k.id),
                  label: `Kamar ${k.nama_kamar}`,
                  sublabel: `Kelas ${k.angkatan}`,
                  keywords: `${k.nama_kamar} kelas ${k.angkatan}`,
                }))}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-300/80 bg-emerald-50/70 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <input
                type="checkbox"
                checked={sudah}
                onChange={(e) => setSudah(e.target.checked)}
                className="h-5 w-5 rounded accent-emerald-600"
              />
              <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                Kamar sudah dibersihkan
              </span>
            </label>

            <PhotoInput
              label="Foto Bukti Kamar"
              value={fotoUrl}
              onChange={setFotoUrl}
              required
            />

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Catatan Singkat (Opsional)
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Misal: lemari rapi, lantai sudah dipel"
                className="glass-input"
              />
            </div>

            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Mengirim..." : "Kirim Laporan 5R"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Bukti Laporan 5R</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatTanggalIndo(tanggal)} • {laporan.length} foto masuk
              </p>
            </div>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="glass-input w-auto py-1.5 text-xs"
            />
          </div>

          {laporan.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Belum ada laporan 5R pada tanggal ini.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {laporan.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-white/75 bg-white/60 dark:border-white/10 dark:bg-white/5"
                >
                  <img
                    src={item.foto_url}
                    alt={item.nama_kamar}
                    className="h-44 w-full object-cover"
                  />
                  <div className="flex items-start justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        <p className="truncate text-sm font-bold">{item.nama_kamar}</p>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Kelas {item.angkatan} • {item.nama_musyrif}
                      </p>
                      {item.catatan && <p className="mt-1 text-xs">{item.catatan}</p>}
                    </div>
                    {user && (user.id === item.musyrif_id || hasRole(user, "master_developer", "wks_pembinaan")) && (
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title="Hapus"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
