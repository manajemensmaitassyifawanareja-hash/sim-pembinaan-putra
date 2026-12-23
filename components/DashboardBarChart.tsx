"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { getCurrentMonthWIB, getTodayWIB } from "@/lib/roles";

interface BarItem {
  key: string;
  label: string;
  count: number;
}

interface TrendItem {
  label: string;
  count: number;
}

export default function DashboardBarChart() {
  const [mode, setMode] = useState<"month" | "year">("month");
  const [month, setMonth] = useState(getCurrentMonthWIB());
  const [year, setYear] = useState(getTodayWIB().slice(0, 4));
  const [bars, setBars] = useState<BarItem[]>([]);
  const [trend, setTrend] = useState<TrendItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs =
      mode === "year"
        ? `mode=year&year=${encodeURIComponent(year)}`
        : `mode=month&month=${encodeURIComponent(month)}`;
    fetch(`/api/dashboard/rekap?${qs}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setBars(d.bars || []);
        setTrend(d.monthly_trend || []);
        setTotal(Number(d.total ?? 0));
      })
      .finally(() => setLoading(false));
  }, [mode, month, year]);

  const maxBar = Math.max(1, ...bars.map((b) => b.count));
  const maxTrend = Math.max(1, ...trend.map((t) => t.count));

  return (
    <section className="glass-card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-[var(--brand-primary)] p-2 text-white">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Grafik Batang Rekap {mode === "year" ? `Tahun ${year}` : `Bulan ${month}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total tercatat: <span className="font-bold text-[var(--brand-primary)] dark:text-[var(--brand-accent)]">{total} laporan</span> di semua modul admin
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white/70 p-0.5 text-xs font-bold dark:border-white/15 dark:bg-white/10">
            <button
              type="button"
              onClick={() => setMode("month")}
              className={`rounded-lg px-3 py-1 transition ${
                mode === "month"
                  ? "bg-[var(--brand-primary)] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Per Bulan
            </button>
            <button
              type="button"
              onClick={() => setMode("year")}
              className={`rounded-lg px-3 py-1 transition ${
                mode === "year"
                  ? "bg-[var(--brand-primary)] text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Per Tahun
            </button>
          </div>

          {mode === "month" ? (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="glass-input w-auto py-1.5 text-xs"
            />
          ) : (
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="glass-input w-auto py-1.5 text-xs"
            >
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Bar Chart per Modul */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">Memuat grafik batang...</div>
      ) : (
        <div className="rounded-2xl border border-rose-100/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
          <div className="flex h-48 items-end justify-between gap-2 sm:gap-3">
            {bars.map((b) => {
              const pct = b.count > 0 ? Math.max(8, Math.round((b.count / maxBar) * 100)) : 2;
              return (
                <div key={b.key} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    {b.count}
                  </span>
                  <div className="flex h-36 w-full items-end justify-center">
                    <div
                      title={`${b.label}: ${b.count}`}
                      className="w-full max-w-[38px] rounded-t-xl transition-all duration-300"
                      style={{
                        height: `${pct}%`,
                        background:
                          b.count > 0
                            ? "linear-gradient(180deg, var(--brand-accent) 0%, var(--brand-primary) 100%)"
                            : "rgba(148, 163, 184, 0.28)",
                      }}
                    />
                  </div>
                  <span className="truncate text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Yearly 12-Month Trend Bar Chart (hanya saat mode Per Tahun) */}
      {!loading && mode === "year" && trend.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-rose-100/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
          <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            Tren Laporan per Bulan — Tahun {year}
          </p>
          <div className="flex h-36 items-end justify-between gap-1.5">
            {trend.map((t) => {
              const pct = t.count > 0 ? Math.max(8, Math.round((t.count / maxTrend) * 100)) : 3;
              return (
                <div key={t.label} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {t.count}
                  </span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      title={`${t.label}: ${t.count}`}
                      className="w-full max-w-[28px] rounded-t-lg transition-all duration-300"
                      style={{
                        height: `${pct}%`,
                        backgroundColor:
                          t.count > 0 ? "var(--brand-primary)" : "rgba(148, 163, 184, 0.25)",
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {t.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
