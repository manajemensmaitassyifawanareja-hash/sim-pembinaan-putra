import * as XLSX from "xlsx";

export type AdminModuleKey =
  | "santri"
  | "guru"
  | "ruangan"
  | "sop"
  | "rekap_5r"
  | "ibadah"
  | "room_visit"
  | "f2f"
  | "ortu"
  | "kesehatan"
  | "paket"
  | "laundry";

export interface ModuleTemplateMeta {
  key: AdminModuleKey;
  label: string;
  description: string;
  headers: string[];
  sampleRow: (string | number)[];
}

export const ADMIN_MODULES: ModuleTemplateMeta[] = [
  {
    key: "santri",
    label: "Data Santri",
    description: "NIS, nama santri, kamar, angkatan, nama & nomor WA orang tua, serta riwayat medis.",
    headers: ["nis", "nama", "nama_kamar", "angkatan", "nama_ortu", "no_wa_ortu", "riwayat_medis"],
    sampleRow: ["2026001", "Santri Contoh", "10.1", 10, "Bapak Contoh", "081234567890", "-"],
  },
  {
    key: "guru",
    label: "Ustadz & Musyrif",
    description: "Akun guru/musyrif maksimal 2 amanah (role_utama + role_tambahan).",
    headers: ["nama", "email", "password", "role_utama", "role_tambahan", "angkatan_binaan"],
    sampleRow: ["Ust. Contoh", "contoh@sekolah.sch.id", "rahasia123", "musyrif", "", 10],
  },
  {
    key: "ruangan",
    label: "Kamar & Musyrif",
    description: "Daftar kamar asrama dan pemetaan wali kamar/musyrif (mendukung format PEMETAAN KAMAR).",
    headers: ["nama_kamar", "angkatan", "nama_musyrif"],
    sampleRow: ["10.1", 10, "Ust. Contoh"],
  },
  {
    key: "sop",
    label: "Berkas SOP",
    description: "Katalog SOP pembinaan, link dokumen, dan versi.",
    headers: ["judul", "kategori", "versi", "file_url", "status_approval"],
    sampleRow: ["SOP Kebersihan Kamar 5R", "Asrama", "v1.0", "https://drive.google.com/example", "disetujui"],
  },
  {
    key: "rekap_5r",
    label: "Rekap 5R",
    description: "Laporan harian kebersihan 5R kamar asrama.",
    headers: ["tanggal", "nama_kamar", "nama_musyrif", "sudah_dibersihkan", "foto_url", "catatan"],
    sampleRow: ["2026-12-21", "10.1", "Ust. Contoh", 1, "", "Bersih rapi"],
  },
  {
    key: "ibadah",
    label: "Ibadah & Sekolah",
    description: "Monitoring sholat berjamaah, belajar malam, dan persiapan sekolah.",
    headers: ["tanggal", "nama_musyrif", "sholat_berjamaah", "belajar_malam", "persiapan_sekolah", "santri_bermasalah", "catatan"],
    sampleRow: ["2026-12-21", "Ust. Contoh", 1, 1, 1, "", "Kondusif"],
  },
  {
    key: "room_visit",
    label: "Room Visit",
    description: "Catatan inspeksi kamar & temuan sarpras.",
    headers: ["tanggal", "nama_kamar", "nama_musyrif", "status_sarpras", "temuan_sarpras", "catatan"],
    sampleRow: ["2026-12-21", "10.1", "Ust. Contoh", "aman", "", "Lampu dan keran normal"],
  },
  {
    key: "f2f",
    label: "1H1S (Face to Face)",
    description: "Pendampingan personal santri (data sensitif disamarkan bagi Admin).",
    headers: ["tanggal", "nama_santri", "nama_musyrif", "topik", "tindak_lanjut", "is_sensitif"],
    sampleRow: ["2026-12-21", "Santri Contoh", "Ust. Contoh", "Adaptasi belajar", "Evaluasi pekan depan", 0],
  },
  {
    key: "ortu",
    label: "Komunikasi Ortu",
    description: "Catatan komunikasi harian dengan orang tua / wali santri.",
    headers: ["tanggal", "nama_santri", "nama_musyrif", "media", "isi_laporan", "respon_ortu"],
    sampleRow: ["2026-12-21", "Santri Contoh", "Ust. Contoh", "WhatsApp", "Perkembangan baik", "Terima kasih"],
  },
  {
    key: "kesehatan",
    label: "Kesehatan (UKS)",
    description: "Riwayat keluhan sakit dan penanganan medis UKS.",
    headers: ["tanggal", "nama_kamar", "nama_santri", "keluhan", "status_penanganan", "tindakan_obat"],
    sampleRow: ["2026-12-21", "10.1", "Santri Contoh", "Demam ringan", "rawat_uks", "Istirahat & parasetamol"],
  },
  {
    key: "paket",
    label: "Paket Santri",
    description: "Pencatatan paket kiriman masuk dan status pengambilan.",
    headers: ["tanggal_masuk", "nama_santri", "nama_kamar", "ekspedisi", "jenis_paket", "status", "catatan"],
    sampleRow: ["2026-12-21", "Santri Contoh", "10.1", "J&T", "Makanan kering", "menunggu", ""],
  },
  {
    key: "laundry",
    label: "Keluhan Laundry",
    description: "Log keluhan pakaian tertukar/hilang/rusak dan tindak lanjut vendor.",
    headers: ["tanggal", "nama_santri", "nama_kamar", "jenis_keluhan", "deskripsi", "vendor_laundry", "status", "tindak_lanjut"],
    sampleRow: ["2026-12-21", "Santri Contoh", "10.1", "Tertukar", "Kemeja putih ukuran M", "Vendor A", "dilaporkan", ""],
  },
];

