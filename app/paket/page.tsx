"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import { CheckCircle2, Eye, MessageCircle, Package, Plus, Search, Trash2 } from "lucide-react";
import { buildWaLink, formatTanggalIndo, getTodayWIB } from "@/lib/roles";

interface PaketRecord {
  id: number;
  santri_id: number;
  nama_santri: string;
  nis: string;
  angkatan: number;
  nama_kamar: string;
  no_wa_ortu: string;
  nama_ortu: string;
  tanggal_masuk: string;
  ekspedisi: string;
  jenis_paket: string;
  catatan: string;
  status: string;
  tanggal_diambil: string;
  nama_penerima: string;
}

interface SantriOption {
  id: number;
  nama: string;
  nis: string;
  kamar_id: number | null;
  nama_kamar: string;
  angkatan: number;
}

interface KamarOption {
  id: number;
  nama_kamar: string;
  angkatan: number;
}

export default function PaketPage() {
  const [records, setRecords] = useState<PaketRecord[]>([]);
  const [santriList, setSantriList] = useState<SantriOption[]>([]);
  const [kamarList, setKamarList] = useState<KamarOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Form
  const [santriId, setSantriId] = useState("");
  const [tanggalMasuk, setTanggalMasuk] = useState(getTodayWIB());
  const [ekspedisi, setEkspedisi] = useState("J&T");
  const [jenisPaket, setJenisPaket] = useState("Makanan / Kebutuhan");
  const [catatan, setCatatan] = useState("");

  // Search & Filters
  const [q, setQ] = useState("");
  const [fAngkatan, setFAngkatan] = useState("");
  const [fKamar, setFKamar] = useState("");
  const [fStatus, setFStatus] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, sRes, kRes] = await Promise.all([
        fetch("/api/paket", { cache: "no-store" }),
        fetch("/api/master/santri", { cache: "no-store" }),
        fetch("/api/master/kamar", { cache: "no-store" }),
      ]);
      const pData = await pRes.json();
      const sData = await sRes.json();
      const kData = await kRes.json();
      setRecords(pData.records || []);
      setCanManage(Boolean(pData.can_manage));
      setCanDelete(Boolean(pData.can_delete));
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
      const res = await fetch("/api/paket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          santri_id: Number(santriId),
          tanggal_masuk: tanggalMasuk,
          ekspedisi,
          jenis_paket: jenisPaket,
          catatan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error || "Gagal menyimpan paket.");
      } else {
        setMsg("Paket santri berhasil dicatat.");
        setSantriId("");
        setCatatan("");
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function markStatus(id: number, status: "menunggu" | "diambil") {
    await fetch("/api/paket", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await loadAll();
  }

  async function deleteRecord(id: number) {
    if (!confirm("Hapus catatan paket ini?")) return;
    const res = await fetch(`/api/paket?id=${id}`, { method: "DELETE" });
    if (res.ok) await loadAll();
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return records.filter((r) => {
      if (fAngkatan && String(r.angkatan) !== fAngkatan) return false;
      if (fKamar && r.nama_kamar !== fKamar) return false;
      if (fStatus && r.status !== fStatus) return false;
      if (term) {
        const hay = `${r.nama_santri} ${r.nis} ${r.nama_kamar} ${r.ekspedisi} ${r.jenis_paket}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [records, q, fAngkatan, fKamar, fStatus]);

  return (
    <AppShell
      title="Paket Santri"
      subtitle="Pencatatan kiriman paket masuk, status pengambilan, dan pengingat WhatsApp orang tua"
    >
      <div className="space-y-4">
        {/* Form Tambah Paket (khusus Tim Sarana / Admin / Master) */}
        {!loading && !canManage && (
          <section className="glass-card flex items-center gap-3 border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <Eye className="h-4 w-4 shrink-0" />
            <div>
              <span className="font-bold">Mode Lihat Saja.</span> Input paket masuk dan pembaruan status pengambilan dikelola oleh <span className="font-bold">Tim Sarana</span> (atau Admin Pembinaan).
            </div>
          </section>
        )}

        {canManage && (
        <section className="glass-card p-5">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Catat Paket Masuk
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Santri Penerima</label>
              <SearchableSelect
                required
                value={santriId}
                onChange={setSantriId}
                placeholder="-- Cari & Pilih Santri --"
                searchPlaceholder="Ketik nama santri, NIS, atau kamar..."
                showGroupFilter
                groupFilterLabel="Semua Kamar"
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
              <label className="mb-1 block text-xs font-semibold">Tanggal Masuk</label>
              <input
                type="date"
                className="glass-input"
                value={tanggalMasuk}
                onChange={(e) => setTanggalMasuk(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Ekspedisi</label>
              <input
                type="text"
                className="glass-input"
                value={ekspedisi}
                onChange={(e) => setEkspedisi(e.target.value)}
                placeholder="J&T / JNE / Gojek / Titipan"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Paket</label>
              <input
                type="text"
                className="glass-input"
                value={jenisPaket}
                onChange={(e) => setJenisPaket(e.target.value)}
                placeholder="Makanan / Baju / Buku"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-semibold">Catatan (opsional)</label>
              <input
                type="text"
                className="glass-input"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Disimpan di rak pos / segera diambil"
              />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={saving} className="glass-btn-primary w-full">
                <Plus className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Paket"}
              </button>
            </div>
          </form>

          {msg && (
            <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>
          )}
        </section>
        )}

        {/* Search & Filter */}
        <section className="glass-card p-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                className="glass-input pl-9"
                placeholder="Cari santri / NIS / kamar / ekspedisi..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select className="glass-input" value={fAngkatan} onChange={(e) => setFAngkatan(e.target.value)}>
              <option value="">Semua Angkatan</option>
              <option value="10">Kelas 10</option>
              <option value="11">Kelas 11</option>
              <option value="12">Kelas 12</option>
            </select>
            <select className="glass-input" value={fKamar} onChange={(e) => setFKamar(e.target.value)}>
              <option value="">Semua Kamar</option>
              {kamarList.map((k) => (
                <option key={k.id} value={k.nama_kamar}>
                  {k.nama_kamar}
                </option>
              ))}
            </select>
            <select className="glass-input" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">Semua Status</option>
              <option value="menunggu">Menunggu Diambil</option>
              <option value="diambil">Sudah Diambil</option>
            </select>
          </div>
        </section>

        {/* Table */}
        <section className="glass-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--brand-primary)] text-xs uppercase text-white">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Santri &amp; Kamar</th>
                  <th className="px-4 py-3">Detail Paket</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100/70 dark:divide-white/10">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Memuat daftar paket...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Belum ada data paket yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const waLink = buildWaLink(
                      r.no_wa_ortu,
                      `Assalamu'alaikum Bapak/Ibu ${r.nama_ortu || "Wali Santri"}. Menginfokan paket untuk ananda *${r.nama_santri}* (Kamar ${r.nama_kamar}) telah tiba di pos pembinaan pada ${formatTanggalIndo(r.tanggal_masuk)}${r.ekspedisi ? ` melalui ${r.ekspedisi}` : ""}. Terima kasih.`
                    );
                    return (
                      <tr key={r.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                        <td className="whitespace-nowrap px-4 py-3 text-xs">
                          {formatTanggalIndo(r.tanggal_masuk)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {r.nama_santri}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Kamar {r.nama_kamar} · Kelas {r.angkatan}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold">{r.ekspedisi || "-"} · {r.jenis_paket || "Paket"}</div>
                          {r.catatan && <div className="text-slate-500 dark:text-slate-400">{r.catatan}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              r.status === "menunggu"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                            }`}
                          >
                            {r.status === "menunggu" ? "Menunggu Diambil" : `Diambil (${formatTanggalIndo(r.tanggal_diambil)})`}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {waLink && (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Chat WA
                              </a>
                            )}
                            {canManage && (
                              r.status === "menunggu" ? (
                                <button
                                  onClick={() => markStatus(r.id, "diambil")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-primary)] px-2.5 py-1.5 text-[11px] font-bold text-white hover:opacity-90"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Tandai Diambil
                                </button>
                              ) : (
                                <button
                                  onClick={() => markStatus(r.id, "menunggu")}
                                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/60 dark:border-white/20"
                                >
                                  Kembalikan
                                </button>
                              )
                            )}
                            {canDelete && (
                              <button
                                onClick={() => deleteRecord(r.id)}
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300"
                                title="Hapus (Admin)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
