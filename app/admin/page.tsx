"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import AppShell from "@/components/AppShell";
import { useBrand } from "@/components/BrandProvider";
import { DEFAULT_LOGO_DATA_URI } from "@/lib/logo-asset";
import {
  ADMIN_MODULES,
  buildTemplateWorkbook,
  expandMergedCells,
  parseKamarDanMusyrif,
  type AdminModuleKey,
} from "@/lib/templates";
import {
  ALL_ROLES,
  canAccessAdmin,
  getCurrentMonthWIB,
  getTodayWIB,
  ROLE_LABEL,
  type RoleCode,
  type SessionUser,
} from "@/lib/roles";
import {
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  AlertTriangle,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";

interface GenericRow {
  [key: string]: unknown;
}

interface MatrixRow {
  kamar_id: number;
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
  days_done: number[];
  total_hari: number;
  days_in_month: number;
  persen: number;
}

export default function AdminPage() {
  const { branding } = useBrand();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [activeMod, setActiveMod] = useState<AdminModuleKey>("santri");
  const [records, setRecords] = useState<GenericRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Reference lists for modals & manual input
  const [kamarList, setKamarList] = useState<{ id: number; nama_kamar: string; angkatan: number; musyrif_id?: number | null; nama_musyrif?: string | null }[]>([]);
  const [guruList, setGuruList] = useState<{ id: number; nama: string; angkatan_binaan: number | null }[]>([]);
  const [santriRef, setSantriRef] = useState<{ id: number; nama: string; kamar_id: number | null; angkatan: number }[]>([]);

  // Monthly 5R Matrix
  const [month, setMonth] = useState(getCurrentMonthWIB());
  const [periodMode, setPeriodMode] = useState<"all" | "month" | "year">("all");
  const [periodYear, setPeriodYear] = useState(getTodayWIB().slice(0, 4));
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [matrix, setMatrix] = useState<MatrixRow[]>([]);

  // Search & Filter
  const [q, setQ] = useState("");
  const [fAngkatan, setFAngkatan] = useState("");
  const [fKamar, setFKamar] = useState("");
  const [fMusyrif, setFMusyrif] = useState("");
  const [fStatus, setFStatus] = useState("");

  // Import state
  const [sheetUrl, setSheetUrl] = useState("");
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [contactOnlyMode, setContactOnlyMode] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const [importing, setImporting] = useState(false);

  // Edit modal state (santri / guru / ruangan)
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, unknown>>({});
  const [editRoles, setEditRoles] = useState<RoleCode[]>([]);
  const [editMsg, setEditMsg] = useState("");

  // Manual Input Modal (semua 12 modul)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState<Record<string, string>>({});
  const [manualMsg, setManualMsg] = useState("");

  // Selection & Delete state (semua 12 modul)
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [actionMsg, setActionMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [deleteModal, setDeleteModal] = useState<{
    open: boolean;
    mode: "single" | "selected" | "all";
    targetIds: number[];
    targetLabel: string;
  }>({ open: false, mode: "single", targetIds: [], targetLabel: "" });
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadRefs = useCallback(async () => {
    const [kRes, uRes, sRes] = await Promise.all([
      fetch("/api/master/kamar", { cache: "no-store" }),
      fetch("/api/master/users", { cache: "no-store" }),
      fetch("/api/master/santri", { cache: "no-store" }),
    ]);
    if (kRes.ok) {
      const d = await kRes.json();
      setKamarList(d.kamar || []);
    }
    if (uRes.ok) {
      const d = await uRes.json();
      setGuruList(d.users || []);
    }
    if (sRes.ok) {
      const d = await sRes.json();
      setSantriRef(d.santri || []);
    }
  }, []);

  const loadModule = useCallback(async (mod: AdminModuleKey, mon: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/records?module=${mod}&month=${encodeURIComponent(mon)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setRecords(data.records || []);
      if (mod === "rekap_5r") {
        setMatrix(data.matrix || []);
        setDaysInMonth(Number(data.days_in_month || 31));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .finally(() => setLoadingUser(false));
  }, []);

  useEffect(() => {
    if (user && canAccessAdmin(user)) {
      loadRefs();
      loadModule(activeMod, month);
    }
  }, [user, activeMod, month, loadRefs, loadModule]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return records.filter((r) => {
      if (periodMode !== "all") {
        const rawDate = String(r.tanggal ?? r.tanggal_masuk ?? r.created_at ?? "").slice(0, 10);
        if (rawDate) {
          if (periodMode === "month" && !rawDate.startsWith(month)) return false;
          if (periodMode === "year" && !rawDate.startsWith(periodYear)) return false;
        }
      }
      if (fAngkatan && String(r.angkatan ?? r.angkatan_binaan ?? "") !== fAngkatan) return false;
      if (fMusyrif && String(r.nama_musyrif ?? "") !== fMusyrif) return false;
      if (fKamar && String(r.nama_kamar ?? "") !== fKamar) return false;
      if (fStatus) {
        const st = String(r.status ?? r.status_penanganan ?? r.status_sarpras ?? r.status_approval ?? "");
        if (st !== fStatus) return false;
      }
      if (term) {
        const hay = Object.values(r).map((v) => String(v ?? "")).join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [records, q, fAngkatan, fKamar, fMusyrif, fStatus, periodMode, month, periodYear]);

  function handleDownloadTemplate() {
    const wb = buildTemplateWorkbook(activeMod);
    XLSX.writeFile(wb, `template-${activeMod}.xlsx`);
  }

  function handleExportData() {
    const ws = XLSX.utils.json_to_sheet(filtered);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeMod.slice(0, 31));
    XLSX.writeFile(wb, `export-${activeMod}-${getTodayWIB()}.xlsx`);
  }

  function handleExportMonthly5R() {
    const exportRows = matrix.map((row) => {
      const obj: Record<string, string | number> = {
        Kamar: row.nama_kamar,
        Angkatan: row.angkatan,
        Musyrif: row.nama_musyrif,
      };
      for (let d = 1; d <= daysInMonth; d++) {
        obj[String(d)] = row.days_done.includes(d) ? "✓" : "";
      }
      obj["Total Hari"] = row.total_hari;
      obj["Persentase (%)"] = row.persen;
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `5R_${month}`);
    XLSX.writeFile(wb, `rekap-5r-bulanan-${month}.xlsx`);
  }

  function parseMatrixToPreview(aoa: string[][], sheetName: string) {
    const fallbackAng = sheetName.includes("11") ? 11 : sheetName.includes("12") ? 12 : 10;
    // Detect PEMETAAN KAMAR style if activeMod === 'ruangan'
    if (activeMod === "ruangan") {
      const parsed: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      for (const row of aoa) {
        for (const cell of row) {
          const item = parseKamarDanMusyrif(cell, fallbackAng);
          if (item && !seen.has(item.nama_kamar)) {
            seen.add(item.nama_kamar);
            parsed.push(item as unknown as Record<string, unknown>);
          }
        }
      }
      if (parsed.length > 0) return parsed;
    }

    // Standard header-based parsing
    const nonEmpty = aoa.filter((row) => row.some((c) => String(c || "").trim() !== ""));
    if (nonEmpty.length < 2) return [];
    const headers = nonEmpty[0].map((h) => String(h || "").trim().toLowerCase().replace(/\s+/g, "_"));
    return nonEmpty.slice(1).map((row) => {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = row[i] ?? "";
      });
      return obj;
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMsg("");
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    let combined: Record<string, unknown>[] = [];
    for (const name of wb.SheetNames) {
      const aoa = expandMergedCells(wb.Sheets[name]);
      combined = combined.concat(parseMatrixToPreview(aoa, name));
    }
    setPreviewRows(combined.slice(0, 500));
    setImportMsg(`Berhasil membaca ${combined.length} baris dari ${wb.SheetNames.length} tab. Cek pratinjau lalu klik Impor.`);
    e.target.value = "";
  }

  async function handleFetchGoogleSheet() {
    if (!sheetUrl.trim()) return;
    setImportMsg("Mengambil Google Sheets...");
    const res = await fetch("/api/admin/fetch-sheet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: sheetUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      setImportMsg(data?.error || "Gagal mengambil Google Sheets.");
      return;
    }
    let combined: Record<string, unknown>[] = [];
    for (const sh of data.sheets || []) {
      combined = combined.concat(parseMatrixToPreview(sh.rows || [], sh.name || ""));
    }
    setPreviewRows(combined.slice(0, 500));
    setImportMsg(`Berhasil membaca ${combined.length} baris dari Google Sheets. Klik Impor untuk menyimpan.`);
  }

  async function handleConfirmImport() {
    if (!previewRows.length) return;
    setImporting(true);
    setImportMsg("");
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module: activeMod,
          rows: previewRows,
          contact_only_mode: contactOnlyMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportMsg(data?.error || "Gagal mengimpor.");
      } else {
        setImportMsg(`Selesai! Ditambah: ${data.inserted}, Diperbarui: ${data.updated}, Dilewati: ${data.skipped}.`);
        setPreviewRows([]);
        await loadRefs();
        await loadModule(activeMod, month);
      }
    } finally {
      setImporting(false);
    }
  }

  function openEditModal(row: GenericRow) {
    setEditMsg("");
    setEditForm({ ...row, password: "" });
    if (activeMod === "guru") {
      const r1 = String(row.role_utama || "musyrif") as RoleCode;
      const r2 = row.role_tambahan ? (String(row.role_tambahan) as RoleCode) : null;
      setEditRoles(r2 && r2 !== r1 ? [r1, r2] : [r1]);
    }
    setEditOpen(true);
  }

  function toggleRoleSelection(code: RoleCode) {
    setEditRoles((prev) => {
      if (prev.includes(code)) return prev.filter((x) => x !== code);
      if (prev.length >= 2) return prev; // maksimal 2 amanah
      return [...prev, code];
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setEditMsg("");
    let endpoint = "";
    let payload: Record<string, unknown> = {};
    if (activeMod === "santri") {
      endpoint = "/api/master/santri";
      payload = {
        id: Number(editForm.id),
        nis: editForm.nis || "",
        nama: editForm.nama || "",
        kamar_id: editForm.kamar_id ? Number(editForm.kamar_id) : null,
        angkatan: Number(editForm.angkatan || 10),
        nama_ortu: editForm.nama_ortu || "",
        no_wa_ortu: editForm.no_wa_ortu || "",
        riwayat_medis: editForm.riwayat_medis || "",
      };
    } else if (activeMod === "guru") {
      endpoint = "/api/master/users";
      payload = {
        id: Number(editForm.id),
        nama: editForm.nama || "",
        email: editForm.email || "",
        password: editForm.password || "",
        roles: editRoles,
        angkatan_binaan: editForm.angkatan_binaan ? Number(editForm.angkatan_binaan) : null,
        is_active: Number(editForm.is_active ?? 1),
      };
    } else if (activeMod === "ruangan") {
      endpoint = "/api/master/kamar";
      payload = {
        id: Number(editForm.id),
        nama_kamar: editForm.nama_kamar || "",
        angkatan: Number(editForm.angkatan || 10),
        musyrif_id: editForm.musyrif_id ? Number(editForm.musyrif_id) : null,
      };
    } else {
      endpoint = "/api/admin/records";
      payload = {
        ...editForm,
        module: activeMod,
        id: Number(editForm.id),
      };
    }

    const res = await fetch(endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setEditMsg(data?.error || "Gagal memperbarui data.");
      return;
    }
    setEditOpen(false);
    setActionMsg({ type: "ok", text: `Data ${meta.label} berhasil diperbarui.` });
    await loadRefs();
    await loadModule(activeMod, month);
  }

  function toggleRowSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = filtered
      .map((r) => Number(r.id))
      .filter((id) => Number.isInteger(id) && id > 0);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  }

  function openDeleteSingle(row: GenericRow) {
    const id = Number(row.id);
    if (!id) return;
    const label = String(
      row.nama || row.judul || row.nama_kamar || row.nama_santri || row.tanggal || `#${id}`
    );
    setDeleteConfirmText("");
    setDeleteModal({ open: true, mode: "single", targetIds: [id], targetLabel: label });
  }

  function openDeleteSelected() {
    if (selectedIds.length === 0) return;
    setDeleteConfirmText("");
    setDeleteModal({
      open: true,
      mode: "selected",
      targetIds: selectedIds,
      targetLabel: `${selectedIds.length} baris terpilih`,
    });
  }

  function openDeleteAll() {
    setDeleteConfirmText("");
    setDeleteModal({
      open: true,
      mode: "all",
      targetIds: [],
      targetLabel: `SEMUA data (${records.length} baris) di ${meta.label}`,
    });
  }

  async function handleConfirmDelete() {
    if (deleteModal.mode === "all" && deleteConfirmText.trim().toUpperCase() !== "HAPUS") {
      return;
    }
    setDeleting(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/admin/records", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          deleteModal.mode === "all"
            ? { module: activeMod, deleteAll: true }
            : { module: activeMod, ids: deleteModal.targetIds }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg({ type: "err", text: data?.error || "Gagal menghapus data." });
      } else {
        const extra =
          Number(data?.protectedCount ?? 0) > 0
            ? ` (${data.protectedCount} data sensitif/akun aktif tetap dilindungi.)`
            : "";
        setActionMsg({
          type: "ok",
          text: `Berhasil menghapus ${data.deleted ?? 0} data dari ${meta.label}.${extra}`,
        });
        setSelectedIds([]);
        await loadRefs();
        await loadModule(activeMod, month);
      }
      setDeleteModal({ open: false, mode: "single", targetIds: [], targetLabel: "" });
      setDeleteConfirmText("");
    } catch {
      setActionMsg({ type: "err", text: "Terjadi gangguan jaringan saat menghapus data." });
    } finally {
      setDeleting(false);
    }
  }

  function openManualModal() {
    setManualMsg("");
    const meta = ADMIN_MODULES.find((m) => m.key === activeMod);
    const initial: Record<string, string> = {};
    (meta?.headers || []).forEach((h) => {
      if (h === "tanggal" || h === "tanggal_masuk") initial[h] = getTodayWIB();
      else if (h === "angkatan") initial[h] = "10";
      else if (h === "sudah_dibersihkan" || h === "sholat_berjamaah" || h === "belajar_malam" || h === "persiapan_sekolah") initial[h] = "1";
      else if (h === "is_sensitif") initial[h] = "0";
      else initial[h] = "";
    });
    setManualForm(initial);
    setManualOpen(true);
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    setManualMsg("");
    const res = await fetch("/api/admin/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module: activeMod,
        rows: [manualForm],
        contact_only_mode: false,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setManualMsg(data?.error || "Gagal menyimpan data manual.");
      return;
    }
    setManualOpen(false);
    await loadRefs();
    await loadModule(activeMod, month);
  }

  const musyrifRoomCount = useMemo(() => {
    const m = new Map<number, number>();
    for (const k of kamarList) {
      if (k.musyrif_id) {
        m.set(k.musyrif_id, (m.get(k.musyrif_id) ?? 0) + 1);
      }
    }
    return m;
  }, [kamarList]);
  const kamarOptionsFiltered = useMemo(() => {
    if (!fMusyrif) return kamarList;
    return kamarList.filter((k) => String(k.nama_musyrif ?? "") === fMusyrif);
  }, [kamarList, fMusyrif]);

  if (loadingUser) {
    return (
      <AppShell title="Panel Admin" subtitle="Memeriksa hak akses...">
        <div className="glass-card p-6 text-center text-sm">Memuat...</div>
      </AppShell>
    );
  }

  if (!user || !canAccessAdmin(user)) {
    return (
      <AppShell title="Panel Admin" subtitle="Khusus Admin Pembinaan & Master Developer">
        <div className="glass-card mx-auto max-w-lg p-8 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
          <h2 className="mt-3 text-lg font-extrabold">403 — Akses Ditolak</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Halaman Panel Admin hanya dapat diakses oleh Admin Pembinaan &amp; Master Developer.
          </p>
        </div>
      </AppShell>
    );
  }

  const meta = ADMIN_MODULES.find((m) => m.key === activeMod) ?? ADMIN_MODULES[0];
  const canEditRows = true;
  const visibleIds = filtered
    .map((r) => Number(r.id))
    .filter((id) => Number.isInteger(id) && id > 0);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  return (
    <AppShell
      title="Panel Admin Pembinaan (12 Modul)"
      subtitle="Edit data, pencarian & filter cepat, impor multi-tab Excel/Google Sheets, input manual lengkap, dan matriks 5R bulanan"
    >
      <div className="space-y-4">
        {/* Print Header (only visible on print / Save PDF) */}
        <div className="print-only mb-4 border-b-2 border-[#7e0f26] pb-3">
          <div className="flex items-center gap-3">
            <img src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }} alt={branding.app_name} className="h-12 w-12 object-contain" />
            <div>
              <h1 className="text-lg font-extrabold text-[#7e0f26]">{branding.app_name}</h1>
              <p className="text-xs text-slate-600">{branding.slogan}</p>
              <p className="text-xs font-semibold text-slate-800">
                Rekap {meta.label} — Periode {periodMode === "year" ? `Tahun ${periodYear}` : periodMode === "month" ? `Bulan ${month}` : "Semua Waktu"}
              </p>
            </div>
          </div>
        </div>

        {/* 12 Module Tabs */}
        <div className="no-print glass-card flex flex-wrap gap-1.5 p-2.5">
          {ADMIN_MODULES.map((m) => {
            const active = activeMod === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setActiveMod(m.key);
                  setPreviewRows([]);
                  setImportMsg("");
                  setSelectedIds([]);
                  setActionMsg(null);
                  setQ("");
                  setFAngkatan("");
                  setFKamar("");
                  setFMusyrif("");
                  setFStatus("");
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[var(--brand-primary)] text-white shadow-sm"
                    : "bg-white/60 text-slate-700 hover:bg-white dark:bg-white/10 dark:text-slate-200"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Module Toolbar: Search, Filter, Input Manual, Template, Export */}
        <section className="no-print glass-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold">{meta.label}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{meta.description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={openManualModal} className="glass-btn-primary px-3 py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Input Manual
              </button>
              <button type="button" onClick={handleDownloadTemplate} className="glass-btn-secondary px-3 py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" />
                Template .xlsx
              </button>
              <button type="button" onClick={handleExportData} className="glass-btn-secondary px-3 py-1.5 text-xs">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export .xlsx
              </button>
              <button type="button" onClick={() => window.print()} className="glass-btn-secondary px-3 py-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                Cetak Rekap
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={openDeleteSelected}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Terpilih ({selectedIds.length})
                </button>
              )}
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={openDeleteAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Semua
                </button>
              )}
            </div>
          </div>

          {actionMsg && (
            <div
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold ${
                actionMsg.type === "ok"
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
                  : "bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
              }`}
            >
              <span>{actionMsg.text}</span>
              <button type="button" onClick={() => setActionMsg(null)} className="ml-2 opacity-70 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-100/80 bg-white/55 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5">
            <span className="font-bold text-slate-600 dark:text-slate-300">Rekap Periode:</span>
            <select
              className="glass-input w-auto py-1 text-xs"
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as "all" | "month" | "year")}
            >
              <option value="all">Semua Waktu</option>
              <option value="month">Per Bulan</option>
              <option value="year">Per Tahun</option>
            </select>
            {periodMode === "month" && (
              <input
                type="month"
                className="glass-input w-auto py-1 text-xs"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            )}
            {periodMode === "year" && (
              <select
                className="glass-input w-auto py-1 text-xs"
                value={periodYear}
                onChange={(e) => setPeriodYear(e.target.value)}
              >
                {[2024, 2025, 2026, 2027, 2028].map((y) => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>
            )}
            <span className="ml-auto text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Menampilkan {filtered.length} baris
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                className="glass-input pl-9 text-xs"
                placeholder="Cari nama / NIS / email / kamar..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <select className="glass-input text-xs" value={fAngkatan} onChange={(e) => setFAngkatan(e.target.value)}>
              <option value="">Semua Angkatan</option>
              <option value="10">Kelas 10</option>
              <option value="11">Kelas 11</option>
              <option value="12">Kelas 12</option>
            </select>
            <select
              className="glass-input text-xs"
              value={fMusyrif}
              onChange={(e) => {
                setFMusyrif(e.target.value);
                setFKamar("");
              }}
            >
              <option value="">Semua Musyrif</option>
              {guruList.map((g) => {
                const cnt = musyrifRoomCount.get(g.id) ?? 0;
                return (
                  <option key={g.id} value={g.nama}>
                    {g.nama} ({cnt}/4 kamar)
                  </option>
                );
              })}
            </select>
            <select className="glass-input text-xs" value={fKamar} onChange={(e) => setFKamar(e.target.value)}>
              <option value="">Semua Kamar</option>
              {kamarOptionsFiltered.map((k) => (
                <option key={k.id} value={k.nama_kamar}>
                  {k.nama_kamar}{k.nama_musyrif ? ` (${k.nama_musyrif})` : ""}
                </option>
              ))}
            </select>
            <select className="glass-input text-xs" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">Semua Status</option>
              <option value="menunggu">Menunggu</option>
              <option value="diambil">Diambil</option>
              <option value="dilaporkan">Dilaporkan</option>
              <option value="diproses">Diproses</option>
              <option value="selesai">Selesai</option>
              <option value="rawat_uks">Rawat UKS</option>
              <option value="sembuh">Sembuh</option>
              <option value="aman">Aman</option>
            </select>
          </div>

          {/* Import Excel / Google Sheets */}
          <div className="grid gap-2 border-t border-rose-100/80 pt-3 lg:grid-cols-12 dark:border-white/10">
            <label className="glass-btn-secondary cursor-pointer px-3 py-2 text-xs lg:col-span-3">
              <Upload className="h-3.5 w-3.5" />
              Upload Excel / CSV
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileUpload} />
            </label>
            <input
              className="glass-input text-xs lg:col-span-6"
              placeholder="Tempel tautan Google Sheets publik (docs.google.com/spreadsheets/d/...)"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
            />
            <button type="button" onClick={handleFetchGoogleSheet} className="glass-btn-accent px-3 py-2 text-xs lg:col-span-3">
              Ambil Google Sheets
            </button>
          </div>

          {activeMod === "santri" && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={contactOnlyMode}
                onChange={(e) => setContactOnlyMode(e.target.checked)}
                className="h-4 w-4 rounded accent-[#7e0f26]"
              />
              Mode Update Kontak/NIS saja (jangan timpa kamar)
            </label>
          )}

          {importMsg && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
              {importMsg}
            </p>
          )}

          {previewRows.length > 0 && (
            <div className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50/40 p-3 dark:border-amber-400/25 dark:bg-amber-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">Pratinjau {previewRows.length} baris siap impor</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setPreviewRows([])} className="glass-btn-secondary px-2.5 py-1 text-xs">
                    Batal
                  </button>
                  <button type="button" onClick={handleConfirmImport} disabled={importing} className="glass-btn-primary px-3 py-1 text-xs">
                    {importing ? "Mengimpor..." : `Konfirmasi Impor (${previewRows.length})`}
                  </button>
                </div>
              </div>
              <div className="max-h-40 overflow-auto text-[11px]">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-amber-200">
                      {Object.keys(previewRows[0]).slice(0, 6).map((k) => (
                        <th key={k} className="px-2 py-1 font-bold">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.slice(0, 8).map((r, i) => (
                      <tr key={i} className="border-b border-amber-100/70">
                        {Object.keys(previewRows[0]).slice(0, 6).map((k) => (
                          <td key={k} className="px-2 py-1">{String(r[k] ?? "")}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Matriks Kepatuhan 5R Bulanan (khusus tab rekap_5r) */}
        {activeMod === "rekap_5r" && (
          <section className="glass-card space-y-3 p-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold">Matriks Kepatuhan 5R Bulanan</h3>
                <input
                  type="month"
                  className="glass-input w-auto py-1 text-xs"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={handleExportMonthly5R} className="glass-btn-secondary px-3 py-1.5 text-xs">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export Excel Bulanan
                </button>
                <button type="button" onClick={() => window.print()} className="glass-btn-primary px-3 py-1.5 text-xs">
                  <Printer className="h-3.5 w-3.5" />
                  Cetak / Save PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[var(--brand-primary)] text-white">
                    <th className="sticky left-0 z-10 bg-[var(--brand-primary)] px-2 py-1.5 text-left">Kamar</th>
                    <th className="px-2 py-1.5 text-left">Musyrif</th>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                      <th key={d} className="min-w-[22px] px-0.5 py-1.5 text-center">{d}</th>
                    ))}
                    <th className="px-2 py-1.5 text-center">Hari</th>
                    <th className="px-2 py-1.5 text-center">%</th>
                  </tr>
                </thead>
                <tbody>
                  {matrix.map((row) => (
                    <tr key={row.kamar_id} className="border-b border-rose-100/70 dark:border-white/10">
                      <td className="sticky left-0 bg-white/95 px-2 py-1 font-bold dark:bg-[#1b0a11]">
                        {row.nama_kamar}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1">{row.nama_musyrif}</td>
                      {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                        const ok = row.days_done.includes(d);
                        return (
                          <td
                            key={d}
                            className={`px-0.5 py-1 text-center font-bold ${
                              ok
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                                : "text-slate-300"
                            }`}
                          >
                            {ok ? "✓" : "·"}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1 text-center font-bold">{row.total_hari}</td>
                      <td className="px-2 py-1 text-center font-extrabold">{row.persen}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Data Table */}
        <section className="no-print glass-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--brand-primary)] text-[11px] uppercase text-white">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua data yang tampil"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-amber-400"
                    />
                  </th>
                  <th className="px-3 py-2.5">Data</th>
                  <th className="px-3 py-2.5">Detail</th>
                  {canEditRows && <th className="w-36 px-3 py-2.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100/70 dark:divide-white/10">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Memuat data {meta.label}...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada data untuk filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r, idx) => {
                    const rowId = Number(r.id ?? 0);
                    const isChecked = rowId > 0 && selectedIds.includes(rowId);
                    return (
                    <tr
                      key={String(r.id ?? idx)}
                      className={
                        isChecked
                          ? "bg-rose-50/70 dark:bg-rose-500/10"
                          : "hover:bg-white/40 dark:hover:bg-white/5"
                      }
                    >
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Pilih baris ${idx + 1}`}
                          checked={isChecked}
                          onChange={() => rowId > 0 && toggleRowSelect(rowId)}
                          className="h-3.5 w-3.5 cursor-pointer rounded accent-[#7e0f26]"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-900 dark:text-white">
                        {activeMod === "santri" && `${r.nama} (${r.nis || "Tanpa NIS"})`}
                        {activeMod === "guru" && `${r.nama}`}
                        {activeMod === "ruangan" && `Kamar ${r.nama_kamar} (Kls ${r.angkatan})`}
                        {activeMod === "sop" && `${r.judul}`}
                        {activeMod === "rekap_5r" && `${r.tanggal} · ${r.nama_kamar}`}
                        {activeMod === "ibadah" && `${r.tanggal} · ${r.nama_musyrif}`}
                        {activeMod === "room_visit" && `${r.tanggal} · ${r.nama_kamar}`}
                        {activeMod === "f2f" && `${r.tanggal} · ${r.nama_santri}`}
                        {activeMod === "ortu" && `${r.tanggal} · ${r.nama_santri}`}
                        {activeMod === "kesehatan" && `${r.tanggal} · ${r.nama_santri}`}
                        {activeMod === "paket" && `${r.tanggal_masuk} · ${r.nama_santri}`}
                        {activeMod === "laundry" && `${r.tanggal} · ${r.nama_santri}`}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                        {activeMod === "santri" && `Kamar: ${r.nama_kamar} · Musyrif: ${r.nama_musyrif || "-"} · Kls ${r.angkatan} · Ortu: ${r.nama_ortu || "-"} (${r.no_wa_ortu || "-"})`}
                        {activeMod === "guru" && `${r.email} · ${ROLE_LABEL[String(r.role_utama)] ?? r.role_utama}${r.role_tambahan ? ` + ${ROLE_LABEL[String(r.role_tambahan)] ?? r.role_tambahan}` : ""}${r.angkatan_binaan ? ` · Kls ${r.angkatan_binaan}` : ""}`}
                        {activeMod === "ruangan" && `Musyrif: ${r.nama_musyrif} · ${r.jumlah_santri} santri`}
                        {activeMod === "sop" && `${r.kategori} · ${r.versi} · ${r.status_approval}`}
                        {activeMod === "rekap_5r" && `Musyrif: ${r.nama_musyrif} · ${Number(r.sudah_dibersihkan) === 1 ? "Bersih" : "Belum"} · ${r.catatan || "-"}`}
                        {activeMod === "ibadah" && `Sholat: ${r.sholat_berjamaah ? "✓" : "-"} · Belajar: ${r.belajar_malam ? "✓" : "-"} · Sekolah: ${r.persiapan_sekolah ? "✓" : "-"} · ${r.catatan || ""}`}
                        {activeMod === "room_visit" && `Status: ${r.status_sarpras} · Temuan: ${r.temuan_sarpras || "-"}`}
                        {activeMod === "f2f" && `${r.topik} ${Number(r.is_sensitif) === 1 ? "🔒" : ""}`}
                        {activeMod === "ortu" && `${r.media}: ${r.isi_laporan}`}
                        {activeMod === "kesehatan" && `${r.keluhan} · Status: ${r.status_penanganan} · Obat: ${r.tindakan_obat || "-"}`}
                        {activeMod === "paket" && `${r.ekspedisi || "-"} · ${r.jenis_paket || "-"} · Status: ${r.status}`}
                        {activeMod === "laundry" && `${r.jenis_keluhan}: ${r.deskripsi} · Status: ${r.status}${r.tindak_lanjut ? ` · TL: ${r.tindak_lanjut}` : ""}`}
                      </td>
                      {canEditRows && (
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white/80 px-2 py-1 text-[11px] font-bold text-[#7e0f26] hover:bg-rose-50 dark:border-white/15 dark:bg-white/10 dark:text-amber-300"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteSingle(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200"
                            >
                              <Trash2 className="h-3 w-3" />
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal Edit Master Utama (Santri / Guru / Ruangan) */}
      {editOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Edit Data {meta.label}</h3>
              <button onClick={() => setEditOpen(false)} className="rounded-lg p-1 hover:bg-slate-200/60">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              {activeMod === "santri" && (
                <>
                  <input className="glass-input" placeholder="NIS" value={String(editForm.nis ?? "")} onChange={(e) => setEditForm({ ...editForm, nis: e.target.value })} />
                  <input className="glass-input" placeholder="Nama Santri" value={String(editForm.nama ?? "")} onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <select className="glass-input" value={String(editForm.angkatan ?? "10")} onChange={(e) => setEditForm({ ...editForm, angkatan: e.target.value })}>
                      <option value="10">Kelas 10</option>
                      <option value="11">Kelas 11</option>
                      <option value="12">Kelas 12</option>
                    </select>
                    <select className="glass-input" value={String(editForm.kamar_id ?? "")} onChange={(e) => setEditForm({ ...editForm, kamar_id: e.target.value })}>
                      <option value="">-- Tanpa Kamar --</option>
                      {kamarList.map((k) => <option key={k.id} value={k.id}>{k.nama_kamar}</option>)}
                    </select>
                  </div>
                  <input className="glass-input" placeholder="Nama Orang Tua" value={String(editForm.nama_ortu ?? "")} onChange={(e) => setEditForm({ ...editForm, nama_ortu: e.target.value })} />
                  <input className="glass-input" placeholder="No. WA Orang Tua (08...)" value={String(editForm.no_wa_ortu ?? "")} onChange={(e) => setEditForm({ ...editForm, no_wa_ortu: e.target.value })} />
                  <textarea className="glass-input" rows={2} placeholder="Riwayat Medis / Alergi" value={String(editForm.riwayat_medis ?? "")} onChange={(e) => setEditForm({ ...editForm, riwayat_medis: e.target.value })} />
                </>
              )}

              {activeMod === "guru" && (
                <>
                  <input className="glass-input" placeholder="Nama Ustadz" value={String(editForm.nama ?? "")} onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })} required />
                  <input className="glass-input" type="email" placeholder="Email asli (ganti email placeholder)" value={String(editForm.email ?? "")} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} required />
                  <input className="glass-input" type="password" placeholder="Password baru (kosongkan jika tidak diubah)" value={String(editForm.password ?? "")} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} />
                  <div>
                    <p className="mb-1 text-xs font-bold">Pilih Amanah (maks. 2):</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ROLES.map((role) => (
                        <button
                          key={role.code}
                          type="button"
                          onClick={() => toggleRoleSelection(role.code)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                            editRoles.includes(role.code)
                              ? "border-[#7e0f26] bg-[#7e0f26] text-white"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {role.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <select className="glass-input" value={String(editForm.angkatan_binaan ?? "")} onChange={(e) => setEditForm({ ...editForm, angkatan_binaan: e.target.value })}>
                    <option value="">Tanpa Angkatan Binaan</option>
                    <option value="10">Kelas 10</option>
                    <option value="11">Kelas 11</option>
                    <option value="12">Kelas 12</option>
                  </select>
                </>
              )}

              {activeMod === "ruangan" && (
                <>
                  <input className="glass-input" placeholder="Nama Kamar" value={String(editForm.nama_kamar ?? "")} onChange={(e) => setEditForm({ ...editForm, nama_kamar: e.target.value })} required />
                  <select className="glass-input" value={String(editForm.angkatan ?? "10")} onChange={(e) => setEditForm({ ...editForm, angkatan: e.target.value })}>
                    <option value="10">Kelas 10</option>
                    <option value="11">Kelas 11</option>
                    <option value="12">Kelas 12</option>
                  </select>
                  <select className="glass-input" value={String(editForm.musyrif_id ?? "")} onChange={(e) => setEditForm({ ...editForm, musyrif_id: e.target.value })}>
                    <option value="">-- Belum Ada Musyrif --</option>
                    {guruList.map((g) => {
                      const cnt = musyrifRoomCount.get(g.id) ?? 0;
                      const isCurrent = Number(editForm.musyrif_id) === g.id;
                      const full = cnt >= 4 && !isCurrent;
                      return (
                        <option key={g.id} value={g.id} disabled={full}>
                          {g.nama} ({cnt}/4 kamar){full ? " — PENUH" : ""}
                        </option>
                      );
                    })}
                  </select>
                </>
              )}

              {activeMod === "sop" && (
                <>
                  <input className="glass-input" placeholder="Judul SOP" value={String(editForm.judul ?? "")} onChange={(e) => setEditForm({ ...editForm, judul: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" placeholder="Kategori" value={String(editForm.kategori ?? "")} onChange={(e) => setEditForm({ ...editForm, kategori: e.target.value })} />
                    <input className="glass-input" placeholder="Versi" value={String(editForm.versi ?? "v1.0")} onChange={(e) => setEditForm({ ...editForm, versi: e.target.value })} />
                  </div>
                  <input className="glass-input" placeholder="URL File / Dokumen" value={String(editForm.file_url ?? "")} onChange={(e) => setEditForm({ ...editForm, file_url: e.target.value })} required />
                  <select className="glass-input" value={String(editForm.status_approval ?? "disetujui")} onChange={(e) => setEditForm({ ...editForm, status_approval: e.target.value })}>
                    <option value="disetujui">Disetujui</option>
                    <option value="draft">Draft</option>
                    <option value="revisi">Revisi</option>
                  </select>
                </>
              )}

              {activeMod === "rekap_5r" && (
                <>
                  <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                  <select className="glass-input" value={String(editForm.sudah_dibersihkan ?? "1")} onChange={(e) => setEditForm({ ...editForm, sudah_dibersihkan: e.target.value })}>
                    <option value="1">Sudah Dibersihkan</option>
                    <option value="0">Belum Dibersihkan</option>
                  </select>
                  <input className="glass-input" placeholder="URL Foto Bukti" value={String(editForm.foto_url ?? "")} onChange={(e) => setEditForm({ ...editForm, foto_url: e.target.value })} />
                  <textarea className="glass-input" rows={2} placeholder="Catatan" value={String(editForm.catatan ?? "")} onChange={(e) => setEditForm({ ...editForm, catatan: e.target.value })} />
                </>
              )}

              {activeMod === "ibadah" && (
                <>
                  <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 dark:border-white/15">
                      <input type="checkbox" checked={Number(editForm.sholat_berjamaah ?? 0) === 1} onChange={(e) => setEditForm({ ...editForm, sholat_berjamaah: e.target.checked ? 1 : 0 })} />
                      Sholat
                    </label>
                    <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 dark:border-white/15">
                      <input type="checkbox" checked={Number(editForm.belajar_malam ?? 0) === 1} onChange={(e) => setEditForm({ ...editForm, belajar_malam: e.target.checked ? 1 : 0 })} />
                      Belajar
                    </label>
                    <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-2 dark:border-white/15">
                      <input type="checkbox" checked={Number(editForm.persiapan_sekolah ?? 0) === 1} onChange={(e) => setEditForm({ ...editForm, persiapan_sekolah: e.target.checked ? 1 : 0 })} />
                      Sekolah
                    </label>
                  </div>
                  <input className="glass-input" placeholder="Santri Bermasalah (opsional)" value={String(editForm.santri_bermasalah ?? "")} onChange={(e) => setEditForm({ ...editForm, santri_bermasalah: e.target.value })} />
                  <textarea className="glass-input" rows={2} placeholder="Catatan" value={String(editForm.catatan ?? "")} onChange={(e) => setEditForm({ ...editForm, catatan: e.target.value })} />
                </>
              )}

              {activeMod === "room_visit" && (
                <>
                  <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                  <select className="glass-input" value={String(editForm.status_sarpras ?? "aman")} onChange={(e) => setEditForm({ ...editForm, status_sarpras: e.target.value })}>
                    <option value="aman">Aman</option>
                    <option value="perlu_perbaikan">Perlu Perbaikan</option>
                    <option value="rusak_berat">Rusak Berat</option>
                  </select>
                  <textarea className="glass-input" rows={2} placeholder="Temuan Sarpras" value={String(editForm.temuan_sarpras ?? "")} onChange={(e) => setEditForm({ ...editForm, temuan_sarpras: e.target.value })} />
                  <input className="glass-input" placeholder="URL Foto (opsional)" value={String(editForm.foto_url ?? "")} onChange={(e) => setEditForm({ ...editForm, foto_url: e.target.value })} />
                  <textarea className="glass-input" rows={2} placeholder="Catatan" value={String(editForm.catatan ?? "")} onChange={(e) => setEditForm({ ...editForm, catatan: e.target.value })} />
                </>
              )}

              {activeMod === "f2f" && (
                <>
                  <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                  <textarea className="glass-input" rows={2} placeholder="Topik 1H1S" value={String(editForm.topik ?? "")} onChange={(e) => setEditForm({ ...editForm, topik: e.target.value })} required />
                  <textarea className="glass-input" rows={2} placeholder="Tindak Lanjut" value={String(editForm.tindak_lanjut ?? "")} onChange={(e) => setEditForm({ ...editForm, tindak_lanjut: e.target.value })} />
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={Number(editForm.is_sensitif ?? 0) === 1} onChange={(e) => setEditForm({ ...editForm, is_sensitif: e.target.checked ? 1 : 0 })} />
                    Tandai sebagai catatan sensitif (rahasia)
                  </label>
                </>
              )}

              {activeMod === "ortu" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                    <input className="glass-input" placeholder="Media (WhatsApp/Telp)" value={String(editForm.media ?? "WhatsApp")} onChange={(e) => setEditForm({ ...editForm, media: e.target.value })} />
                  </div>
                  <textarea className="glass-input" rows={2} placeholder="Isi Laporan" value={String(editForm.isi_laporan ?? "")} onChange={(e) => setEditForm({ ...editForm, isi_laporan: e.target.value })} required />
                  <textarea className="glass-input" rows={2} placeholder="Respon Orang Tua" value={String(editForm.respon_ortu ?? "")} onChange={(e) => setEditForm({ ...editForm, respon_ortu: e.target.value })} />
                </>
              )}

              {activeMod === "kesehatan" && (
                <>
                  <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                  <textarea className="glass-input" rows={2} placeholder="Keluhan" value={String(editForm.keluhan ?? "")} onChange={(e) => setEditForm({ ...editForm, keluhan: e.target.value })} required />
                  <select className="glass-input" value={String(editForm.status_penanganan ?? "rawat_uks")} onChange={(e) => setEditForm({ ...editForm, status_penanganan: e.target.value })}>
                    <option value="rawat_uks">Rawat UKS</option>
                    <option value="rawat_kamar">Rawat Kamar</option>
                    <option value="rujuk_klinik">Rujuk Klinik / RS</option>
                    <option value="sembuh">Sembuh</option>
                    <option value="pulang">Pulang</option>
                  </select>
                  <textarea className="glass-input" rows={2} placeholder="Tindakan / Obat" value={String(editForm.tindakan_obat ?? "")} onChange={(e) => setEditForm({ ...editForm, tindakan_obat: e.target.value })} />
                </>
              )}

              {activeMod === "paket" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" type="date" value={String(editForm.tanggal_masuk ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal_masuk: e.target.value })} required />
                    <input className="glass-input" type="date" placeholder="Tanggal Diambil" value={String(editForm.tanggal_diambil ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal_diambil: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" placeholder="Ekspedisi" value={String(editForm.ekspedisi ?? "")} onChange={(e) => setEditForm({ ...editForm, ekspedisi: e.target.value })} />
                    <input className="glass-input" placeholder="Jenis Paket" value={String(editForm.jenis_paket ?? "")} onChange={(e) => setEditForm({ ...editForm, jenis_paket: e.target.value })} />
                  </div>
                  <select className="glass-input" value={String(editForm.status ?? "menunggu")} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="menunggu">Menunggu</option>
                    <option value="diambil">Diambil</option>
                  </select>
                  <textarea className="glass-input" rows={2} placeholder="Catatan" value={String(editForm.catatan ?? "")} onChange={(e) => setEditForm({ ...editForm, catatan: e.target.value })} />
                </>
              )}

              {activeMod === "laundry" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" type="date" value={String(editForm.tanggal ?? "").slice(0, 10)} onChange={(e) => setEditForm({ ...editForm, tanggal: e.target.value })} required />
                    <input className="glass-input" placeholder="Jenis Keluhan" value={String(editForm.jenis_keluhan ?? "")} onChange={(e) => setEditForm({ ...editForm, jenis_keluhan: e.target.value })} required />
                  </div>
                  <textarea className="glass-input" rows={2} placeholder="Deskripsi Keluhan" value={String(editForm.deskripsi ?? "")} onChange={(e) => setEditForm({ ...editForm, deskripsi: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <input className="glass-input" placeholder="Vendor Laundry" value={String(editForm.vendor_laundry ?? "")} onChange={(e) => setEditForm({ ...editForm, vendor_laundry: e.target.value })} />
                    <select className="glass-input" value={String(editForm.status ?? "dilaporkan")} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                      <option value="dilaporkan">Dilaporkan</option>
                      <option value="diproses">Diproses</option>
                      <option value="selesai">Selesai</option>
                    </select>
                  </div>
                  <textarea className="glass-input" rows={2} placeholder="Tindak Lanjut" value={String(editForm.tindak_lanjut ?? "")} onChange={(e) => setEditForm({ ...editForm, tindak_lanjut: e.target.value })} />
                </>
              )}

              {editMsg && <p className="text-xs font-semibold text-rose-600">{editMsg}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditOpen(false)} className="glass-btn-secondary">Batal</button>
                <button type="submit" className="glass-btn-primary">Simpan Perubahan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Input Manual Lengkap 12 Modul */}
      {manualOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Input Manual: {meta.label}</h3>
              <button onClick={() => setManualOpen(false)} className="rounded-lg p-1 hover:bg-slate-200/60">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManual} className="mt-4 space-y-2.5">
              {meta.headers.map((h) => (
                <div key={h}>
                  <label className="mb-1 block text-xs font-semibold capitalize">
                    {h.replaceAll("_", " ")}
                  </label>
                  {h === "nama_kamar" ? (
                    <input
                      list="admin-kamar-datalist"
                      className="glass-input"
                      value={manualForm[h] ?? ""}
                      onChange={(e) => setManualForm({ ...manualForm, [h]: e.target.value })}
                    />
                  ) : h === "nama_santri" ? (
                    <input
                      list="admin-santri-datalist"
                      className="glass-input"
                      value={manualForm[h] ?? ""}
                      onChange={(e) => setManualForm({ ...manualForm, [h]: e.target.value })}
                    />
                  ) : (
                    <input
                      type={h.includes("tanggal") ? "date" : h === "password" ? "password" : "text"}
                      className="glass-input"
                      value={manualForm[h] ?? ""}
                      onChange={(e) => setManualForm({ ...manualForm, [h]: e.target.value })}
                    />
                  )}
                </div>
              ))}
              <datalist id="admin-kamar-datalist">
                {kamarList.map((k) => <option key={k.id} value={k.nama_kamar} />)}
              </datalist>
              <datalist id="admin-santri-datalist">
                {santriRef.map((s) => <option key={s.id} value={s.nama} />)}
              </datalist>

              {manualMsg && <p className="text-xs font-semibold text-rose-600">{manualMsg}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManualOpen(false)} className="glass-btn-secondary">Batal</button>
                <button type="submit" className="glass-btn-primary">Simpan Data</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Hapus (Satuan / Terpilih / Hapus Semua) */}
      {deleteModal.open && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md space-y-4 p-6">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-rose-100 p-2 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {deleteModal.mode === "all"
                    ? `Hapus Semua Data ${meta.label}?`
                    : deleteModal.mode === "selected"
                    ? `Hapus ${deleteModal.targetIds.length} Data Terpilih?`
                    : "Hapus Baris Data?"}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Target: <span className="font-bold">{deleteModal.targetLabel}</span>. Tindakan ini permanen dan tidak bisa dibatalkan.
                </p>
                {activeMod === "santri" && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Catatan: riwayat UKS, 1H1S, komunikasi ortu, paket, dan laundry milik santri tersebut juga ikut terhapus.
                  </p>
                )}
                {activeMod === "guru" && (
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Akun Anda sendiri (yang sedang login) dan akun Master Developer otomatis dilindungi agar tidak ikut terhapus.
                  </p>
                )}
              </div>
            </div>

            {deleteModal.mode === "all" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ketik <span className="font-extrabold text-rose-600">HAPUS</span> untuk konfirmasi:
                </label>
                <input
                  className="glass-input text-xs"
                  placeholder="HAPUS"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  autoFocus
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModal({ open: false, mode: "single", targetIds: [], targetLabel: "" })}
                className="glass-btn-secondary px-3 py-1.5 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  (deleteModal.mode === "all" && deleteConfirmText.trim().toUpperCase() !== "HAPUS")
                }
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting
                  ? "Menghapus..."
                  : deleteModal.mode === "all"
                  ? "Ya, Hapus Semua"
                  : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
