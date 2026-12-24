"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileDown, GraduationCap, Printer, Stethoscope, Shirt, Trash2, XCircle } from "lucide-react";
import AppShell from "@/components/AppShell";
import MultiSantriPicker, { type SantriChoice } from "@/components/MultiSantriPicker";
import SearchableSelect from "@/components/SearchableSelect";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface SekolahRecord {
  id: number;
  musyrif_id: number;
  nama_musyrif: string;
  tanggal: string;
  persiapan_sekolah: boolean;
  santri_sakit: string;
  santri_telat: string;
  catatan: string;
}

export default function SekolahPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [santriAll, setSantriAll] = useState<SantriChoice[]>([]);
  const [records, setRecords] = useState<SekolahRecord[]>([]);
  const [usedNames, setUsedNames] = useState<string[]>([]);

  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [sekolahLancar, setSekolahLancar] = useState(true);
  const [sakitList, setSakitList] = useState<string[]>([]);
  const [telatList, setTelatList] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Kartu Izin PDF state
  const [izinSantriId, setIzinSantriId] = useState("");
  const [izinJenis, setIzinJenis] = useState<"tidak_seragam" | "ke_klinik">("tidak_seragam");
  const [izinKeterangan, setIzinKeterangan] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [izinMsg, setIzinMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [lastPdf, setLastPdf] = useState<{ filename: string; base64: string } | null>(null);

  const loadStatic = useCallback(async () => {
    const [meRes, sRes, recRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/santri?scope=all", { cache: "no-store" }),
      fetch("/api/ibadah?jenis=sekolah", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const sJ = await sRes.json();
    const recJ = await recRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (sJ?.santri) setSantriAll(sJ.santri);
    if (recJ?.records) setRecords(recJ.records);
  }, []);

  const loadUsed = useCallback(async () => {
    const res = await fetch(
      `/api/ibadah?scope=used&jenis=sekolah&tanggal=${encodeURIComponent(tanggal)}`,
      { cache: "no-store" }
    );
    const data = await res.json();
    if (Array.isArray(data?.used_names)) setUsedNames(data.used_names);
  }, [tanggal]);

  useEffect(() => {
    loadStatic();
  }, [loadStatic]);

  useEffect(() => {
    loadUsed();
  }, [loadUsed]);

  const canInput = user ? hasRole(user, "musyrif", "master_developer") : false;
  const canIssueIzin = user
    ? hasRole(user, "musyrif", "pj_angkatan", "admin_pembinaan", "wks_pembinaan", "master_developer")
    : false;

  async function handleSubmit(e: React.FormEvent) {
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
          santri_sakit_list: sakitList,
          santri_telat_list: telatList,
          catatan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan berangkat sekolah.");
        return;
      }
      setMsg("Laporan Berangkat Sekolah berhasil dicatat.");
      setSakitList([]);
      setTelatList([]);
      setCatatan("");
      await Promise.all([loadStatic(), loadUsed()]);
    } finally {
      setSaving(false);
    }
  }

  function downloadBase64Pdf(base64: string, filename: string) {
    const byteChars = atob(base64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNums)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function handleGenerateKartuIzin(e: React.FormEvent) {
    e.preventDefault();
    if (!izinSantriId) {
      setIzinMsg({ type: "err", text: "Pilih nama santri terlebih dahulu." });
      return;
    }
    setGeneratingPdf(true);
    setIzinMsg(null);
    try {
      const res = await fetch("/api/kartu-izin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          santri_id: Number(izinSantriId),
          jenis_izin: izinJenis,
          tanggal,
          keterangan: izinKeterangan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setIzinMsg({ type: "err", text: data?.error || "Gagal membuat kartu izin PDF." });
        return;
      }
      if (data?.pdf_base64 && data?.filename) {
        setLastPdf({ filename: data.filename, base64: data.pdf_base64 });
        downloadBase64Pdf(data.pdf_base64, data.filename);
      }
      const tgInfo =
        Array.isArray(data?.telegram_sent) && data.telegram_sent.length > 0
          ? ` • Terkirim ke Telegram (${data.telegram_sent.map((g: string) => g.replace("_", " ").toUpperCase()).join(", ")}).`
          : " • PDF siap dicetak (atur Chat ID Piket Pendampingan Murid di Studio Master untuk kirim otomatis ke Telegram).";
      setIzinMsg({
        type: "ok",
        text: `Kartu Izin PDF berhasil dibuat & diunduh${tgInfo}`,
      });
      setIzinKeterangan("");
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Hapus catatan sekolah ini?")) return;
    await fetch(`/api/ibadah?id=${id}`, { method: "DELETE" });
    await Promise.all([loadStatic(), loadUsed()]);
  }

  return (
    <AppShell
      title="Berangkat Sekolah"
      subtitle="Dropdown seluruh santri 3 angkatan (maks. 10 & anti-duplikat) + Kartu Izin PDF ke Telegram Piket"
    >
      <div className="space-y-4">
        {/* Card Generator: Kartu Izin PDF */}
        {canIssueIzin && (
          <form onSubmit={handleGenerateKartuIzin} className="glass-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-[#7e0f26] dark:text-amber-300" />
                <div>
                  <h2 className="text-base font-bold">Cetak Kartu Izin Santri (PDF)</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Desain lengkap dengan logo TIM PEMBINAAN PUTRA, nama &amp; kamar santri — otomatis terkirim ke grup Telegram Piket Pendampingan Murid.
                  </p>
                </div>
              </div>
              {lastPdf && (
                <button
                  type="button"
                  onClick={() => downloadBase64Pdf(lastPdf.base64, lastPdf.filename)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  <FileDown className="h-4 w-4" />
                  Unduh Ulang PDF
                </button>
              )}
            </div>

            {izinMsg && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  izinMsg.type === "ok"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                {izinMsg.text}
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <button
                type="button"
                onClick={() => setIzinJenis("tidak_seragam")}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  izinJenis === "tidak_seragam"
                    ? "border-amber-500 bg-amber-50 shadow-sm dark:border-amber-400 dark:bg-amber-500/15"
                    : "border-slate-200 bg-white/60 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5"
                }`}
              >
                <div className="rounded-xl bg-amber-500/20 p-2 text-amber-700 dark:text-amber-300">
                  <Shirt className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold">Izin Tidak Pakai Seragam</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sesuai hari ini ({formatTanggalIndo(tanggal)})
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIzinJenis("ke_klinik")}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  izinJenis === "ke_klinik"
                    ? "border-sky-500 bg-sky-50 shadow-sm dark:border-sky-400 dark:bg-sky-500/15"
                    : "border-slate-200 bg-white/60 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5"
                }`}
              >
                <div className="rounded-xl bg-sky-500/20 p-2 text-sky-700 dark:text-sky-300">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold">Izin KBM ke Klinik</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Untuk santri sakit yang tetap masuk sekolah
                  </p>
                </div>
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Pilih Santri</label>
                <SearchableSelect
                  required
                  value={izinSantriId}
                  onChange={setIzinSantriId}
                  placeholder="-- Cari Nama Santri / Kamar --"
                  searchPlaceholder="Ketik nama atau kamar..."
                  options={santriAll.map((s) => ({
                    value: String(s.id),
                    label: s.nama,
                    sublabel: `${s.nama_kamar} • Kls ${s.angkatan}`,
                    keywords: `${s.nama} ${s.nama_kamar} kelas ${s.angkatan}`,
                  }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Keterangan Tambahan (Opsional)</label>
                <input
                  type="text"
                  value={izinKeterangan}
                  onChange={(e) => setIzinKeterangan(e.target.value)}
                  placeholder={
                    izinJenis === "tidak_seragam"
                      ? "Misal: seragam masih dicuci / basah"
                      : "Misal: pusing/demam, izin cek ke klinik jam 09.00"
                  }
                  className="glass-input text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={generatingPdf}
                  className="glass-btn-primary w-full justify-center text-xs"
                >
                  <Printer className="h-4 w-4" />
                  {generatingPdf ? "Membuat PDF & Mengirim..." : "Cetak PDF & Kirim Telegram"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Laporan Berangkat Sekolah + Rekap */}
        <div className="grid gap-4 lg:grid-cols-5">
          {canInput && (
            <form onSubmit={handleSubmit} className="glass-card space-y-4 p-4 sm:p-5 lg:col-span-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-sky-500" />
                <h2 className="text-base font-bold">Lapor Berangkat Sekolah</h2>
              </div>

              {msg && (
                <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {msg}
                </p>
              )}
              {err && (
                <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {err}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="glass-input text-xs"
                />
                {usedNames.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {usedNames.length} santri sudah tercatat hari ini (otomatis dikunci).
                  </p>
                )}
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

              <MultiSantriPicker
                label="Santri Sakit (Opsional)"
                santriList={santriAll}
                selected={sakitList}
                onChange={setSakitList}
                disabledNames={[...usedNames, ...telatList]}
                maxItems={10}
                placeholder="Cari santri sakit (nama / kamar / kelas)..."
              />

              <MultiSantriPicker
                label="Santri Telat (Opsional)"
                santriList={santriAll}
                selected={telatList}
                onChange={setTelatList}
                disabledNames={[...usedNames, ...sakitList]}
                maxItems={10}
                placeholder="Cari santri telat (nama / kamar / kelas)..."
              />

              <div>
                <label className="mb-1 block text-xs font-semibold">Catatan Tambahan (Opsional)</label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="glass-input text-xs"
                />
              </div>

              <button type="submit" disabled={saving} className="glass-btn-primary w-full">
                {saving ? "Menyimpan..." : "Simpan Laporan Sekolah"}
              </button>
            </form>
          )}

          <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
            <h2 className="text-base font-bold">Rekap Berangkat Sekolah</h2>
            <div className="mt-4 space-y-3">
              {records.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Belum ada laporan berangkat sekolah masuk.
                </p>
              ) : (
                records.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{r.nama_musyrif}</p>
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
                      {r.catatan && <p className="text-xs text-slate-600 dark:text-slate-300">{r.catatan}</p>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
