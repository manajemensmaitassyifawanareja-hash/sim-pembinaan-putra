import { NextResponse } from "next/server";
import { getDb } from "@/lib/turso";
import { hashPassword, requireSession } from "@/lib/auth";
import { ensureExtraTables } from "@/lib/db-init";
import { canAccessAdmin, getTodayWIB, isMasterDev } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function slugEmail(nama: string): string {
  const base = nama
    .toLowerCase()
    .replace(/^ust\.?\s*/i, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 32);
  return `${base || "musyrif"}.pending@asrama.local`;
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!canAccessAdmin(auth.user)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  await ensureExtraTables();

  try {
    const body = await req.json();
    const mod = String(body?.module || "");
    const rows: Record<string, unknown>[] = Array.isArray(body?.rows) ? body.rows : [];
    const contactOnlyMode = Boolean(body?.contact_only_mode);

    if (!rows.length) {
      return NextResponse.json({ error: "Tidak ada baris data untuk diimpor." }, { status: 400 });
    }

    const db = getDb();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    async function findOrCreateKamar(namaKamarRaw: unknown, angkatanRaw: unknown, musyrifId?: number | null): Promise<number | null> {
      const namaKamar = String(namaKamarRaw ?? "").trim();
      if (!namaKamar) return null;
      const existing = await db.execute({
        sql: "SELECT id FROM kamar WHERE LOWER(nama_kamar) = LOWER(?) LIMIT 1",
        args: [namaKamar],
      });
      if (existing.rows[0]?.id) {
        const kid = Number(existing.rows[0].id);
        if (musyrifId) {
          await db.execute({ sql: "UPDATE kamar SET musyrif_id = ? WHERE id = ?", args: [musyrifId, kid] });
        }
        return kid;
      }
      const angParsed = Number(angkatanRaw || namaKamar.slice(0, 2));
      const ang = [10, 11, 12].includes(angParsed) ? angParsed : 10;
      const ins = await db.execute({
        sql: "INSERT INTO kamar (nama_kamar, angkatan, musyrif_id) VALUES (?, ?, ?)",
        args: [namaKamar, ang, musyrifId ?? null],
      });
      return Number(ins.lastInsertRowid);
    }

    async function findOrCreateMusyrif(namaRaw: unknown, angkatanRaw: unknown): Promise<number | null> {
      const nama = String(namaRaw ?? "").trim();
      if (!nama) return null;
      const existing = await db.execute({
        sql: "SELECT id FROM users WHERE LOWER(nama) = LOWER(?) LIMIT 1",
        args: [nama],
      });
      if (existing.rows[0]?.id) return Number(existing.rows[0].id);

      const angParsed = Number(angkatanRaw);
      const ang = [10, 11, 12].includes(angParsed) ? angParsed : 10;
      const email = slugEmail(nama);
      const emailCheck = await db.execute({ sql: "SELECT id FROM users WHERE email = ? LIMIT 1", args: [email] });
      const finalEmail = emailCheck.rows[0]?.id ? `${Date.now()}.${email}` : email;
      const ins = await db.execute({
        sql: `INSERT INTO users (nama, email, password_hash, role_utama, angkatan_binaan, is_active)
              VALUES (?, ?, NULL, 'musyrif', ?, 1)`,
        args: [nama, finalEmail, ang],
      });
      return Number(ins.lastInsertRowid);
    }

    async function findSantriByNamaOrNis(namaRaw: unknown, nisRaw?: unknown): Promise<number | null> {
      const nis = String(nisRaw ?? "").trim();
      if (nis) {
        const byNis = await db.execute({ sql: "SELECT id FROM santri WHERE nis = ? LIMIT 1", args: [nis] });
        if (byNis.rows[0]?.id) return Number(byNis.rows[0].id);
      }
      const nama = String(namaRaw ?? "").trim();
      if (!nama) return null;
      const byNama = await db.execute({
        sql: "SELECT id FROM santri WHERE LOWER(nama) = LOWER(?) LIMIT 1",
        args: [nama],
      });
      return byNama.rows[0]?.id ? Number(byNama.rows[0].id) : null;
    }

    for (const r of rows) {
      if (mod === "santri") {
        const nama = String(r.nama ?? "").trim();
        const nis = String(r.nis ?? "").trim() || null;
        const namaOrtu = String(r.nama_ortu ?? "").trim() || null;
        const noWa = String(r.no_wa_ortu ?? "").trim() || null;
        const riwayatMedis = String(r.riwayat_medis ?? "").trim() || null;
        const angParsed = Number(r.angkatan);
        const ang = [10, 11, 12].includes(angParsed) ? angParsed : 10;

        if (!nama && !nis) {
          skipped++;
          continue;
        }

        const existingId = await findSantriByNamaOrNis(nama, nis);
        if (existingId) {
          if (contactOnlyMode) {
            await db.execute({
              sql: `UPDATE santri
                    SET nis = COALESCE(?, nis),
                        nama_ortu = COALESCE(?, nama_ortu),
                        no_wa_ortu = COALESCE(?, no_wa_ortu),
                        riwayat_medis = COALESCE(?, riwayat_medis)
                    WHERE id = ?`,
              args: [nis, namaOrtu, noWa, riwayatMedis, existingId],
            });
          } else {
            const kamarId = await findOrCreateKamar(r.nama_kamar, ang);
            await db.execute({
              sql: `UPDATE santri
                    SET nis = COALESCE(?, nis),
                        nama = COALESCE(NULLIF(?, ''), nama),
                        kamar_id = COALESCE(?, kamar_id),
                        angkatan = ?,
                        nama_ortu = COALESCE(?, nama_ortu),
                        no_wa_ortu = COALESCE(?, no_wa_ortu),
                        riwayat_medis = COALESCE(?, riwayat_medis)
                    WHERE id = ?`,
              args: [nis, nama, kamarId, ang, namaOrtu, noWa, riwayatMedis, existingId],
            });
          }
          updated++;
        } else if (!contactOnlyMode && nama) {
          const kamarId = await findOrCreateKamar(r.nama_kamar, ang);
          await db.execute({
            sql: `INSERT INTO santri (nis, nama, kamar_id, angkatan, nama_ortu, no_wa_ortu, riwayat_medis, is_active)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            args: [nis, nama, kamarId, ang, namaOrtu, noWa, riwayatMedis],
          });
          inserted++;
        } else {
          skipped++;
        }
      } else if (mod === "ruangan") {
        const namaKamar = String(r.nama_kamar ?? "").trim();
        if (!namaKamar) { skipped++; continue; }
        const angParsed = Number(r.angkatan || namaKamar.slice(0, 2));
        const ang = [10, 11, 12].includes(angParsed) ? angParsed : 10;
        const musyrifId = r.nama_musyrif ? await findOrCreateMusyrif(r.nama_musyrif, ang) : null;
        await findOrCreateKamar(namaKamar, ang, musyrifId);
        inserted++;
      } else if (mod === "guru") {
        const nama = String(r.nama ?? "").trim();
        const email = String(r.email ?? "").trim().toLowerCase();
        if (!nama || !email) { skipped++; continue; }
        const roleUtama = String(r.role_utama || "musyrif");
        const roleTambahan = r.role_tambahan ? String(r.role_tambahan).trim() || null : null;
        if (!isMasterDev(auth.user) && (roleUtama === "master_developer" || roleTambahan === "master_developer")) {
          skipped++;
          continue;
        }
        const angRaw = Number(r.angkatan_binaan);
        const ang = [10, 11, 12].includes(angRaw) ? angRaw : null;
        const pw = String(r.password ?? "");
        const existing = await db.execute({ sql: "SELECT id FROM users WHERE email = ? LIMIT 1", args: [email] });
        if (existing.rows[0]?.id) {
          if (pw.length >= 6) {
            await db.execute({
              sql: "UPDATE users SET nama=?, password_hash=?, role_utama=?, role_tambahan=?, angkatan_binaan=? WHERE id=?",
              args: [nama, hashPassword(pw), roleUtama, roleTambahan, ang, Number(existing.rows[0].id)],
            });
          } else {
            await db.execute({
              sql: "UPDATE users SET nama=?, role_utama=?, role_tambahan=?, angkatan_binaan=? WHERE id=?",
              args: [nama, roleUtama, roleTambahan, ang, Number(existing.rows[0].id)],
            });
          }
          updated++;
        } else {
          await db.execute({
            sql: "INSERT INTO users (nama, email, password_hash, role_utama, role_tambahan, angkatan_binaan, is_active) VALUES (?,?,?,?,?,?,1)",
            args: [nama, email, pw.length >= 6 ? hashPassword(pw) : null, roleUtama, roleTambahan, ang],
          });
          inserted++;
        }
      } else if (mod === "sop") {
        const judul = String(r.judul ?? "").trim();
        const fileUrl = String(r.file_url ?? "").trim();
        if (!judul || !fileUrl) { skipped++; continue; }
        await db.execute({
          sql: "INSERT INTO berkas_sop (judul, kategori, versi, file_url, status_approval, uploaded_by) VALUES (?,?,?,?,?,?)",
          args: [
            judul,
            String(r.kategori || "Umum"),
            String(r.versi || "v1.0"),
            fileUrl,
            String(r.status_approval || "disetujui"),
            auth.user.id,
          ],
        });
        inserted++;
      } else if (mod === "rekap_5r") {
        const kamarId = await findOrCreateKamar(r.nama_kamar, 10);
        if (!kamarId) { skipped++; continue; }
        const musyrifId = (await findOrCreateMusyrif(r.nama_musyrif, 10)) ?? auth.user.id;
        // NO placeholder eksternal fallback — use empty string if foto_url is blank
        const fotoUrl = String(r.foto_url ?? "").trim();
        await db.execute({
          sql: "INSERT INTO laporan_5r (kamar_id, musyrif_id, tanggal, sudah_dibersihkan, foto_url, catatan) VALUES (?,?,?,?,?,?)",
          args: [
            kamarId,
            musyrifId,
            String(r.tanggal || getTodayWIB()),
            Number(r.sudah_dibersihkan ?? 1) === 0 ? 0 : 1,
            fotoUrl,
            String(r.catatan ?? "").trim() || null,
          ],
        });
        inserted++;
      } else if (mod === "ibadah") {
        const musyrifId = (await findOrCreateMusyrif(r.nama_musyrif, 10)) ?? auth.user.id;
        await db.execute({
          sql: "INSERT INTO ibadah_sekolah (musyrif_id, tanggal, sholat_berjamaah, belajar_malam, persiapan_sekolah, santri_bermasalah, catatan) VALUES (?,?,?,?,?,?,?)",
          args: [
            musyrifId,
            String(r.tanggal || getTodayWIB()),
            Number(r.sholat_berjamaah ?? 1) === 0 ? 0 : 1,
            Number(r.belajar_malam ?? 1) === 0 ? 0 : 1,
            Number(r.persiapan_sekolah ?? 1) === 0 ? 0 : 1,
            String(r.santri_bermasalah ?? "").trim() || null,
            String(r.catatan ?? "").trim() || null,
          ],
        });
        inserted++;
      } else if (mod === "room_visit") {
        const kamarId = await findOrCreateKamar(r.nama_kamar, 10);
        if (!kamarId) { skipped++; continue; }
        const musyrifId = (await findOrCreateMusyrif(r.nama_musyrif, 10)) ?? auth.user.id;
        await db.execute({
          sql: "INSERT INTO room_visit (kamar_id, musyrif_id, tanggal, foto_url, temuan_sarpras, status_sarpras, catatan) VALUES (?,?,?,?,?,?,?)",
          args: [
            kamarId,
            musyrifId,
            String(r.tanggal || getTodayWIB()),
            String(r.foto_url ?? "").trim() || null,
            String(r.temuan_sarpras ?? "").trim() || null,
            ["aman", "perlu_perbaikan", "rusak_berat"].includes(String(r.status_sarpras)) ? String(r.status_sarpras) : "aman",
            String(r.catatan ?? "").trim() || null,
          ],
        });
        inserted++;
      } else if (mod === "f2f") {
        const santriId = await findSantriByNamaOrNis(r.nama_santri, r.nis);
        const topik = String(r.topik ?? "").trim();
        if (!santriId || !topik) { skipped++; continue; }
        const musyrifId = (await findOrCreateMusyrif(r.nama_musyrif, 10)) ?? auth.user.id;
        await db.execute({
          sql: "INSERT INTO face_to_face (santri_id, musyrif_id, tanggal, topik, tindak_lanjut, is_sensitif) VALUES (?,?,?,?,?,?)",
          args: [
            santriId,
            musyrifId,
            String(r.tanggal || getTodayWIB()),
            topik,
            String(r.tindak_lanjut ?? "").trim() || null,
            Number(r.is_sensitif ?? 0) === 1 ? 1 : 0,
          ],
        });
        inserted++;
      } else if (mod === "ortu") {
        const santriId = await findSantriByNamaOrNis(r.nama_santri, r.nis);
        const isi = String(r.isi_laporan ?? "").trim();
        if (!santriId || !isi) { skipped++; continue; }
        const musyrifId = (await findOrCreateMusyrif(r.nama_musyrif, 10)) ?? auth.user.id;
        await db.execute({
          sql: "INSERT INTO komunikasi_ortu (santri_id, musyrif_id, tanggal, media, isi_laporan, respon_ortu) VALUES (?,?,?,?,?,?)",
          args: [
            santriId,
            musyrifId,
            String(r.tanggal || getTodayWIB()),
            String(r.media || "WhatsApp"),
            isi,
            String(r.respon_ortu ?? "").trim() || null,
          ],
        });
        inserted++;
      } else if (mod === "kesehatan") {
        const santriId = await findSantriByNamaOrNis(r.nama_santri, r.nis);
        const keluhan = String(r.keluhan ?? "").trim();
        if (!santriId || !keluhan) { skipped++; continue; }
        let kamarId = await findOrCreateKamar(r.nama_kamar, 10);
        if (!kamarId) {
          const sRes = await db.execute({ sql: "SELECT kamar_id FROM santri WHERE id = ? LIMIT 1", args: [santriId] });
          kamarId = sRes.rows[0]?.kamar_id ? Number(sRes.rows[0].kamar_id) : null;
        }
        if (!kamarId) { skipped++; continue; }
        await db.execute({
          sql: "INSERT INTO kesehatan_murid (kamar_id, santri_id, pelapor_id, tanggal, keluhan, status_penanganan, tindakan_obat, ditangani_oleh) VALUES (?,?,?,?,?,?,?,?)",
          args: [
            kamarId,
            santriId,
            auth.user.id,
            String(r.tanggal || getTodayWIB()),
            keluhan,
            ["lapor_awal", "rawat_uks", "rawat_kamar", "rujuk_rs", "sembuh"].includes(String(r.status_penanganan))
              ? String(r.status_penanganan)
              : "lapor_awal",
            String(r.tindakan_obat ?? "").trim() || null,
            auth.user.id,
          ],
        });
        inserted++;
      } else if (mod === "paket") {
        const santriId = await findSantriByNamaOrNis(r.nama_santri, r.nis);
        if (!santriId) { skipped++; continue; }
        const kamarId = await findOrCreateKamar(r.nama_kamar, 10);
        const status = r.status === "diambil" ? "diambil" : "menunggu";
        await db.execute({
          sql: "INSERT INTO paket_santri (santri_id, kamar_id, tanggal_masuk, ekspedisi, jenis_paket, catatan, status, diterima_oleh, tanggal_diambil) VALUES (?,?,?,?,?,?,?,?,?)",
          args: [
            santriId,
            kamarId,
            String(r.tanggal_masuk || getTodayWIB()),
            String(r.ekspedisi ?? "").trim() || null,
            String(r.jenis_paket ?? "").trim() || null,
            String(r.catatan ?? "").trim() || null,
            status,
            auth.user.id,
            status === "diambil" ? getTodayWIB() : null,
          ],
        });
        inserted++;
      } else if (mod === "laundry") {
        const santriId = await findSantriByNamaOrNis(r.nama_santri, r.nis);
        const deskripsi = String(r.deskripsi ?? "").trim();
        if (!santriId || !deskripsi) { skipped++; continue; }
        const kamarId = await findOrCreateKamar(r.nama_kamar, 10);
        await db.execute({
          sql: "INSERT INTO laundry_keluhan (santri_id, kamar_id, pelapor_id, tanggal, jenis_keluhan, deskripsi, vendor_laundry, status, tindak_lanjut) VALUES (?,?,?,?,?,?,?,?,?)",
          args: [
            santriId,
            kamarId,
            auth.user.id,
            String(r.tanggal || getTodayWIB()),
            String(r.jenis_keluhan || "Lainnya"),
            deskripsi,
            String(r.vendor_laundry ?? "").trim() || null,
            ["dilaporkan", "diproses", "selesai"].includes(String(r.status)) ? String(r.status) : "dilaporkan",
            String(r.tindak_lanjut ?? "").trim() || null,
          ],
        });
        inserted++;
      } else {
        skipped++;
      }
    }

    return NextResponse.json({ ok: true, inserted, updated, skipped });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengimpor data.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
