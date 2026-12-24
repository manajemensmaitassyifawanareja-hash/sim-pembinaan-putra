"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import { Plus, Search, Shirt, Trash2 } from "lucide-react";
import { formatTanggalIndo, getTodayWIB } from "@/lib/roles";

interface LaundryRecord {
  id: number;
  santri_id: number;
  nama_santri: string;
  nis: string;
  angkatan: number;
  nama_kamar: string;
  tanggal: string;
  jenis_keluhan: string;
  deskripsi: string;
  vendor_laundry: string;
  status: string;
  tindak_lanjut: string;
  nama_pelapor: string;
}

interface SantriOption {
  id: number;
  nama: string;
  nis?: string;
  nama_kamar: string;
  angkatan: number;
}

interface KamarOption {
  id: number;
  nama_kamar: string;
}

export default function LaundryPage() {
  const [records, setRecords] = useState<LaundryRecord[]>([]);
  const [santriList, setSantriList] = useState<SantriOption[]>([]);
  const [kamarList, setKamarList] = useState<KamarOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Form Lapor Baru
  const [santriId, setSantriId] = useState("");
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [jenisKeluhan, setJenisKeluhan] = useState("Tertukar");
  const [vendorLaundry, setVendorLaundry] = useState("");
  const [deskripsi, setDeskripsi] = useState("");

  // Edit Tindak Lanjut inline per row
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editStatus, setEditStatus] = useState("diproses");
  const [editFollowUp, setEditFollowUp] = useState("");

  // Filter
  const [q, setQ] = useState("");
  const [fAngkatan, setFAngkatan] = useState("");
  const [fKamar, setFKamar] = useState("");
  const [fStatus, setFStatus] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [lRes, sRes, kRes] = await Promise.all([
        fetch("/api/laundry", { cache: "no-store" }),
        fetch("/api/master/santri", { cache: "no-store" }),
        fetch("/api/master/kamar", { cache: "no-store" }),
      ]);
      const lData = await lRes.json();
      const sData = await sRes.json();
      const kData = await kRes.json();
      setRecords(lData.records || []);
      setSantriList(sData.santri || []);
      setKamarList(kData.kamar || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setSaving(true);
    try {
      const res = await fetch("/api/laundry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          santri_id: Number(santriId),
          tanggal,
          jenis_keluhan: jenisKeluhan,
          vendor_laundry: vendorLaundry,
          deskripsi,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error || "Gagal menyimpan keluhan.");
      } else {
        setMsg("Keluhan laundry berhasil dilaporkan.");
        setSantriId("");
        setDeskripsi("");
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function saveUpdate(id: number) {
    const res = await fetch("/api/laundry", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        status: editStatus,
        tindak_lanjut: editFollowUp,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data?.error || "Tidak memiliki akses mengubah keluhan laundry.");
      return;
    }
    setEditingId(null);
    await loadAll();
  }

  async function deleteRecord(id: number) {
    if (!confirm("Hapus keluhan laundry ini?")) return;
    const res = await fetch(`/api/laundry?id=${id}`, { method: "DELETE" });
    if (res.ok) await loadAll();
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return records.filter((r) => {
      if (fAngkatan && String(r.angkatan) !== fAngkatan) return false;
      if (fKamar && r.nama_kamar !== fKamar) return false;
      if (fStatus && r.status !== fStatus) return false;
      if (term) {
        const hay = `${r.nama_santri} ${r.nis} ${r.nama_kamar} ${r.jenis_keluhan} ${r.deskripsi} ${r.vendor_laundry} ${r.tindak_lanjut}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [records, q, fAngkatan, fKamar, fStatus]);

  return (
    <AppShell
      title="Keluhan Laundry"
      subtitle="Pelaporan pakaian tertukar/hilang/rusak beserta catatan tindak lanjut vendor"
    >
      <div className="space-y-4">
        {/* Form */}
        <section className="glass-card p-5">
          <div className="flex items-center gap-2">
            <Shirt className="h-5 w-5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Lapor Keluhan Laundry
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Santri</label>
              <SearchableSelect
                required
                value={santriId}
                onChange={setSantriId}
                placeholder="-- Cari & Pilih Santri --"
                searchPlaceholder="Ketik nama santri, NIS, atau kamar..."
                showGroupFilter
                options={santriList.map((s) => ({
                  value: String(s.id),
                  label: s.nama,
                  sublabel: `${s.nama_kamar} · Kls ${s.angkatan}`,
                  keywords: `${s.nis || ""} ${s.nama_kamar} kelas ${s.angkatan}`,
                  group: s.nama_kamar,
                }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input type="date" className="glass-input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Keluhan</label>
              <select className="glass-input" value={jenisKeluhan} onChange={(e) => setJenisKeluhan(e.target.value)}>
                <option value="Tertukar">Tertukar</option>
                <option value="Hilang">Hilang</option>
                <option value="Rusak / Sobek">Rusak / Sobek</option>
                <option value="Kurang Bersih">Kurang Bersih</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Vendor Laundry (opsional)</label>
              <input className="glass-input" value={vendorLaundry} onChange={(e) => setVendorLaundry(e.target.value)} placeholder="Nama vendor" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Deskripsi Pakaian &amp; Masalah</label>
              <input className="glass-input" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Contoh: Kemeja putih lengan panjang ukuran M hilang 1 pcs" required />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={saving} className="glass-btn-primary w-full">
                <Plus className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Kirim Laporan"}
              </button>
            </div>
          </form>
          {msg && <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
        </section>

        {/* Filter */}
        <section className="glass-card p-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input className="glass-input pl-9" placeholder="Cari santri / kamar / deskripsi / tindak lanjut..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="glass-input" value={fAngkatan} onChange={(e) => setFAngkatan(e.target.value)}>
              <option value="">Semua Angkatan</option>
              <option value="10">Kelas 10</option>
              <option value="11">Kelas 11</option>
              <option value="12">Kelas 12</option>
            </select>
            <select className="glass-input" value={fKamar} onChange={(e) => setFKamar(e.target.value)}>
              <option value="">Semua Kamar</option>
              {kamarList.map((k) => <option key={k.id} value={k.nama_kamar}>{k.nama_kamar}</option>)}
            </select>
            <select className="glass-input" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">Semua Status</option>
              <option value="dilaporkan">Dilaporkan</option>
              <option value="diproses">Diproses</option>
              <option value="selesai">Selesai</option>
            </select>
          </div>
        </section>

        {/* Cards List */}
        <div className="space-y-3">
          {loading ? (
            <div className="glass-card p-6 text-center text-xs text-slate-500">Memuat keluhan laundry...</div>
          ) : filtered.length === 0 ? (
            <div className="glass-card p-6 text-center text-xs text-slate-500">Tidak ada keluhan laundry yang cocok.</div>
          ) : (
            filtered.map((r) => {
              const isEditing = editingId === r.id;
              return (
                <div key={r.id} className="glass-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white">{r.nama_santri}</span>
                        <span className="text-xs text-slate-500">Kamar {r.nama_kamar} · Kls {r.angkatan}</span>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-200">
                          {r.jenis_keluhan}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{r.deskripsi}</p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {formatTanggalIndo(r.tanggal)} · Pelapor: {r.nama_pelapor}
                        {r.vendor_laundry ? ` · Vendor: ${r.vendor_laundry}` : ""}
                      </p>
                      {!isEditing && r.tindak_lanjut && (
                        <div className="mt-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
                          <strong>Tindak Lanjut:</strong> {r.tindak_lanjut}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          r.status === "selesai"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                            : r.status === "diproses"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
                        }`}
                      >
                        {r.status.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(isEditing ? null : r.id);
                          setEditStatus(r.status);
                          setEditFollowUp(r.tindak_lanjut || "");
                        }}
                        className="glass-btn-secondary px-2.5 py-1.5 text-xs"
                      >
                        {isEditing ? "Batal" : "Update & Tindak Lanjut"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRecord(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-3 grid gap-2 border-t border-rose-100/70 pt-3 sm:grid-cols-4 dark:border-white/10">
                      <select className="glass-input" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                        <option value="dilaporkan">Dilaporkan</option>
                        <option value="diproses">Diproses</option>
                        <option value="selesai">Selesai</option>
                      </select>
                      <input
                        className="glass-input sm:col-span-2"
                        placeholder="Catatan respon vendor / penggantian pakaian..."
                        value={editFollowUp}
                        onChange={(e) => setEditFollowUp(e.target.value)}
                      />
                      <button type="button" onClick={() => saveUpdate(r.id)} className="glass-btn-primary">
                        Simpan Update
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
