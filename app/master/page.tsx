"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Lock, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import { ALL_ROLES, canManageMaster, formatAmanahBadge, hasRole, type RoleCode, type SessionUser } from "@/lib/roles";

interface UserRow {
  id: number;
  nama: string;
  email: string;
  role_utama: RoleCode;
  role_tambahan: RoleCode | null;
  angkatan_binaan: number | null;
  is_active: number;
}
interface KamarRow {
  id: number;
  nama_kamar: string;
  angkatan: number;
  musyrif_id: number | null;
  nama_musyrif: string | null;
  jumlah_santri: number;
}
interface SantriRow {
  id: number;
  nis: string;
  nama: string;
  kamar_id: number | null;
  nama_kamar: string;
  angkatan: number;
  nama_ortu: string;
  no_wa_ortu: string;
  riwayat_medis: string;
}

export default function MasterPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [tab, setTab] = useState<"ustadz" | "kamar" | "santri">("ustadz");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [kamar, setKamar] = useState<KamarRow[]>([]);
  const [santri, setSantri] = useState<SantriRow[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Form Ustadz
  const [uNama, setUNama] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPass, setUPass] = useState("");
  const [uRoles, setURoles] = useState<RoleCode[]>(["musyrif"]);
  const [uAngkatan, setUAngkatan] = useState("10");

  // Form Kamar
  const [kNama, setKNama] = useState("");
  const [kAngkatan, setKAngkatan] = useState("10");
  const [kMusyrif, setKMusyrif] = useState("");

  // Form Santri
  const [sNis, setSNis] = useState("");
  const [sNama, setSNama] = useState("");
  const [sAngkatan, setSAngkatan] = useState("10");
  const [sKamar, setSKamar] = useState("");
  const [sOrtu, setSOrtu] = useState("");
  const [sWa, setSWa] = useState("");
  const [sMedis, setSMedis] = useState("");

  const loadAll = useCallback(async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    const meJ = await meRes.json();
    if (!meJ?.user) return;
    setUser(meJ.user);
    if (!canManageMaster(meJ.user)) return;

    const [uRes, kRes, sRes] = await Promise.all([
      fetch("/api/master/users", { cache: "no-store" }),
      fetch("/api/master/kamar", { cache: "no-store" }),
      fetch("/api/master/santri", { cache: "no-store" }),
    ]);
    const uJ = await uRes.json();
    const kJ = await kRes.json();
    const sJ = await sRes.json();
    if (uJ?.users) setUsers(uJ.users);
    if (kJ?.kamar) setKamar(kJ.kamar);
    if (sJ?.santri) setSantri(sJ.santri);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function toggleRole(code: RoleCode) {
    setErr("");
    if (uRoles.includes(code)) {
      setURoles(uRoles.filter((r) => r !== code));
      return;
    }
    if (uRoles.length >= 2) {
      setErr("Maksimal 2 amanah per ustadz! Lepas salah satu centang terlebih dahulu.");
      return;
    }
    setURoles([...uRoles, code]);
  }

  async function addUstadz(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/master/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nama: uNama,
        email: uEmail,
        password: uPass,
        roles: uRoles,
        angkatan_binaan: Number(uAngkatan),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Gagal menambah ustadz.");
      return;
    }
    setMsg("Akun ustadz berhasil ditambahkan.");
    setUNama("");
    setUEmail("");
    setUPass("");
    setURoles(["musyrif"]);
    loadAll();
  }

  async function addKamar(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/master/kamar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nama_kamar: kNama,
        angkatan: Number(kAngkatan),
        musyrif_id: kMusyrif ? Number(kMusyrif) : null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Gagal menambah kamar.");
      return;
    }
    setMsg("Kamar berhasil ditambahkan.");
    setKNama("");
    setKMusyrif("");
    loadAll();
  }

  async function addSantri(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/master/santri", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nis: sNis,
        nama: sNama,
        angkatan: Number(sAngkatan),
        kamar_id: sKamar ? Number(sKamar) : null,
        nama_ortu: sOrtu,
        no_wa_ortu: sWa,
        riwayat_medis: sMedis,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Gagal menambah santri.");
      return;
    }
    setMsg("Data santri berhasil ditambahkan.");
    setSNis("");
    setSNama("");
    setSOrtu("");
    setSWa("");
    setSMedis("");
    loadAll();
  }

  async function deleteItem(type: "users" | "kamar" | "santri", id: number) {
    if (!confirm("Yakin ingin menonaktifkan / menghapus data ini?")) return;
    await fetch(`/api/master/${type}?id=${id}`, { method: "DELETE" });
    loadAll();
  }

  const isDev = user ? hasRole(user, "master_developer") : false;
  const musyrifList = users.filter((u) => u.is_active === 1 && (u.role_utama === "musyrif" || u.role_tambahan === "musyrif"));
  const butuhAngkatan = uRoles.includes("musyrif") || uRoles.includes("pj_angkatan");

  if (user && !canManageMaster(user)) {
    return (
      <AppShell title="Master Data" subtitle="Khusus Master Developer & Admin Pembinaan">
        <div className="glass-card p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-rose-500" />
          <p className="mt-3 text-sm font-semibold">Anda tidak memiliki akses ke Master Data.</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Master Data"
      subtitle="Kelola Ustadz (maks. 2 amanah), Ruangan/Kamar, dan Data Santri"
    >
      <div className="space-y-4">
        <div className="glass-card inline-flex flex-wrap gap-1 p-1.5">
          {[
            { id: "ustadz", label: `Data Ustadz (${users.filter((u) => u.is_active === 1).length})` },
            { id: "kamar", label: `Kamar / Ruangan (${kamar.length})` },
            { id: "santri", label: `Data Santri (${santri.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id as "ustadz" | "kamar" | "santri");
                setErr("");
                setMsg("");
              }}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-sm"
                  : "text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {err && <div className="rounded-xl bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">{err}</div>}
        {msg && <div className="rounded-xl bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-200">{msg}</div>}

        {tab === "ustadz" && (
          <div className="grid gap-4 lg:grid-cols-5">
            <form onSubmit={addUstadz} className="glass-card space-y-3 p-4 sm:p-5 lg:col-span-2">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-sky-500" />
                <h2 className="text-base font-bold">Tambah Ustadz / Staf</h2>
              </div>
              <input required placeholder="Nama lengkap (misal: Ust. Ahmad Fauzi)" value={uNama} onChange={(e) => setUNama(e.target.value)} className="glass-input" />
              <input required type="email" placeholder="Email login" value={uEmail} onChange={(e) => setUEmail(e.target.value)} className="glass-input" />
              <input required type="password" minLength={6} placeholder="Password awal (min. 6 karakter)" value={uPass} onChange={(e) => setUPass(e.target.value)} className="glass-input" />

              <div>
                <p className="mb-1.5 text-xs font-semibold">
                  Pilih Amanah ({uRoles.length}/2 maksimal)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_ROLES.filter((r) => isDev || r.code !== "master_developer").map((r) => {
                    const checked = uRoles.includes(r.code);
                    return (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => toggleRole(r.code)}
                        className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                          checked
                            ? "border-sky-500 bg-sky-500/20 text-sky-800 dark:text-sky-200"
                            : "border-white/70 bg-white/50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                        }`}
                      >
                        {r.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {butuhAngkatan && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Angkatan Binaan</label>
                  <select value={uAngkatan} onChange={(e) => setUAngkatan(e.target.value)} className="glass-input">
                    <option value="10">Kelas 10</option>
                    <option value="11">Kelas 11</option>
                    <option value="12">Kelas 12</option>
                  </select>
                </div>
              )}

              <button type="submit" className="glass-btn-primary w-full">Simpan Ustadz</button>
            </form>

            <div className="glass-card overflow-hidden lg:col-span-3">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-900/5 uppercase text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Nama &amp; Email</th>
                      <th className="px-4 py-3">Amanah</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/50 dark:divide-white/10">
                    {users.filter((u) => u.is_active === 1).map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{u.nama}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                            {formatAmanahBadge(u)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {user?.id !== u.id && (
                            <button onClick={() => deleteItem("users", u.id)} className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10" title="Nonaktifkan">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "kamar" && (
          <div className="grid gap-4 lg:grid-cols-5">
            <form onSubmit={addKamar} className="glass-card space-y-3 p-4 sm:p-5 lg:col-span-2">
              <h2 className="text-base font-bold">Tambah Kamar / Ruangan</h2>
              <input required placeholder="Nama Kamar (misal: Abu Bakar 101)" value={kNama} onChange={(e) => setKNama(e.target.value)} className="glass-input" />
              <select value={kAngkatan} onChange={(e) => setKAngkatan(e.target.value)} className="glass-input">
                <option value="10">Kelas 10</option>
                <option value="11">Kelas 11</option>
                <option value="12">Kelas 12</option>
              </select>
              <select value={kMusyrif} onChange={(e) => setKMusyrif(e.target.value)} className="glass-input">
                <option value="">-- Pilih Wali Kamar / Musyrif (Opsional) --</option>
                {musyrifList.map((m) => (
                  <option key={m.id} value={m.id}>{m.nama} (Kls {m.angkatan_binaan ?? "-"})</option>
                ))}
              </select>
              <button type="submit" className="glass-btn-primary w-full">Simpan Kamar</button>
            </form>

            <div className="glass-card overflow-hidden lg:col-span-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/5 uppercase text-slate-600 dark:bg-white/5 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Kamar</th>
                    <th className="px-4 py-3">Musyrif</th>
                    <th className="px-4 py-3 text-center">Santri</th>
                    <th className="px-4 py-3 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/50 dark:divide-white/10">
                  {kamar.map((k) => (
                    <tr key={k.id}>
                      <td className="px-4 py-3 font-semibold">{k.nama_kamar} <span className="text-[11px] font-normal text-slate-500">(Kls {k.angkatan})</span></td>
                      <td className="px-4 py-3">{k.nama_musyrif || "-"}</td>
                      <td className="px-4 py-3 text-center">{k.jumlah_santri}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => deleteItem("kamar", k.id)} className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "santri" && (
          <div className="grid gap-4 lg:grid-cols-5">
            <form onSubmit={addSantri} className="glass-card space-y-2.5 p-4 sm:p-5 lg:col-span-2">
              <h2 className="text-base font-bold">Tambah Santri</h2>
              <input placeholder="NIS (Opsional)" value={sNis} onChange={(e) => setSNis(e.target.value)} className="glass-input" />
              <input required placeholder="Nama Lengkap Santri" value={sNama} onChange={(e) => setSNama(e.target.value)} className="glass-input" />
              <div className="grid grid-cols-2 gap-2">
                <select value={sAngkatan} onChange={(e) => setSAngkatan(e.target.value)} className="glass-input">
                  <option value="10">Kelas 10</option>
                  <option value="11">Kelas 11</option>
                  <option value="12">Kelas 12</option>
                </select>
                <select value={sKamar} onChange={(e) => setSKamar(e.target.value)} className="glass-input">
                  <option value="">-- Kamar --</option>
                  {kamar.map((k) => (
                    <option key={k.id} value={k.id}>{k.nama_kamar}</option>
                  ))}
                </select>
              </div>
              <input placeholder="Nama Orang Tua / Wali" value={sOrtu} onChange={(e) => setSOrtu(e.target.value)} className="glass-input" />
              <input placeholder="No. WA Orang Tua" value={sWa} onChange={(e) => setSWa(e.target.value)} className="glass-input" />
              <input placeholder="Riwayat Medis / Alergi (Opsional)" value={sMedis} onChange={(e) => setSMedis(e.target.value)} className="glass-input" />
              <button type="submit" className="glass-btn-primary w-full">Simpan Santri</button>
            </form>

            <div className="glass-card overflow-hidden lg:col-span-3">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-900/5 uppercase text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Santri</th>
                      <th className="px-4 py-3">Kamar</th>
                      <th className="px-4 py-3">Orang Tua</th>
                      <th className="px-4 py-3 text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/50 dark:divide-white/10">
                    {santri.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{s.nama}</p>
                          <p className="text-[11px] text-slate-500">Kls {s.angkatan} {s.nis ? `• ${s.nis}` : ""}</p>
                        </td>
                        <td className="px-4 py-3">{s.nama_kamar}</td>
                        <td className="px-4 py-3">
                          <p>{s.nama_ortu || "-"}</p>
                          <p className="text-[11px] text-slate-500">{s.no_wa_ortu}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => deleteItem("santri", s.id)} className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
