"use client";

import { useCallback, useEffect, useState } from "react";
import { HeartPulse } from "lucide-react";
import AppShell from "@/components/AppShell";
import { canHandleKesehatan, formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface KamarItem { id: number; nama_kamar: string; angkatan: number; }
interface SantriItem { id: number; nama: string; kamar_id: number | null; angkatan: number; riwayat_medis: string; }
interface SakitRecord {
  id: number;
  nama_kamar: string;
  nama_santri: string;
  angkatan: number;
  riwayat_medis: string;
  tanggal: string;
  keluhan: string;
  status_penanganan: string;
  tindakan_obat: string;
  nama_pelapor: string;
  nama_penangan: string;
}

export default function KesehatanPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [kamarList, setKamarList] = useState<KamarItem[]>([]);
  const [santriFiltered, setSantriFiltered] = useState<SantriItem[]>([]);
  const [records, setRecords] = useState<SakitRecord[]>([]);
  const [kamarId, setKamarId] = useState("");
  const [santriId, setSantriId] = useState("");
  const [keluhan, setKeluhan] = useState("");
  const [status, setStatus] = useState("rawat_uks");
  const [tindakan, setTindakan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, kRes, recRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/kamar", { cache: "no-store" }),
      fetch("/api/kesehatan", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const kJ = await kRes.json();
    const recJ = await recRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (kJ?.kamar) setKamarList(kJ.kamar);
    if (recJ?.records) setRecords(recJ.records);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Cascading dropdown: saat kamar berubah, ambil santri penghuni kamar tersebut
  useEffect(() => {
    setSantriId("");
    if (!kamarId) {
      setSantriFiltered([]);
      return;
    }
    fetch(`/api/master/santri?kamar_id=${kamarId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSantriFiltered(d?.santri ?? []));
  }, [kamarId]);

  const isUks = user ? canHandleKesehatan(user) : false;
  const canInput = user ? hasRole(user, "pj_uks", "musyrif", "pj_angkatan", "master_developer") : false;
  const selectedSantri = santriFiltered.find((s) => String(s.id) === santriId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/kesehatan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kamar_id: Number(kamarId),
          santri_id: Number(santriId),
          tanggal: getTodayWIB(),
          keluhan,
          status_penanganan: isUks ? status : "lapor_awal",
          tindakan_obat: isUks ? tindakan : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan data sakit.");
        return;
      }
      setMsg("Catatan kesehatan berhasil disimpan.");
      setKeluhan("");
      setTindakan("");
      setSantriId("");
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStatus(id: number, nextStatus: string) {
    await fetch("/api/kesehatan", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status_penanganan: nextStatus }),
    });
    loadData();
  }

  return (
    <AppShell
      title="Kesehatan Murid (UKS)"
      subtitle="Pilih Kamar lalu pilih Santri secara berjenjang untuk pencatatan cepat"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-rose-500" />
              <h2 className="text-base font-bold">
                {isUks ? "Catat Santri Sakit (PJ UKS)" : "Lapor Awal Santri Sakit"}
              </h2>
            </div>

            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
            {err && <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{err}</p>}

            <div>
              <label className="mb-1 block text-xs font-semibold">1. Pilih Kamar</label>
              <select required value={kamarId} onChange={(e) => setKamarId(e.target.value)} className="glass-input">
                <option value="">-- Pilih Kamar --</option>
                {kamarList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kamar} (Kelas {k.angkatan})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">2. Pilih Santri</label>
              <select
                required
                disabled={!kamarId}
                value={santriId}
                onChange={(e) => setSantriId(e.target.value)}
                className="glass-input disabled:opacity-60"
              >
                <option value="">
                  {!kamarId
                    ? "Pilih kamar terlebih dahulu"
                    : santriFiltered.length === 0
                      ? "Belum ada santri di kamar ini"
                      : "-- Pilih Santri --"}
                </option>
                {santriFiltered.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} (Kelas {s.angkatan})
                  </option>
                ))}
              </select>
              {selectedSantri?.riwayat_medis && (
                <p className="mt-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  Riwayat Medis / Alergi: {selectedSantri.riwayat_medis}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Keluhan / Gejala</label>
              <input
                type="text"
                required
                value={keluhan}
                onChange={(e) => setKeluhan(e.target.value)}
                placeholder="Demam 38°C, pusing, sakit perut..."
                className="glass-input"
              />
            </div>

            {isUks && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Status Penanganan</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className="glass-input">
                    <option value="rawat_uks">Dirawat di UKS</option>
                    <option value="rawat_kamar">Istirahat di Kamar</option>
                    <option value="rujuk_rs">Dirujuk ke Klinik / RS</option>
                    <option value="sembuh">Sudah Sembuh</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tindakan / Obat</label>
                  <input
                    type="text"
                    value={tindakan}
                    onChange={(e) => setTindakan(e.target.value)}
                    placeholder="Paracetamol, kompres hangat, istirahat..."
                    className="glass-input"
                  />
                </div>
              </>
            )}

            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Data Kesehatan"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Daftar Santri Sakit &amp; Riwayat UKS</h2>
          <div className="mt-4 space-y-3">
            {records.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada catatan santri sakit.</p>
            ) : (
              records.map((r) => (
                <div key={r.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{r.nama_santri}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.nama_kamar} (Kls {r.angkatan}) • {formatTanggalIndo(r.tanggal)} • Pelapor: {r.nama_pelapor}
                      </p>
                    </div>
                    {isUks ? (
                      <select
                        value={r.status_penanganan}
                        onChange={(e) => handleUpdateStatus(r.id, e.target.value)}
                        className="glass-input w-auto py-1 text-[11px] font-semibold"
                      >
                        <option value="lapor_awal">Lapor Awal</option>
                        <option value="rawat_uks">Rawat UKS</option>
                        <option value="rawat_kamar">Rawat Kamar</option>
                        <option value="rujuk_rs">Rujuk Klinik/RS</option>
                        <option value="sembuh">Sembuh</option>
                      </select>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          r.status_penanganan === "sembuh"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {r.status_penanganan.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-medium">Keluhan: {r.keluhan}</p>
                  {r.tindakan_obat && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Tindakan: {r.tindakan_obat}</p>}
                  {r.riwayat_medis && <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Riwayat: {r.riwayat_medis}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
