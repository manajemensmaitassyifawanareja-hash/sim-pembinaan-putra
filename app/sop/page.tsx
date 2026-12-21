"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, FileText, Plus } from "lucide-react";
import AppShell from "@/components/AppShell";
import { canManageMaster, formatTanggalIndo, hasRole, type SessionUser } from "@/lib/roles";

interface SopItem {
  id: number;
  judul: string;
  kategori: string;
  versi: string;
  file_url: string;
  status_approval: string;
  uploaded_by_nama: string;
  total_konfirmasi: number;
  sudah_saya_baca: boolean;
  created_at: string;
}

export default function SopPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [sops, setSops] = useState<SopItem[]>([]);
  const [totalStaf, setTotalStaf] = useState(0);
  const [judul, setJudul] = useState("");
  const [kategori, setKategori] = useState("Kepengasuhan Harian");
  const [versi, setVersi] = useState("v1.0");
  const [fileUrl, setFileUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, sopRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/sop", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const sopJ = await sopRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (sopJ?.sops) setSops(sopJ.sops);
    if (typeof sopJ?.total_staf_aktif === "number") setTotalStaf(sopJ.total_staf_aktif);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canUpload = user ? canManageMaster(user) || hasRole(user, "wks_pembinaan") : false;
  const canApprove = user ? hasRole(user, "wks_pembinaan", "master_developer") : false;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/sop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ judul, kategori, versi, file_url: fileUrl }),
      });
      if (res.ok) {
        setMsg("Berkas SOP berhasil ditambahkan.");
        setJudul("");
        setFileUrl("");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAction(sopId: number, action: "konfirmasi" | "approve") {
    await fetch("/api/sop", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sop_id: sopId, action }),
    });
    loadData();
  }

  return (
    <AppShell
      title="Berkas SOP"
      subtitle="Standar operasional pembinaan & konfirmasi pemahaman staf"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canUpload && (
          <form onSubmit={handleAdd} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-indigo-500" />
              <h2 className="text-base font-bold">Tambah Berkas SOP</h2>
            </div>
            {msg && <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{msg}</p>}
            <div>
              <label className="mb-1 block text-xs font-semibold">Judul SOP</label>
              <input type="text" required value={judul} onChange={(e) => setJudul(e.target.value)} placeholder="SOP Penanganan Santri Sakit Malam" className="glass-input" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold">Kategori</label>
                <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="glass-input">
                  <option value="Kepengasuhan Harian">Kepengasuhan Harian</option>
                  <option value="5R & Kebersihan">5R &amp; Kebersihan</option>
                  <option value="Kesehatan / UKS">Kesehatan / UKS</option>
                  <option value="Perizinan">Perizinan</option>
                  <option value="Penanganan Kasus">Penanganan Kasus</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Versi</label>
                <input type="text" value={versi} onChange={(e) => setVersi(e.target.value)} className="glass-input" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tautan Google Drive / PDF</label>
              <input type="url" required value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} placeholder="https://drive.google.com/..." className="glass-input" />
            </div>
            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan SOP"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canUpload ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Daftar SOP Berlaku</h2>
          <div className="mt-4 space-y-3">
            {sops.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada berkas SOP ditambahkan.</p>
            ) : (
              sops.map((s) => (
                <div key={s.id} className="rounded-2xl border border-white/70 bg-white/55 p-4 dark:border-white/10 dark:bg-white/5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-sky-500" />
                      <div>
                        <p className="text-sm font-bold">{s.judul}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.kategori} • {s.versi} • {formatTanggalIndo(s.created_at)} • {s.total_konfirmasi}/{totalStaf} staf sudah membaca
                        </p>
                      </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${s.status_approval === "disetujui" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}`}>
                      {s.status_approval === "disetujui" ? "Disetujui" : "Menunggu WKS"}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a href={s.file_url} target="_blank" rel="noreferrer" className="glass-btn-secondary py-1.5 text-xs">
                      <ExternalLink className="h-3.5 w-3.5" /> Buka Dokumen
                    </a>
                    {s.status_approval !== "disetujui" && canApprove && (
                      <button onClick={() => handleAction(s.id, "approve")} className="glass-btn-primary py-1.5 text-xs">
                        Setujui SOP
                      </button>
                    )}
                    {s.status_approval === "disetujui" && (
                      s.sudah_saya_baca ? (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Sudah Dibaca &amp; Dipahami
                        </span>
                      ) : (
                        <button onClick={() => handleAction(s.id, "konfirmasi")} className="glass-btn-primary py-1.5 text-xs">
                          Sudah Membaca &amp; Memahami
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
