export const CHECKLIST_5R_ITEMS = [
  { key: "lampu_mati", label: "Lampu mati" },
  { key: "kipas_ac_mati", label: "Kipas angin / AC mati" },
  { key: "lantai_bersih", label: "Lantai bersih" },
  { key: "tidak_ada_baju_gantung", label: "Tidak ada baju bergantung di kamar (di ranjang / lemari luar)" },
  { key: "atas_exl_rapih", label: "Atas EXL rapih" },
  { key: "jemuran_handuk", label: "Jemuran handuk rapih" },
  { key: "rak_sepatu", label: "Rak sepatu rapih" },
  { key: "rak_ember", label: "Rak ember rapih" },
  { key: "depan_kamar_bersih", label: "Depan kamar bersih" },
  { key: "gorden_dibuka", label: "Gorden dibuka" },
] as const;

export type Checklist5RKey = (typeof CHECKLIST_5R_ITEMS)[number]["key"];

export const WAKTU_SHOLAT_OPTIONS = [
  "Subuh",
  "Dzuhur",
  "Asar",
  "Maghrib",
  "Isya",
  "Tahajud",
] as const;

export const RIBAT_SCHEDULE_ITEMS = [
  {
    key: "jam_2230",
    waktu: "22.30",
    label: "Keliling luar asrama memastikan santri kembali ke asrama",
  },
  {
    key: "jam_2300",
    waktu: "23.00",
    label: "Memimpin doa dan dzikir istighfar",
  },
  {
    key: "jam_2330",
    waktu: "23.30",
    label: "Keliling memastikan lampu mati, tidak ada yang tidur di bawah, menyuruh kembali ke kamar masing-masing",
  },
  {
    key: "jam_0000",
    waktu: "00.00",
    label: "Memastikan pojok-pojok aman (WC, jemuran, dll.) & mengunci gerbang asrama",
  },
  {
    key: "jam_0100_0300",
    waktu: "01.00–03.00",
    label: "Cek berkala keamanan asrama",
  },
  {
    key: "jam_0330",
    waktu: "03.30",
    label: "Menyalakan alarm asrama",
  },
] as const;

export type RibatItemKey = (typeof RIBAT_SCHEDULE_ITEMS)[number]["key"];
