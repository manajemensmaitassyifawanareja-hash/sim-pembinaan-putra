"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, MoonStar, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import { RIBAT_SCHEDULE_ITEMS } from "@/lib/checklist";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface RibatRecord {
  id: number;
  musyrif_id: number;
  nama_musyrif: string;
  angkatan_binaan: number | null;
  tanggal: string;
  checklist: Record<string, boolean>;
  total_selesai: number;
  catatan: string;
}

function buildEmptyChecklist(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const item of RIBAT_SCHEDULE_ITEMS) {
    out[item.key] = false;
  }
  return out;
}

export default function RibatPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [records, setRecords] = useState<RibatRecord[]>([]);
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => buildEmptyChecklist());
  const [catatan, setCatatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    const [meRes, recRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/ribat", { cache: "no-store" }),
    ]);
    const meJ = await meRes.json();
    const recJ = await recRes.json();
    if (meJ?.user) setUser(meJ.user);
    if (recJ?.records) setRecords(recJ.records);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canInput = user ? hasRole(user, "musyrif", "master_developer") : false;
  const doneCount = RIBAT_SCHEDULE_ITEMS.filter((it) => checklist[it.key]).length;
  const allDone = doneCount === RIBAT_SCHEDULE_ITEMS.length;
  const progressPct = Math.round((doneCount / RIBAT_SCHEDULE_ITEMS.length) * 100);

  function toggleItem(key: string) {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleCheckAll() {
    const nextVal = !allDone;
    const next: Record<string, boolean> = {};
    for (const item of RIBAT_SCHEDULE_ITEMS) {
      next[item.key] = nextVal;
    }
    setChecklist(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (doneCount === 0) {
      setErr("Centang minimal 1 tugas ribat malam terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/ribat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tanggal,
          checklist,
          catatan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan Ribat Malam.");
        return;
      }
      const tgNote = Array.isArray(data?.telegram_sent) && data.telegram_sent.length > 0
        ? ` • Notif Telegram terkirim (${data.telegram_sent.join(", ").toUpperCase()}).`
        : "";
      setMsg(`Laporan Ribat Malam (${doneCount}/${RIBAT_SCHEDULE_ITEMS.length}) berhasil disimpan.${tgNote}`);
      setChecklist(buildEmptyChecklist());
      setCatatan("");
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Hapus laporan Ribat Malam ini?")) return;
    await fetch(`/api/ribat?id=${id}`, { method: "DELETE" });
    loadData();
  }

  return (
    <AppShell
      title="Ribat Malam"
      subtitle="Ceklis pengamanan & piket asrama malam berdasarkan rentang waktu (22.30 – 03.30)"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-4 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MoonStar className="h-5 w-5 text-indigo-500" />
                <h2 className="text-base font-bold">Ceklis Ribat Malam</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  allDone
                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                }`}
              >
                {doneCount}/{RIBAT_SCHEDULE_ITEMS.length} ({progressPct}%)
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
              <label className="mb-1 block text-xs font-semibold">Tanggal Piket</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="glass-input text-xs"
              />
            </div>

            {/* Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Progres Piket Malam</span>
                <button
                  type="button"
                  onClick={handleCheckAll}
                  className="font-bold text-[#7e0f26] hover:underline dark:text-amber-300"
                >
                  {allDone ? "Kosongkan" : "Ceklis Semua"}
                </button>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    allDone ? "bg-emerald-500" : "bg-indigo-500"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Time-range checklist */}
            <div className="space-y-2">
              {RIBAT_SCHEDULE_ITEMS.map((item) => {
                const checked = Boolean(checklist[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                      checked
                        ? "border-emerald-300 bg-emerald-50/80 dark:border-emerald-500/40 dark:bg-emerald-500/15"
                        : "border-slate-200/80 bg-white/60 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.key)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                    />
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
                        <Clock3 className="h-3 w-3" />
                        {item.waktu}
                      </span>
                      <p className="mt-1 text-xs font-medium leading-snug text-slate-800 dark:text-slate-100">
                        {item.label}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Catatan Kejadian / Kondisi Asrama (Opsional)</label>
              <textarea
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Misal: kondisi kondusif, lampu lorong lantai 2 aman"
                className="glass-input text-xs"
              />
            </div>

            <button type="submit" disabled={saving} className="glass-btn-primary w-full">
              {saving ? "Menyimpan..." : "Simpan Laporan Ribat"}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Riwayat Ribat Malam</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {records.length} laporan tersimpan
          </p>

          <div className="mt-4 space-y-3">
            {records.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Belum ada laporan Ribat Malam masuk.
              </p>
            ) : (
              records.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-white/70 bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold">{r.nama_musyrif}</p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.total_selesai >= RIBAT_SCHEDULE_ITEMS.length
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {r.total_selesai}/{RIBAT_SCHEDULE_ITEMS.length} selesai
                        </span>
                      </div>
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

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {RIBAT_SCHEDULE_ITEMS.map((it) => {
                      const ok = Boolean(r.checklist?.[it.key]);
                      return (
                        <span
                          key={it.key}
                          title={it.label}
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                            ok
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-200/80 text-slate-500 dark:bg-white/10 dark:text-slate-400"
                          }`}
                        >
                          {ok ? "✓" : "○"} {it.waktu}
                        </span>
                      );
                    })}
                  </div>

                  {r.catatan && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{r.catatan}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
