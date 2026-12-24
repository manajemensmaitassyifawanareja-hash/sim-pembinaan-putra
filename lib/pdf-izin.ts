import fs from "node:fs";
import path from "node:path";

export type JenisKartuIzin = "tidak_seragam" | "ke_klinik";

export interface KartuIzinData {
  jenis: JenisKartuIzin;
  namaSantri: string;
  namaKamar: string;
  angkatan: number;
  hariTanggal: string;
  keterangan: string;
  namaMusyrif: string;
  nomorSurat?: string;
}

function pdfEscape(text: string): string {
  return String(text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["-"];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let i = 2;
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      return { width, height };
    }
    const segLen = buf.readUInt16BE(i + 2);
    if (segLen < 2) break;
    i += 2 + segLen;
  }
  return null;
}

function loadLogoJpeg(): { buffer: Buffer; width: number; height: number } | null {
  try {
    const logoPath = path.join(process.cwd(), "public", "logo-full.jpg");
    if (!fs.existsSync(logoPath)) return null;
    const buffer = fs.readFileSync(logoPath);
    const dims = readJpegDimensions(buffer);
    if (!dims) return null;
    return { buffer, width: dims.width, height: dims.height };
  } catch {
    return null;
  }
}

/**
 * Menghasilkan file PDF 1.4 valid tanpa dependensi eksternal (siap cetak & kirim ke Telegram).
 * Ukuran halaman: A5 Landscape (595 x 420 pt) agar rapi sebagai kartu izin resmi.
 */
