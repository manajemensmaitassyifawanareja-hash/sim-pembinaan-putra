"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { HeartPulse, Pencil, Search } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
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

  // Search & Filters
  const [q, setQ] = useState("");
  const [fAngkatan, setFAngkatan] = useState("");
  const [fKamar, setFKamar] = useState("");
  const [fStatus, setFStatus] = useState("");

  // Inline Edit Tindakan / Obat (khusus PJ UKS & Master Dev)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTindakan, setEditTindakan] = useState("");
  const [editStatus, setEditStatus] = useState("rawat_uks");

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

  async function handleUpdateStatus(id: number, nextStatus: string, nextTindakan?: string) {
    await fetch("/api/kesehatan", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        status_penanganan: nextStatus,
        ...(nextTindakan !== undefined ? { tindakan_obat: nextTindakan } : {}),
      }),
    });
    setEditingId(null);
    loadData();
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return records.filter((r) => {
      if (fAngkatan && String(r.angkatan) !== fAngkatan) return false;
      if (fKamar && r.nama_kamar !== fKamar) return false;
      if (fStatus && r.status_penanganan !== fStatus) return false;
      if (term) {
        const hay = `${r.nama_santri} ${r.nama_kamar} ${r.keluhan} ${r.tindakan_obat} ${r.riwayat_medis}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [records, q, fAngkatan, fKamar, fStatus]);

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

            <div>
              <label className="mb-1 block text-xs font-semibold">2. Pilih Santri</label>
              <SearchableSelect
                required
                value={santriId}
                onChange={setSantriId}
                placeholder={!kamarId ? "Pilih kamar terlebih dahulu" : "-- Cari & Pilih Santri --"}
                searchPlaceholder="Ketik nama santri..."
                emptyText={!kamarId ? "Pilih kamar terlebih dahulu" : "Belum ada santri di kamar ini"}
                options={santriFiltered.map((s) => ({
                  value: String(s.id),
                  label: s.nama,
                  sublabel: s.riwayat_medis ? `Catatan: ${s.riwayat_medis}` : undefined,
                  keywords: `${s.nama} ${s.riwayat_medis || ""}`,
                }))}
              />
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

          {/* Search & Filter */}
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input className="glass-input pl-9 text-xs" placeholder="Cari santri / keluhan..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="glass-input text-xs" value={fAngkatan} onChange={(e) => setFAngkatan(e.target.value)}>
              <option value="">Semua Angkatan</option>
              <option value="10">Kelas 10</option>
              <option value="11">Kelas 11</option>
              <option value="12">Kelas 12</option>
            </select>
            <select className="glass-input text-xs" value={fKamar} onChange={(e) => setFKamar(e.target.value)}>
              <option value="">Semua Kamar</option>
              {kamarList.map((k) => <option key={k.id} value={k.nama_kamar}>{k.nama_kamar}</option>)}
            </select>
            <select className="glass-input text-xs" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">Semua Status</option>
              <option value="lapor_awal">Lapor Awal</option>
              <option value="rawat_uks">Rawat UKS</option>
              <option value="rawat_kamar">Rawat Kamar</option>
              <option value="rujuk_rs">Rujuk Klinik/RS</option>
              <option value="sembuh">Sembuh</option>
            </select>
          </div>

          <div className="mt-4 space-y-3">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada catatan santri sakit sesuai filter.</p>
            ) : (
              filtered.map((r) => {
                const isEditing = editingId === r.id;
                return (
                  <div key={r.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{r.nama_santri}</p>
                        <p className="text-[11px] text-slate-500">
                          {r.nama_kamar} (Kls {r.angkatan}) • {formatTanggalIndo(r.tanggal)} • Pelapor: {r.nama_pelapor}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isUks ? (
                          <>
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
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(isEditing ? null : r.id);
                                setEditStatus(r.status_penanganan);
                                setEditTindakan(r.tindakan_obat || "");
                              }}
                              className="glass-btn-secondary px-2 py-1 text-[11px]"
                              title="Edit Tindakan / Obat"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Obat
                            </button>
                          </>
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
                    </div>
                    <p className="mt-2 text-xs font-medium">Keluhan: {r.keluhan}</p>
                    {!isEditing && r.tindakan_obat && (
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Tindakan / Obat: {r.tindakan_obat}</p>
                    )}
                    {r.riwayat_medis && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Riwayat: {r.riwayat_medis}</p>
                    )}
                    {isEditing && (
                      <div className="mt-2.5 flex flex-wrap gap-2 border-t border-rose-100 pt-2.5 dark:border-white/10">
                        <input
                          className="glass-input flex-1 text-xs"
                          placeholder="Masukkan tindakan medis / obat yang diberikan..."
                          value={editTindakan}
                          onChange={(e) => setEditTindakan(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(r.id, editStatus, editTindakan)}
                          className="glass-btn-primary px-3 py-1.5 text-xs"
                        >
                          Simpan Tindakan
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
