"use client";

import { useCallback, useEffect, useState } from "react";
import { Camera, CheckCircle2, Circle, Link as LinkIcon, Loader2, Sparkles, Trash2, X } from "lucide-react";
import AppShell from "@/components/AppShell";
import SearchableSelect from "@/components/SearchableSelect";
import { CHECKLIST_5R_ITEMS } from "@/lib/checklist";
import { compressImageToDataUrl } from "@/lib/image";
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
  foto_urls?: string[];
  checklist?: Record<string, boolean>;
  catatan: string;
}

const MAX_PHOTOS = 4;

function buildEmptyChecklist(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const item of CHECKLIST_5R_ITEMS) {
    out[item.key] = false;
  }
  return out;
}

export default function LimaRPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [kamarList, setKamarList] = useState<KamarItem[]>([]);
  const [laporan, setLaporan] = useState<Laporan5R[]>([]);
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [kamarId, setKamarId] = useState("");
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => buildEmptyChecklist());
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoMode, setPhotoMode] = useState<"upload" | "url">("upload");
  const [urlDraft, setUrlDraft] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [photoErr, setPhotoErr] = useState("");
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, kamarRes, lapRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/kamar?scope=binaan", { cache: "no-store" }),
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
  const checkedCount = CHECKLIST_5R_ITEMS.filter((it) => checklist[it.key]).length;
  const allChecked = checkedCount === CHECKLIST_5R_ITEMS.length;
  const isReadyGreen = allChecked && photos.length >= 1;

  function toggleItem(key: string) {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleCheckAll() {
    const nextVal = !allChecked;
    const next: Record<string, boolean> = {};
    for (const item of CHECKLIST_5R_ITEMS) {
      next[item.key] = nextVal;
    }
    setChecklist(next);
  }

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setPhotoErr("");

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setPhotoErr(`Maksimal ${MAX_PHOTOS} foto per laporan.`);
      e.target.value = "";
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      setPhotoErr(`Hanya ${remaining} foto tambahan yang diambil (maksimal ${MAX_PHOTOS} foto).`);
    }

    setCompressing(true);
    try {
      const results: string[] = [];
      for (const file of toProcess) {
        const dataUrl = await compressImageToDataUrl(file, 900, 0.62);
        results.push(dataUrl);
      }
      setPhotos((prev) => [...prev, ...results].slice(0, MAX_PHOTOS));
    } catch (error) {
      setPhotoErr(error instanceof Error ? error.message : "Gagal memproses foto.");
    } finally {
      setCompressing(false);
      e.target.value = "";
    }
  }

  function handleAddUrl() {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (photos.length >= MAX_PHOTOS) {
      setPhotoErr(`Maksimal ${MAX_PHOTOS} foto per laporan.`);
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        setPhotoErr("URL foto harus diawali http:// atau https://.");
        return;
      }
    } catch {
      setPhotoErr("Format URL foto tidak valid.");
      return;
    }
    setPhotoErr("");
    setPhotos((prev) => [...prev, trimmed].slice(0, MAX_PHOTOS));
    setUrlDraft("");
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");

    if (!kamarId) {
      setErr("Pilih kamar terlebih dahulu.");
      return;
    }
    if (!allChecked) {
      setErr(`Lengkapi seluruh ${CHECKLIST_5R_ITEMS.length} item ceklis 5R terlebih dahulu (${checkedCount}/${CHECKLIST_5R_ITEMS.length}).`);
      return;
    }
    if (photos.length < 1) {
      setErr("Unggah minimal 1 foto bukti kamar (maksimal 4 foto).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/5r", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kamar_id: Number(kamarId),
          checklist,
          foto_urls: photos,
          catatan,
          tanggal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan 5R.");
        return;
      }
      const tgNote = Array.isArray(data?.telegram_sent) && data.telegram_sent.length > 0
        ? ` • Terkirim ke Telegram (${data.telegram_sent.join(", ").toUpperCase()}) dalam 1 pesan album.`
        : "";
      setMsg(`Laporan 5R lengkap (10/10 + ${photos.length} foto) berhasil dikirim.${tgNote}`);
      setChecklist(buildEmptyChecklist());
      setPhotos([]);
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
      subtitle="Ceklis harian 10 item wajib & unggah 1–4 foto bukti (terkirim sebagai 1 pesan album ke Telegram)"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-4 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-emerald-500" />
                <h2 className="text-base font-bold">Lapor 5R Hari Ini</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  allChecked
                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                }`}
              >
                {checkedCount}/{CHECKLIST_5R_ITEMS.length} Item
              </span>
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

            {/* 10 Mandatory Checklist Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Ceklis Wajib 5R (10 Item)
                </label>
                <button
                  type="button"
                  onClick={handleCheckAll}
                  className="text-[11px] font-bold text-[#7e0f26] hover:underline dark:text-amber-300"
                >
                  {allChecked ? "Kosongkan" : "Ceklis Semua"}
                </button>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-white/60 p-2.5 dark:border-white/10 dark:bg-white/5">
                {CHECKLIST_5R_ITEMS.map((item, idx) => {
                  const checked = Boolean(checklist[item.key]);
                  return (
                    <label
                      key={item.key}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs transition ${
                        checked
                          ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200"
                          : "hover:bg-slate-100/80 dark:hover:bg-white/10"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(item.key)}
                        className="h-4 w-4 shrink-0 rounded accent-emerald-600"
                      />
                      <span className="font-medium leading-snug">
                        <span className="mr-1 font-bold text-slate-400">{idx + 1}.</span>
                        {item.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Multi-photo upload (1 to 4 photos) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Foto Bukti Kamar ({photos.length}/{MAX_PHOTOS}) <span className="text-rose-500">*</span>
                </label>
                <div className="inline-flex rounded-lg border border-slate-200/80 bg-white/60 p-0.5 text-[11px] dark:border-white/10 dark:bg-white/5">
                  <button
                    type="button"
                    onClick={() => setPhotoMode("upload")}
                    className={`rounded-md px-2 py-0.5 font-semibold transition ${
                      photoMode === "upload" ? "bg-sky-500 text-white" : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Kamera/File
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoMode("url")}
                    className={`rounded-md px-2 py-0.5 font-semibold transition ${
                      photoMode === "url" ? "bg-sky-500 text-white" : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Tautan URL
                  </button>
                </div>
              </div>

              {photos.length < MAX_PHOTOS && (
                photoMode === "upload" ? (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-300/80 bg-sky-50/50 px-4 py-4 text-center transition hover:bg-sky-50/80 dark:border-sky-400/30 dark:bg-sky-950/20">
                    {compressing ? (
                      <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
                    ) : (
                      <Camera className="h-5 w-5 text-sky-500" />
                    )}
                    <span className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {compressing ? "Mengompresi foto..." : "Tambah foto (1–4 foto sekaligus atau bertahap)"}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Terkirim ke SIM &amp; 1 pesan album Telegram
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handleFiles}
                    />
                  </label>
                ) : (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <LinkIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="url"
                        value={urlDraft}
                        onChange={(e) => setUrlDraft(e.target.value)}
                        placeholder="https://contoh-link-foto.jpg"
                        className="glass-input py-2 pl-9 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddUrl}
                      className="glass-btn-secondary px-3 py-2 text-xs"
                    >
                      Tambah
                    </button>
                  </div>
                )
              )}

              {photoErr && <p className="text-xs font-medium text-rose-500">{photoErr}</p>}

              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {photos.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className="relative overflow-hidden rounded-xl border border-white/75 bg-white/50 dark:border-white/15"
                    >
                      <img src={src} alt={`Foto 5R ${idx + 1}`} className="h-24 w-full object-cover" />
                      <span className="absolute bottom-1 left-1 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        className="absolute right-1 top-1 rounded-full bg-slate-900/75 p-1 text-white hover:bg-rose-600"
                        title="Hapus foto"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Automatic Green Status Indicator */}
            <div
              className={`flex items-center gap-3 rounded-2xl border p-3.5 transition-all ${
                isReadyGreen
                  ? "border-emerald-400 bg-emerald-100/90 text-emerald-900 shadow-sm dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-100"
                  : "border-slate-200 bg-slate-100/80 text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400"
              }`}
            >
              {isReadyGreen ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-slate-400" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">
                  Kamar sudah dibersihkan
                </p>
                <p className="text-[11px] opacity-80">
                  {isReadyGreen
                    ? `Menyala otomatis — 10/10 item lengkap & ${photos.length} foto terlampir.`
                    : `Menyala otomatis setelah 10/10 item dicentang & minimal 1 foto diunggah.`}
                </p>
              </div>
            </div>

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

            <button
              type="submit"
              disabled={saving || !isReadyGreen}
              className="glass-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Mengirim ke SIM & Telegram..." : "Kirim Laporan 5R"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Bukti Laporan 5R</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatTanggalIndo(tanggal)} • {laporan.length} kamar melapor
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
              {laporan.map((item) => {
                const imgs = item.foto_urls && item.foto_urls.length > 0 ? item.foto_urls : [item.foto_url].filter(Boolean);
                const doneCount = item.checklist
                  ? CHECKLIST_5R_ITEMS.filter((c) => Boolean(item.checklist?.[c.key])).length
                  : 0;
                return (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-white/75 bg-white/60 dark:border-white/10 dark:bg-white/5"
                  >
                    {imgs.length <= 1 ? (
                      <img
                        src={imgs[0] || item.foto_url}
                        alt={item.nama_kamar}
                        className="h-44 w-full object-cover"
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-0.5 bg-slate-200/50 dark:bg-white/10">
                        {imgs.slice(0, 4).map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt={`${item.nama_kamar} #${idx + 1}`}
                            className="h-24 w-full object-cover"
                          />
                        ))}
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          <p className="truncate text-sm font-bold">{item.nama_kamar}</p>
                          {doneCount > 0 && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {doneCount}/{CHECKLIST_5R_ITEMS.length}
                            </span>
                          )}
                          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            {imgs.length} foto
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
