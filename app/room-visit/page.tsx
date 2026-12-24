"use client";

import { useCallback, useEffect, useState } from "react";
import { DoorOpen } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import PhotoInput from "@/components/PhotoInput";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface KamarItem { id: number; nama_kamar: string; angkatan: number; }
interface VisitItem {
  id: number;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  tanggal: string;
  foto_url: string;
  temuan_sarpras: string;
  status_sarpras: string;
  catatan: string;
}

export default function RoomVisitPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [kamarList, setKamarList] = useState<KamarItem[]>([]);
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [kamarId, setKamarId] = useState("");
  const [temuan, setTemuan] = useState("");
  const [statusSarpras, setStatusSarpras] = useState("aman");
  const [fotoUrl, setFotoUrl] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, kRes, vRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/kamar?scope=binaan", { cache: "no-store" }),
      fetch("/api/room-visit", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const kJ = await kRes.json();
    const vJ = await vRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (kJ?.kamar) setKamarList(kJ.kamar);
    if (vJ?.visits) setVisits(vJ.visits);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "pj_angkatan", "master_developer") : false;
  const canUpdateStatus = user
    ? hasRole(user, "master_developer", "wks_pembinaan", "admin_pembinaan", "pj_angkatan")
    : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/room-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kamar_id: Number(kamarId),
          tanggal: getTodayWIB(),
          temuan_sarpras: temuan,
          status_sarpras: temuan ? "rusak_dilaporkan" : statusSarpras,
          foto_url: fotoUrl,
          catatan,
        }),
      });
      if (res.ok) {
        setMsg("Kunjungan kamar berhasil dicatat.");
        setTemuan("");
        setCatatan("");
        setFotoUrl("");
        setStatusSarpras("aman");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: number, status: string) {
    await fetch("/api/room-visit", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status_sarpras: status }),
    });
    loadData();
  }

  return (
    <AppShell title="Room Visit" subtitle="Monitoring kunjungan kamar & temuan kerusakan sarpras">
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-5 w-5 text-indigo-500" />
              <h2 className="text-base font-bold">Catat Kunjungan Kamar</h2>
            </div>
            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
            <div>
              <label className="mb-1 block text-xs font-semibold">Pilih Kamar</label>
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
              <label className="mb-1 block text-xs font-semibold">Temuan Kerusakan Sarpras (Opsional)</label>
              <input
                type="text"
                value={temuan}
                onChange={(e) => setTemuan(e.target.value)}
                placeholder="Contoh: lampu kamar mati / keran bocor"
                className="glass-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Hal yang Disampaikan</label>
              <textarea
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Hal yang disampaikan kepada santri / catatan penting..."
                className="glass-input"
              />
            </div>
            <PhotoInput label="Foto Kunjungan (Opsional)" value={fotoUrl} onChange={setFotoUrl} />
            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Room Visit"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Riwayat Room Visit</h2>
          <div className="mt-4 space-y-3">
            {visits.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada laporan kunjungan kamar.</p>
            ) : (
              visits.map((v) => (
                <div key={v.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{v.nama_kamar} <span className="text-xs font-normal text-slate-500">(Kls {v.angkatan})</span></p>
                      <p className="text-[11px] text-slate-500">{formatTanggalIndo(v.tanggal)} • {v.nama_musyrif}</p>
                    </div>
                    {canUpdateStatus ? (
                      <select
                        value={v.status_sarpras}
                        onChange={(e) => updateStatus(v.id, e.target.value)}
                        className="glass-input w-auto py-1 text-[11px] font-semibold"
                      >
                        <option value="aman">Aman</option>
                        <option value="rusak_dilaporkan">Rusak Dilaporkan</option>
                        <option value="selesai">Selesai Diperbaiki</option>
                      </select>
                    ) : (
                      <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {v.status_sarpras.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>
                  {v.temuan_sarpras && <p className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-300">Temuan Sarpras: {v.temuan_sarpras}</p>}
                  {v.catatan && <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{v.catatan}</p>}
                  {v.foto_url && <img src={v.foto_url} alt={v.nama_kamar} className="mt-2.5 max-h-48 rounded-xl object-cover" />}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
