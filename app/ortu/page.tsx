"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, PhoneCall } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import PhotoInput from "@/components/PhotoInput";
import { buildWaLink, formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface SantriItem { id: number; nama: string; nama_kamar: string; angkatan: number; nama_ortu: string; no_wa_ortu: string; }
interface OrtuItem {
  id: number;
  nama_santri: string;
  nama_ortu: string;
  no_wa_ortu: string;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  tanggal: string;
  media: string;
  isi_laporan: string;
  respon_ortu: string;
  bukti_url: string;
}

export default function OrtuPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [santriList, setSantriList] = useState<SantriItem[]>([]);
  const [records, setRecords] = useState<OrtuItem[]>([]);
  const [santriId, setSantriId] = useState("");
  const [media, setMedia] = useState("WhatsApp");
  const [isi, setIsi] = useState("");
  const [respon, setRespon] = useState("");
  const [buktiUrl, setBuktiUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, sRes, oRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/santri", { cache: "no-store" }),
      fetch("/api/ortu", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const sJ = await sRes.json();
    const oJ = await oRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (sJ?.santri) setSantriList(sJ.santri);
    if (oJ?.records) setRecords(oJ.records);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "pj_angkatan", "master_developer") : false;
  const selected = santriList.find((s) => String(s.id) === santriId);
  const selectedWaLink = selected
    ? buildWaLink(
        selected.no_wa_ortu,
        `Assalamu'alaikum Bapak/Ibu ${selected.nama_ortu || "Wali Santri"}. Saya Musyrif kamar ${selected.nama_kamar} ingin menyampaikan perkembangan ananda *${selected.nama}* hari ini.`
      )
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/ortu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          santri_id: Number(santriId),
          tanggal: getTodayWIB(),
          media,
          isi_laporan: isi,
          respon_ortu: respon,
          bukti_url: buktiUrl,
        }),
      });
      if (res.ok) {
        setMsg("Komunikasi orang tua (1H1O) berhasil dicatat.");
        setSantriId("");
        setIsi("");
        setRespon("");
        setBuktiUrl("");
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Komunikasi Orang Tua (1 Hari 1 Ortu)"
      subtitle="Dokumentasi sapaan proaktif, shortcut Chat WA, & bukti screenshot komunikasi wali santri"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-3.5 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-[var(--brand-primary)] dark:text-[var(--brand-accent)]" />
              <h2 className="text-base font-bold">Catat Komunikasi 1H1O</h2>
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
              {selected && (selected.nama_ortu || selected.no_wa_ortu) && (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-[11px] dark:border-emerald-500/25 dark:bg-emerald-500/10">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Wali: {selected.nama_ortu || "-"} {selected.no_wa_ortu ? `(${selected.no_wa_ortu})` : ""}
                  </span>
                  {selectedWaLink && (
                    <a
                      href={selectedWaLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3 w-3" />
                      Chat WA
                    </a>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Media Komunikasi</label>
              <select value={media} onChange={(e) => setMedia(e.target.value)} className="glass-input">
                <option value="WhatsApp">WhatsApp</option>
                <option value="Telepon">Telepon</option>
                <option value="Tatap Muka">Tatap Muka</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Isi Laporan ke Orang Tua</label>
              <textarea required rows={3} value={isi} onChange={(e) => setIsi(e.target.value)} placeholder="Perkembangan ibadah, kerapian, dan belajar santri..." className="glass-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Respon / Masukan Orang Tua</label>
              <input type="text" value={respon} onChange={(e) => setRespon(e.target.value)} className="glass-input" />
            </div>
            <PhotoInput label="Screenshot Bukti (Opsional)" value={buktiUrl} onChange={setBuktiUrl} />
            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Komunikasi 1H1O"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Riwayat Komunikasi Orang Tua</h2>
          <div className="mt-4 space-y-3">
            {records.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Belum ada komunikasi tercatat.</p>
            ) : (
              records.map((r) => {
                const waLink = buildWaLink(
                  r.no_wa_ortu,
                  `Assalamu'alaikum Bapak/Ibu ${r.nama_ortu || "Wali Santri"}. Menginfokan lanjutan perkembangan ananda *${r.nama_santri}* (Kamar ${r.nama_kamar}): ${r.isi_laporan}`
                );
                return (
                  <div key={r.id} className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{r.nama_santri} <span className="text-xs font-normal text-slate-500">• Wali: {r.nama_ortu}</span></p>
                        <p className="text-[11px] text-slate-500">{formatTanggalIndo(r.tanggal)} • {r.nama_musyrif}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {waLink && (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3 w-3" />
                            Chat WA
                          </a>
                        )}
                        <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          {r.media}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs">{r.isi_laporan}</p>
                    {r.respon_ortu && <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">Respon: {r.respon_ortu}</p>}
                    {r.bukti_url && <img src={r.bukti_url} alt="Bukti komunikasi" className="mt-2.5 max-h-48 rounded-xl object-contain" />}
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
