"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search, X } from "lucide-react";

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
  group?: string;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  required?: boolean;
  className?: string;
  showGroupFilter?: boolean;
  groupFilterLabel?: string;
}

interface PopoverPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "-- Pilih --",
  searchPlaceholder = "Ketik nama, kamar, atau musyrif...",
  emptyText = "Data tidak ditemukan.",
  required = false,
  className = "",
  showGroupFilter = false,
  groupFilterLabel = "Semua Kamar",
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [pos, setPos] = useState<PopoverPos | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selected = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const groups = useMemo(() => {
    if (!showGroupFilter) return [];
    const set = new Set<string>();
    for (const o of options) {
      if (o.group) set.add(o.group);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [options, showGroupFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((o) => {
      if (groupFilter && o.group !== groupFilter) return false;
      if (!q) return true;
      const hay = `${o.label} ${o.sublabel || ""} ${o.keywords || ""} ${o.group || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query, groupFilter]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUp = spaceBelow < 230 && spaceAbove > spaceBelow;

    const width = Math.min(Math.max(rect.width, 240), vw - margin * 2);
    let left = rect.left;
    if (left + width > vw - margin) {
      left = Math.max(margin, vw - width - margin);
    }
    left = Math.max(margin, left);

    const maxHeight = Math.max(160, Math.min(320, openUp ? spaceAbove - 6 : spaceBelow - 6));
    const top = openUp ? Math.max(margin, rect.top - 6) : rect.bottom + 6;

    setPos({ top, left, width, maxHeight, openUp });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);

    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const dropdownContent =
    open && mounted && pos
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: pos.openUp ? undefined : `${pos.top}px`,
              bottom: pos.openUp ? `${window.innerHeight - pos.top}px` : undefined,
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              zIndex: 9999,
            }}
            className="overflow-hidden rounded-2xl border border-rose-200/90 bg-white shadow-2xl dark:border-white/20 dark:bg-[#1f0c14]"
          >
            <div className="space-y-1.5 border-b border-slate-100 p-2 dark:border-white/10">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#7e0f26] dark:border-white/15 dark:bg-white/10 dark:text-white"
                />
              </div>

              {showGroupFilter && groups.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setGroupFilter("")}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                      !groupFilter
                        ? "bg-[#7e0f26] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300"
                    }`}
                  >
                    {groupFilterLabel}
                  </button>
                  {groups.slice(0, 12).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroupFilter(groupFilter === g ? "" : g)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                        groupFilter === g
                          ? "bg-[#7e0f26] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                  {groups.length > 12 && (
                    <select
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold dark:border-white/15 dark:bg-[#2a101b] dark:text-white"
                    >
                      <option value="">Kamar lain...</option>
                      {groups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            <ul
              style={{ maxHeight: `${Math.max(120, pos.maxHeight - 54)}px` }}
              className="overflow-y-auto py-1 text-xs"
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-4 text-center text-slate-400">{emptyText}</li>
              ) : (
                filtered.slice(0, 150).map((o) => {
                  const active = o.value === value;
                  return (
                    <li key={o.value}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(o.value);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                          active
                            ? "bg-rose-50 font-bold text-[#7e0f26] dark:bg-rose-500/20 dark:text-amber-300"
                            : "text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-white/10"
                        }`}
                      >
                        <span className="truncate">{o.label}</span>
                        {o.sublabel && (
                          <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                            {o.sublabel}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
              {filtered.length > 150 && (
                <li className="px-3 py-1.5 text-center text-[10px] text-slate-400">
                  Menampilkan 150 dari {filtered.length} hasil — ketik lebih spesifik.
                </li>
              )}
            </ul>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          onChange={() => {}}
          required
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="glass-input flex w-full items-center justify-between gap-2 text-left text-sm"
      >
        <span className={selected ? "truncate font-medium text-slate-900 dark:text-white" : "truncate text-slate-400"}>
          {selected ? (
            <>
              {selected.label}
              {selected.sublabel ? (
                <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">
                  ({selected.sublabel})
                </span>
              ) : null}
            </>
          ) : (
            placeholder
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-white/15"
              title="Kosongkan pilihan"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className={`h-4 w-4 text-slate-500 transition ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {dropdownContent}
    </div>
  );
}
