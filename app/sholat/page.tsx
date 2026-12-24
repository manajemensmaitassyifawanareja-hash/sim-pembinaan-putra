"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Moon, Trash2, XCircle } from "lucide-react";
import AppShell from "@/components/AppShell";
import MultiSantriPicker, { type SantriChoice } from "@/components/MultiSantriPicker";
import { WAKTU_SHOLAT_OPTIONS } from "@/lib/checklist";
import { formatTanggalIndo, getTodayWIB, hasRole, type SessionUser } from "@/lib/roles";

interface IbadahRecord {
  id: number;
  musyrif_id: number;
  nama_musyrif: string;
  angkatan_binaan: number | null;
  tanggal: string;
  jenis: string;
  waktu_sholat: string;
  sholat_berjamaah: boolean;
  santri_masbuk: string;
  santri_madol: string;
  catatan: string;
}

export default function SholatPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [santriAll, setSantriAll] = useState<SantriChoice[]>([]);
  const [records, setRecords] = useState<IbadahRecord[]>([]);
  const [usedNames, setUsedNames] = useState<string[]>([]);

  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [waktuSholat, setWaktuSholat] = useState<string>("Subuh");
  const [sholatTerkawal, setSholatTerkawal] = useState(true);
  const [masbukList, setMasbukList] = useState<string[]>([]);
  const [madolList, setMadolList] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadStatic = useCallback(async () => {
    const [meRes, sRes, recRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/master/santri?scope=all", { cache: "no-store" }),
      fetch("/api/ibadah?jenis=sholat", { cache: "no-store" }),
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
      `/api/ibadah?scope=used&jenis=sholat&tanggal=${encodeURIComponent(tanggal)}&waktu_sholat=${encodeURIComponent(waktuSholat)}`,
      { cache: "no-store" }
    );
    const data = await res.json();
    if (Array.isArray(data?.used_names)) setUsedNames(data.used_names);
  }, [tanggal, waktuSholat]);

  useEffect(() => {
    loadStatic();
  }, [loadStatic]);

  useEffect(() => {
    loadUsed();
  }, [loadUsed]);

  const canInput = user ? hasRole(user, "musyrif", "master_developer") : false;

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
          jenis: "sholat",
          tanggal,
          waktu_sholat: waktuSholat,
          sholat_berjamaah: sholatTerkawal,
          santri_masbuk_list: masbukList,
          santri_madol_list: madolList,
          catatan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal menyimpan laporan sholat.");
        return;
      }
      setMsg(`Pendampingan Sholat ${waktuSholat} berhasil dicatat.`);
      setMasbukList([]);
      setMadolList([]);
      setCatatan("");
      await Promise.all([loadStatic(), loadUsed()]);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Hapus catatan sholat ini?")) return;
    await fetch(`/api/ibadah?id=${id}`, { method: "DELETE" });
    await Promise.all([loadStatic(), loadUsed()]);
  }

  return (
    <AppShell
      title="Pendampingan Sholat"
      subtitle="Dropdown seluruh santri 3 angkatan (maks. 10 santri/kategori & anti-duplikat antar musyrif)"
    >
      <div className="grid gap-4 lg:grid-cols-5">
        {canInput && (
          <form onSubmit={handleSubmit} className="glass-card space-y-4 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Moon className="h-5 w-5 text-[#7e0f26] dark:text-amber-300" />
              <h2 className="text-base font-bold">Lapor Pendampingan Sholat</h2>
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
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">Pilih Waktu Sholat</label>
              <div className="grid grid-cols-3 gap-1.5">
                {WAKTU_SHOLAT_OPTIONS.map((w) => {
                  const active = waktuSholat === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWaktuSholat(w)}
                      className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                        active
                          ? "border-[#7e0f26] bg-[#7e0f26] text-white shadow-sm"
                          : "border-slate-200 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
              {usedNames.length > 0 && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {usedNames.length} santri sudah tercatat di Sholat {waktuSholat} hari ini (otomatis dikunci).
                </p>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <input
                type="checkbox"
                checked={sholatTerkawal}
                onChange={(e) => setSholatTerkawal(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                Sholat berjamaah terkawal
              </span>
            </label>

            <MultiSantriPicker
              label="Santri Masbuk (Opsional)"
              santriList={santriAll}
              selected={masbukList}
              onChange={setMasbukList}
              disabledNames={[...usedNames, ...madolList]}
              maxItems={10}
              placeholder="Cari santri masbuk (nama / kamar / kelas)..."
            />

            <MultiSantriPicker
              label="Santri Madol / Tidak Berjamaah (Opsional)"
              santriList={santriAll}
              selected={madolList}
              onChange={setMadolList}
              disabledNames={[...usedNames, ...masbukList]}
              maxItems={10}
              placeholder="Cari santri madol (nama / kamar / kelas)..."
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
              {saving ? "Menyimpan..." : `Simpan Sholat ${waktuSholat}`}
            </button>
          </form>
        )}

        <div className={`glass-card p-4 sm:p-5 ${canInput ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-base font-bold">Rekap Pendampingan Sholat</h2>
          <div className="mt-4 space-y-3">
            {records.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Belum ada laporan pendampingan sholat masuk.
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
                        {r.waktu_sholat && (
                          <span className="rounded-full bg-[#7e0f26]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#7e0f26] dark:bg-amber-400/15 dark:text-amber-300">
                            {r.waktu_sholat}
                          </span>
                        )}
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

                  <div className="mt-2 space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.sholat_berjamaah
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {r.sholat_berjamaah ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                      {r.sholat_berjamaah ? "Berjamaah terkawal" : "Belum terkawal penuh"}
                    </span>
                    {r.santri_masbuk && (
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                        Santri Masbuk: {r.santri_masbuk}
                      </p>
                    )}
                    {r.santri_madol && (
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        Madol / Tidak Berjamaah: {r.santri_madol}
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
    </AppShell>
  );
}
