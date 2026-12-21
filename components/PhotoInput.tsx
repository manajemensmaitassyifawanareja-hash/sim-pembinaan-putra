"use client";

import { useState } from "react";
import { Camera, Link as LinkIcon, Loader2, X } from "lucide-react";
import { compressImageToDataUrl } from "@/lib/image";

interface PhotoInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
}

export default function PhotoInput({ label, value, onChange, required = false }: PhotoInputProps) {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr("");
    setLoading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 900, 0.65);
      onChange(dataUrl);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Gagal memproses foto.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        <div className="inline-flex rounded-lg border border-slate-200/80 bg-white/60 p-0.5 text-xs dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              mode === "upload"
                ? "bg-sky-500 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Kamera/File
          </button>
          <button
            type="button"
            onClick={() => setMode("url")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              mode === "url"
                ? "bg-sky-500 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Tautan URL
          </button>
        </div>
      </div>

      {mode === "upload" ? (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-300/80 bg-sky-50/50 px-4 py-5 text-center transition hover:bg-sky-50/80 dark:border-sky-400/30 dark:bg-sky-950/20 dark:hover:bg-sky-950/35">
          {loading ? (
            <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
          ) : (
            <Camera className="h-6 w-6 text-sky-500" />
          )}
          <span className="mt-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
            {loading ? "Mengompresi foto..." : "Ambil foto atau pilih dari galeri"}
          </span>
          <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Otomatis dikompresi ringan agar cepat diunggah
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFile}
          />
        </label>
      ) : (
        <div className="relative">
          <LinkIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="url"
            value={value.startsWith("data:") ? "" : value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://contoh-link-foto.jpg"
            className="glass-input pl-9"
          />
        </div>
      )}

      {err && <p className="text-xs font-medium text-rose-500">{err}</p>}

      {value && (
        <div className="relative inline-block overflow-hidden rounded-2xl border border-white/70 bg-white/40 p-1 shadow-sm dark:border-white/15">
          <img
            src={value}
            alt="Pratinjau foto"
            className="max-h-48 w-auto rounded-xl object-cover"
          />
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute right-2 top-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-rose-600"
            title="Hapus foto"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
