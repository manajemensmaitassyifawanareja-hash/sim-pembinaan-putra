export type RoleCode =
  | "master_developer"
  | "wks_pembinaan"
  | "admin_pembinaan"
  | "pj_uks"
  | "tim_sarana"
  | "pj_angkatan"
  | "musyrif";

export interface SessionUser {
  id: number;
  nama: string;
  email: string;
  role_utama: RoleCode;
  role_tambahan: RoleCode | null;
  angkatan_binaan: number | null;
}

export const ALL_ROLES: { code: RoleCode; label: string; shortLabel: string; butuhAngkatan: boolean }[] = [
  { code: "master_developer", label: "Master Developer", shortLabel: "Master Dev", butuhAngkatan: false },
  { code: "wks_pembinaan", label: "WKS Pembinaan", shortLabel: "WKS", butuhAngkatan: false },
  { code: "admin_pembinaan", label: "Admin Pembinaan", shortLabel: "Admin", butuhAngkatan: false },
  { code: "pj_uks", label: "PJ UKS / Kesehatan", shortLabel: "PJ UKS", butuhAngkatan: false },
  { code: "tim_sarana", label: "Tim Sarana (Paket & Sarpras)", shortLabel: "Tim Sarana", butuhAngkatan: false },
  { code: "pj_angkatan", label: "PJ Angkatan", shortLabel: "PJ Angkatan", butuhAngkatan: true },
  { code: "musyrif", label: "Musyrif (Wali Kamar)", shortLabel: "Musyrif", butuhAngkatan: true },
];

export const ROLE_LABEL: Record<string, string> = {
  master_developer: "Master Developer",
  wks_pembinaan: "WKS Pembinaan",
  admin_pembinaan: "Admin Pembinaan",
  pj_uks: "PJ UKS",
  tim_sarana: "Tim Sarana",
  pj_angkatan: "PJ Angkatan",
  musyrif: "Musyrif",
};

export function isValidRole(value: string): value is RoleCode {
  return ALL_ROLES.some((r) => r.code === value);
}

export function getUserRoles(user: Pick<SessionUser, "role_utama" | "role_tambahan">): RoleCode[] {
  const list: RoleCode[] = [user.role_utama];
  if (user.role_tambahan && user.role_tambahan !== user.role_utama) {
    list.push(user.role_tambahan);
  }
  return list;
}

export function hasRole(user: Pick<SessionUser, "role_utama" | "role_tambahan">, ...roles: RoleCode[]): boolean {
  const owned = getUserRoles(user);
  return roles.some((r) => owned.includes(r));
}

export function isMasterDev(user: Pick<SessionUser, "role_utama" | "role_tambahan">): boolean {
  return hasRole(user, "master_developer");
}

export function formatAmanahBadge(user: Pick<SessionUser, "role_utama" | "role_tambahan" | "angkatan_binaan">): string {
  const labels = getUserRoles(user).map((r) => {
    const base = ROLE_LABEL[r] ?? r;
    if ((r === "musyrif" || r === "pj_angkatan") && user.angkatan_binaan) {
      return `${base} ${user.angkatan_binaan}`;
    }
    return base;
  });
  return labels.join(" + ");
}

export function canManageMaster(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "admin_pembinaan");
}

export function canAccessAdmin(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "admin_pembinaan");
}

export function canViewAllAngkatan(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "wks_pembinaan", "admin_pembinaan", "tim_sarana");
}

export function canMonitorMusyrif(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "wks_pembinaan", "pj_angkatan");
}

export function canAccessFaceToFace(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "wks_pembinaan", "pj_angkatan", "musyrif");
}

export function canViewSensitiveF2F(
  user: SessionUser,
  recordMusyrifId: number,
  santriAngkatan: number | null
): boolean {
  if (hasRole(user, "master_developer", "wks_pembinaan")) return true;
  if (user.id === recordMusyrifId) return true;
  if (hasRole(user, "pj_angkatan") && user.angkatan_binaan === santriAngkatan) return true;
  return false;
}

export function canAccessKesehatan(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "wks_pembinaan", "admin_pembinaan", "pj_uks", "pj_angkatan", "musyrif");
}

export function canHandleKesehatan(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "pj_uks");
}

export function canManagePaket(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "admin_pembinaan", "tim_sarana");
}

export function canUpdateLaundry(user: SessionUser): boolean {
  return hasRole(user, "master_developer", "wks_pembinaan", "admin_pembinaan", "pj_angkatan");
}

export function normalizeWaNumber(raw: string | null | undefined): string {
  if (!raw) return "";
  let digits = String(raw).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  }
  return digits.length >= 9 ? digits : "";
}

export function buildWaLink(raw: string | null | undefined, message: string): string | null {
  const num = normalizeWaNumber(raw);
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export function getTodayWIB(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function getCurrentMonthWIB(): string {
  return getTodayWIB().slice(0, 7);
}

export function formatTanggalIndo(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(d);
}