export interface ParsedKamarMusyrif {
  nama_kamar: string;
  angkatan: number;
  nama_musyrif: string;
}

/**
 * Mengurai format sel "10.1 Ust. Ahmad Maulana" atau "11. 2 Ust. Gusofi"
 */
export function parseKamarDanMusyrif(rawCell: string, fallbackAngkatan = 10): ParsedKamarMusyrif | null {
  const clean = String(rawCell || "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const match = clean.match(/^(\d{2})\s*[.\-/]\s*(\d+[A-Za-z]?)\s+(.+)$/);
  if (match) {
    const ang = Number(match[1]);
    const kamarNum = match[2];
    const musyrif = match[3].trim();
    return {
      nama_kamar: `${ang}.${kamarNum}`,
      angkatan: [10, 11, 12].includes(ang) ? ang : fallbackAngkatan,
      nama_musyrif: musyrif,
    };
  }
  const simpleMatch = clean.match(/^(?:Kamar\s*)?(\d{2}\.\d+[A-Za-z]?)$/i);
  if (simpleMatch) {
    const ang = Number(simpleMatch[1].slice(0, 2));
    return {
      nama_kamar: simpleMatch[1],
      angkatan: [10, 11, 12].includes(ang) ? ang : fallbackAngkatan,
      nama_musyrif: "",
    };
  }
  return null;
}

/**
 * Memperluas merged cells pada worksheet SheetJS ke seluruh sel dalam rentang merge.
 */
export function expandMergedCells(ws: XLSX.WorkSheet): string[][] {
  const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
  const matrix: string[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      row.push(cell && cell.v !== undefined && cell.v !== null ? String(cell.v).trim() : "");
    }
    matrix.push(row);
  }
  const merges = ws["!merges"] || [];
  for (const m of merges) {
    const topLeft = matrix[m.s.r - range.s.r]?.[m.s.c - range.s.c] ?? "";
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) {
        const mr = r - range.s.r;
        const mc = c - range.s.c;
        if (matrix[mr] && matrix[mr][mc] === "") {
          matrix[mr][mc] = topLeft;
        }
      }
    }
  }
  return matrix;
}

export function buildTemplateWorkbook(moduleKey: AdminModuleKey): XLSX.WorkBook {
  const meta = ADMIN_MODULES.find((m) => m.key === moduleKey) ?? ADMIN_MODULES[0];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([meta.headers, meta.sampleRow]);
  XLSX.utils.book_append_sheet(wb, ws, meta.key.slice(0, 31));
  return wb;
}