export function generateKartuIzinPdf(data: KartuIzinData): Buffer {
  const pageW = 595;
  const pageH = 420;
  const logo = loadLogoJpeg();

  const isSeragam = data.jenis === "tidak_seragam";
  const badgeTitle = isSeragam
    ? "IZIN TIDAK PAKAI SERAGAM"
    : "IZIN KBM KE KLINIK";
  const defaultDesc = isSeragam
    ? "Diberikan izin tidak menggunakan seragam sesuai ketentuan hari ini."
    : "Santri dalam kondisi kurang sehat namun tetap masuk sekolah; diberikan izin KBM untuk pemeriksaan ke klinik/UKS.";
  const keteranganText = data.keterangan?.trim() || defaultDesc;
  const keteranganLines = wrapText(keteranganText, 58);

  const ops: string[] = [];

  // Card outer background (soft warm white) & maroon border
  ops.push("0.996 0.988 0.988 rg");
  ops.push(`16 16 ${pageW - 32} ${pageH - 32} re f`);
  ops.push("0.494 0.059 0.149 RG 2 w");
  ops.push(`16 16 ${pageW - 32} ${pageH - 32} re S`);

  // Header Maroon Band
  ops.push("0.494 0.059 0.149 rg");
  ops.push(`16 ${pageH - 96} ${pageW - 32} 80 re f`);

  // Gold accent strip below header
  ops.push("0.945 0.718 0.055 rg");
  ops.push(`16 ${pageH - 102} ${pageW - 32} 6 re f`);

  // Logo box (white rounded-look square) + JPEG draw if available
  if (logo) {
    ops.push("1 1 1 rg");
    ops.push(`32 ${pageH - 86} 60 60 re f`);
    const aspect = logo.width / logo.height;
    let dw = 54;
    let dh = 54;
    if (aspect > 1) {
      dh = dw / aspect;
    } else {
      dw = dh * aspect;
    }
    const lx = 32 + (60 - dw) / 2;
    const ly = pageH - 86 + (60 - dh) / 2;
    ops.push("q");
    ops.push(`${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${lx.toFixed(2)} ${ly.toFixed(2)} cm`);
    ops.push("/ImLogo Do");
    ops.push("Q");
  }

  // Header Texts
  const textX = logo ? 106 : 36;
  ops.push("BT");
  ops.push("1 1 1 rg");
  ops.push(`/F2 17 Tf ${textX} ${pageH - 46} Td (TIM PEMBINAAN PUTRA) Tj`);
  ops.push("ET");

  ops.push("BT");
  ops.push("0.98 0.88 0.62 rg");
  ops.push(`/F1 10 Tf ${textX} ${pageH - 64} Td (KARTU IZIN RESMI PENDAMPINGAN SANTRI) Tj`);
  ops.push("ET");

  if (data.nomorSurat) {
    ops.push("BT");
    ops.push("0.95 0.92 0.92 rg");
    ops.push(`/F1 8.5 Tf ${textX} ${pageH - 80} Td (No. Ref: ${pdfEscape(data.nomorSurat)}) Tj`);
    ops.push("ET");
  }

  // Jenis Izin Badge Bar
  if (isSeragam) {
    ops.push("0.996 0.953 0.78 rg");
    ops.push("0.85 0.58 0.05 RG 1 w");
  } else {
    ops.push("0.88 0.95 0.99 rg");
    ops.push("0.08 0.45 0.70 RG 1 w");
  }
  ops.push(`34 ${pageH - 144} ${pageW - 68} 30 re B`);

  ops.push("BT");
  if (isSeragam) {
    ops.push("0.55 0.30 0.02 rg");
  } else {
    ops.push("0.05 0.28 0.48 rg");
  }
  ops.push(`/F2 13 Tf 48 ${pageH - 134} Td (${pdfEscape(badgeTitle)}) Tj`);
  ops.push("ET");

  // Info Rows
  const rows: { label: string; value: string }[] = [
    { label: "Nama Santri", value: data.namaSantri },
    { label: "Kamar / Kelas", value: `${data.namaKamar}  (Kelas ${data.angkatan})` },
    { label: "Hari / Tanggal", value: data.hariTanggal },
    { label: "Musyrif Penerbit", value: data.namaMusyrif },
  ];

  let y = pageH - 178;
  for (const row of rows) {
    // Divider line
    ops.push("0.90 0.85 0.86 RG 0.6 w");
    ops.push(`34 ${y - 8} m ${pageW - 34} ${y - 8} l S`);

    ops.push("BT");
    ops.push("0.38 0.35 0.36 rg");
    ops.push(`/F2 10.5 Tf 38 ${y} Td (${pdfEscape(row.label)}) Tj`);
    ops.push("ET");

    ops.push("BT");
    ops.push("0.10 0.08 0.09 rg");
    ops.push(`/F2 11 Tf 168 ${y} Td (:  ${pdfEscape(row.value)}) Tj`);
    ops.push("ET");

    y -= 28;
  }

  // Keterangan box
  const ketTop = y + 4;
  const ketH = Math.max(46, 22 + keteranganLines.length * 14);
  ops.push("0.97 0.96 0.96 rg");
  ops.push("0.85 0.80 0.81 RG 0.7 w");
  ops.push(`34 ${ketTop - ketH} ${pageW - 68} ${ketH} re B`);

  ops.push("BT");
  ops.push("0.494 0.059 0.149 rg");
  ops.push(`/F2 9 Tf 42 ${ketTop - 14} Td (KETERANGAN / ALASAN IZIN:) Tj`);
  ops.push("ET");

  let ky = ketTop - 29;
  for (const ln of keteranganLines) {
    ops.push("BT");
    ops.push("0.16 0.14 0.15 rg");
    ops.push(`/F1 9.5 Tf 42 ${ky} Td (${pdfEscape(ln)}) Tj`);
    ops.push("ET");
    ky -= 13;
  }

  // Signature area
  const sigY = 58;
  ops.push("BT");
  ops.push("0.35 0.32 0.33 rg");
  ops.push(`/F1 8.5 Tf 40 ${sigY + 18} Td (Harap ditunjukkan kepada guru piket / petugas terkait.) Tj`);
  ops.push("ET");

  ops.push("0.30 0.28 0.29 RG 0.7 w");
  ops.push(`${pageW - 190} ${sigY - 4} m ${pageW - 42} ${sigY - 4} l S`);
  ops.push("BT");
  ops.push("0.18 0.16 0.17 rg");
  ops.push(`/F2 9 Tf ${pageW - 190} ${sigY + 26} Td (Musyrif / Piket Pendampingan,) Tj`);
  ops.push("ET");
  ops.push("BT");
  ops.push("0.12 0.10 0.11 rg");
  ops.push(`/F2 9.5 Tf ${pageW - 190} ${sigY - 16} Td (${pdfEscape(data.namaMusyrif)}) Tj`);
  ops.push("ET");

  // Footer
  ops.push("0.494 0.059 0.149 rg");
  ops.push(`16 16 ${pageW - 32} 18 re f`);
  ops.push("BT");
  ops.push("1 1 1 rg");
  ops.push(`/F1 7.5 Tf 34 22 Td (SIM TIM PEMBINAAN PUTRA  |  Satu Hati Menginspirasi, Bersama Tuntaskan Misi.) Tj`);
  ops.push("ET");

  const contentStream = ops.join("\n");
  const contentBuf = Buffer.from(contentStream, "latin1");

  // Assemble PDF objects
  const chunks: Buffer[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = Buffer.from(s, "latin1");
    chunks.push(b);
    cursor += b.length;
  };
  const pushBuf = (b: Buffer) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const startObj = (num: number) => {
    offsets[num] = cursor;
    pushStr(`${num} 0 obj\n`);
  };
  const endObj = () => pushStr("\nendobj\n");

  // 1: Catalog
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  // 2: Pages
  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  endObj();

  // 3: Page
  startObj(3);
  const xObjRes = logo ? " /XObject << /ImLogo 7 0 R >>" : "";
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xObjRes} >> /Contents 6 0 R >>`
  );
  endObj();

  // 4: Font regular
  startObj(4);
  pushStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  endObj();

  // 5: Font bold
  startObj(5);
  pushStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  endObj();

  // 6: Content stream
  startObj(6);
  pushStr(`<< /Length ${contentBuf.length} >>\nstream\n`);
  pushBuf(contentBuf);
  pushStr("\nendstream");
  endObj();

  let totalObjs = 6;
  if (logo) {
    totalObjs = 7;
    startObj(7);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.buffer.length} >>\nstream\n`
    );
    pushBuf(logo.buffer);
    pushStr("\nendstream");
    endObj();
  }

  const xrefPos = cursor;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i <= totalObjs; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  return Buffer.concat(chunks);
}
