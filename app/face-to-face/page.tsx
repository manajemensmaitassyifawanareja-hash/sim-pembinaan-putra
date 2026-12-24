"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock, MessageCircleHeart } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface SantriItem { id: number; nama: string; nama_kamar: string; angkatan: number; }
interface F2FItem {
  id: number;
  nama_santri: string;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  tanggal: string;
  topik: string;
  tindak_lanjut: string;
  is_sensitif: boolean;
}

export default function FaceToFacePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [santriList, setSantriList] = useState<SantriItem[]>([]);
  const [records, setRecords] = useState<F2FItem[]>([]);
  const [blocked, setBlocked] = useState("");
  const [santriId, setSantriId] = useState("");
  const [topik, setTopik] = useState("");
  const [tindakLanjut, setTindakLanjut] = useState("");
  const [isSensitif, setIsSensitif] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, sRes, fRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/santri", { cache: "no-store" }),
      fetch("/api/face-to-face", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const sJ = await sRes.json();
    const fJ = await fRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (sJ?.santri) setSantriList(sJ.santri);
    if (fRes.status === 403) {
      setBlocked(fJ.error || "Akses ditolak.");
    } else if (fJ?.records) {
      setRecords(fJ.records);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "pj_angkatan", "master_developer") : false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/face-to-face", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          santri_id: Number(santriId),
          tanggal: getTodayWIB(),
          topik,
          tindak_lanjut: tindakLanjut,
          is_sensitif: isSensitif,
        }),
      });
      if (res.ok) {
        setMsg("Sesi Face to Face (1H1S) berhasil disimpan.");
        setSantriId("");
        setTopik("");
        setTindakLanjut("");
        setIsSensitif(false);
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Face to Face (1 Hari 1 Santri)"
      subtitle="Pendampingan personal dengan perlindungan privasi untuk catatan sensitif"
    >
      {blocked ? (
        <div className="glass-card p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-rose-500" />
          <p className="mt-3 text-sm font-semibold">{blocked}</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          {canInput && (
            <form onSubmit={handleSubmit} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
              <div className="flex items-center gap-2">
                <MessageCircleHeart className="h-5 w-5 text-pink-500" />
                <h2 className="text-base font-bold">Catat Sesi 1H1S</h2>
              </div>
              {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
              <div>
                <label className="mb-1 block text-xs font-semibold">Pilih Santri</label>
                <SearchableSelect
                  required
                  value={santriId}
                  onChange={setSantriId}
                  placeholder="-- Cari & Pilih Santri --"
                  searchPlaceholder="Ketik nama santri atau kamar..."
                  showGroupFilter
                  options={santriList.map((s) => ({
                    value: String(s.id),
                    label: s.nama,
                    sublabel: `${s.nama_kamar} · Kls ${s.angkatan}`,
                    keywords: `${s.nama_kamar} kelas ${s.angkatan}`,
                    group: s.nama_kamar,
                  }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Ringkasan Topik Obrolan</label>
                <textarea required rows={3} value={topik} onChange={(e) => setTopik(e.target.value)} placeholder="Kondisi belajar, kenyamanan kamar, perasaan santri..." className="glass-input" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Tindak Lanjut (Opsional)</label>
                <input type="text" value={tindakLanjut} onChange={(e) => setTindakLanjut(e.target.value)} className="glass-input" />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                <input type="checkbox" checked={isSensitif} onChange={(e) => setIsSensitif(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" />
                <span className="text-xs font-medium text-amber-900 dark:text-amber-100">
                  Tandai <b>Rahasia / Sensitif</b> (hanya bisa dibaca Anda, PJ Angkatan terkait, dan WKS Pembinaan)
                </span>
              </label>
              <button type="submit" disabled={saving} className="glass-btn-primary w-full">
                {saving ? "Menyimpan..." : "Simpan Sesi 1H1S"}
              </button>
            </form>
          )}

          <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
            <h2 className="text-base font-bold">Riwayat Face to Face</h2>
            <div className="mt-4 space-y-3">
              {records.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">Belum ada sesi tercatat.</p>
              ) : (
                records.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{r.nama_santri} <span className="text-xs font-normal text-slate-500">• {r.nama_kamar} (Kls {r.angkatan})</span></p>
                        <p className="text-[11px] text-slate-500">{formatTanggalIndo(r.tanggal)} • {r.nama_musyrif}</p>
                      </div>
                      {r.is_sensitif && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                          <Lock className="h-3 w-3" /> Sensitif
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs">{r.topik}</p>
                    {r.tindak_lanjut && <p className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-300">Tindak lanjut: {r.tindak_lanjut}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
