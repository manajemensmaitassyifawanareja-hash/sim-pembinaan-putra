import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { requireSession } from "@/lib/auth";
import { generateKartuIzinPdf, type JenisKartuIzin } from "@/lib/pdf-izin";
import { formatTanggalIndo, getTodayWIB, hasRole } from "@/lib/roles";
import { dispatchTelegramDocument } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!hasRole(user, "musyrif", "pj_angkatan", "admin_pembinaan", "wks_pembinaan", "master_developer")) {
    return NextResponse.json({ error: "Akses penerbitan kartu izin ditolak." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const santriId = Number(body?.santri_id);
    const jenis: JenisKartuIzin = body?.jenis_izin === "ke_klinik" ? "ke_klinik" : "tidak_seragam";
    const tanggal = String(body?.tanggal || getTodayWIB());
    const keterangan = String(body?.keterangan || "").trim();

    if (!santriId) {
      return NextResponse.json({ error: "Pilih santri terlebih dahulu." }, { status: 400 });
    }

    const db = getDb();
    const res = await db.execute({
      sql: `SELECT s.id, s.nama, s.angkatan, k.nama_kamar
            FROM santri s
            LEFT JOIN kamar k ON k.id = s.kamar_id
            WHERE s.id = ? LIMIT 1`,
      args: [santriId],
    });
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Data santri tidak ditemukan." }, { status: 404 });
    }

    const row = res.rows[0];
    const namaSantri = String(row.nama);
    const angkatan = Number(row.angkatan);
    const namaKamar = row.nama_kamar ? String(row.nama_kamar) : "-";
    const hariTanggal = formatTanggalIndo(tanggal);

    const kodeJenis = jenis === "ke_klinik" ? "KLINIK" : "SERAGAM";
    const safeSlug = namaSantri.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 28);
    const filename = `KARTU_IZIN_${kodeJenis}_${safeSlug}_${tanggal}.pdf`;
    const nomorSurat = `${kodeJenis}/${tanggal.replace(/-/g, "")}/${santriId}`;

    const pdfBuffer = generateKartuIzinPdf({
      jenis,
      namaSantri,
      namaKamar,
      angkatan,
      hariTanggal,
      keterangan,
      namaMusyrif: user.nama,
      nomorSurat,
    });

    const labelJenis =
      jenis === "ke_klinik"
        ? "Izin KBM ke Klinik"
        : "Izin Tidak Pakai Seragam";

    const caption = [
      `📄 KARTU IZIN SEKOLAH (PDF)`,
      `Jenis: ${labelJenis}`,
      `Santri: ${namaSantri}`,
      `Kamar: ${namaKamar} (Kelas ${angkatan})`,
      `Tanggal: ${hariTanggal}`,
      `Musyrif: ${user.nama}`,
      keterangan ? `Keterangan: ${keterangan}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const tg = await dispatchTelegramDocument("kartu_izin", pdfBuffer, filename, caption);

    return NextResponse.json({
      ok: true,
      filename,
      pdf_base64: pdfBuffer.toString("base64"),
      telegram_sent: tg.sent,
      telegram_skipped: tg.skipped,
      meta: {
        jenis: labelJenis,
        nama_santri: namaSantri,
        nama_kamar: namaKamar,
        angkatan,
        tanggal: hariTanggal,
      },
    });
  } catch (err) {
    console.error("KARTU_IZIN_ERROR:", err);
    return NextResponse.json({ error: "Gagal membuat kartu izin PDF." }, { status: 500 });
  }
}
