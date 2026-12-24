"use client";

import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";

export interface SantriChoice {
  id: number;
  nama: string;
  nama_kamar: string;
  angkatan: number;
}

interface MultiSantriPickerProps {
  label: string;
  santriList: SantriChoice[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabledNames?: string[]; // sudah dipilih di kategori lain atau oleh musyrif lain di sesi yang sama
  maxItems?: number;
  placeholder?: string;
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export default function MultiSantriPicker({
  label,
  santriList,
  selected,
  onChange,
  disabledNames = [],
  maxItems = 10,
  placeholder = "Cari nama santri atau kamar...",
}: MultiSantriPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const blockedSet = useMemo(() => {
    const s = new Set<string>();
    for (const nm of disabledNames) s.add(norm(nm));
    for (const nm of selected) s.add(norm(nm));
    return s;
  }, [disabledNames, selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return santriList
      .filter((it) => {
        if (!q) return true;
        return (
          it.nama.toLowerCase().includes(q) ||
          it.nama_kamar.toLowerCase().includes(q) ||
          `kelas ${it.angkatan}`.includes(q) ||
          String(it.angkatan) === q
        );
      })
      .slice(0, 60);
  }, [santriList, query]);

  function addSantri(nama: string) {
    if (selected.length >= maxItems) return;
    if (blockedSet.has(norm(nama))) return;
    onChange([...selected, nama]);
    setQuery("");
  }

  function removeSantri(nama: string) {
    onChange(selected.filter((x) => x !== nama));
  }

  const reachedMax = selected.length >= maxItems;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {label}
        </label>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {selected.length}/{maxItems} santri
        </span>
      </div>

      {/* Selected chips */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((nm) => (
            <span
              key={nm}
              className="inline-flex items-center gap-1 rounded-full bg-[#7e0f26]/10 px-2.5 py-1 text-[11px] font-bold text-[#7e0f26] dark:bg-amber-400/15 dark:text-amber-200"
            >
              {nm}
              <button
                type="button"
                onClick={() => removeSantri(nm)}
                className="rounded-full p-0.5 hover:bg-rose-200/70 dark:hover:bg-white/15"
                title="Hapus"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Toggle button */}
      {!open && !reachedMax && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white/70 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-[#7e0f26] hover:text-[#7e0f26] dark:border-white/20 dark:bg-white/5 dark:text-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Nama Santri
        </button>
      )}

      {reachedMax && (
        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Batas maksimal {maxItems} santri tercapai.
        </p>
      )}

      {/* Searchable dropdown panel */}
      {open && !reachedMax && (
        <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 shadow-lg dark:border-white/15 dark:bg-[#210d16]">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                className="glass-input py-1.5 pl-8 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
              className="rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Selesai
            </button>
          </div>

          <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-slate-500">Santri tidak ditemukan.</p>
            ) : (
              filtered.map((s) => {
                const isBlocked = blockedSet.has(norm(s.nama));
                if (isBlocked) {
                  return (
                    <div
                      key={s.id}
                      className="flex cursor-not-allowed items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] text-slate-400 opacity-70"
                    >
                      <span className="truncate">
                        {s.nama} • {s.nama_kamar} (Kls {s.angkatan})
                      </span>
                      <span className="ml-2 shrink-0 rounded-md bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold text-slate-500 dark:bg-white/10">
                        Sudah dipilih
                      </span>
                    </div>
                  );
                }
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => addSantri(s.nama)}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition hover:bg-rose-50 dark:hover:bg-white/10"
                  >
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {s.nama}
                    </span>
                    <span className="ml-2 shrink-0 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {s.nama_kamar} • Kls {s.angkatan}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
