export type FontScale = "kecil" | "normal" | "besar";
export type LoaderStyle = "cincin-emas" | "pulse-logo" | "minimalis";

export interface BrandingSettings {
  app_name: string;
  app_subtitle: string;
  slogan: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  light_bg: string;
  dark_bg: string;
  font_family: string;
  font_scale: FontScale;
  loader_style: LoaderStyle;
  loader_messages: string[];
  footer_text: string;
}

export const FONT_OPTIONS: { value: string; label: string; cssStack: string }[] = [
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans (Default)", cssStack: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { value: "Inter", label: "Inter", cssStack: "'Inter', system-ui, sans-serif" },
  { value: "Poppins", label: "Poppins", cssStack: "'Poppins', system-ui, sans-serif" },
  { value: "DM Sans", label: "DM Sans", cssStack: "'DM Sans', system-ui, sans-serif" },
  { value: "Outfit", label: "Outfit", cssStack: "'Outfit', system-ui, sans-serif" },
  { value: "Nunito", label: "Nunito", cssStack: "'Nunito', system-ui, sans-serif" },
  { value: "Sora", label: "Sora", cssStack: "'Sora', system-ui, sans-serif" },
];

export const FONT_SCALE_MAP: Record<FontScale, string> = {
  kecil: "14px",
  normal: "15px",
  besar: "16.5px",
};

export const DEFAULT_BRANDING: BrandingSettings = {
  app_name: "TIM PEMBINAAN PUTRA",
  app_subtitle: "Sistem Monitoring & Pengasuhan Asrama",
  slogan: "Satu Hati Menginspirasi, Bersama Tuntaskan Misi.",
  logo_url: "/logo-emblem.png",
  primary_color: "#7e0f26",
  accent_color: "#f1b70e",
  light_bg: "#fdf8f3",
  dark_bg: "#12060b",
  font_family: "Plus Jakarta Sans",
  font_scale: "normal",
  loader_style: "cincin-emas",
  loader_messages: [
    "Menyiapkan ruang kerja pembinaan asrama...",
    "Menyelaraskan laporan 5R, ibadah, dan kesehatan...",
    "Satu Hati Menginspirasi, Bersama Tuntaskan Misi.",
  ],
  footer_text: "TIM PEMBINAAN PUTRA · Satu Hati Menginspirasi, Bersama Tuntaskan Misi.",
};

export function sanitizeBranding(input: Partial<BrandingSettings> | null | undefined): BrandingSettings {
  if (!input) return DEFAULT_BRANDING;
  const fontScale: FontScale =
    input.font_scale === "kecil" || input.font_scale === "besar" ? input.font_scale : "normal";
  const loaderStyle: LoaderStyle =
    input.loader_style === "pulse-logo" || input.loader_style === "minimalis"
      ? input.loader_style
      : "cincin-emas";
  const fontFamily = FONT_OPTIONS.some((f) => f.value === input.font_family)
    ? String(input.font_family)
    : DEFAULT_BRANDING.font_family;
  const messages = Array.isArray(input.loader_messages)
    ? input.loader_messages.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
    : DEFAULT_BRANDING.loader_messages;
  const hexOk = (v: unknown, fb: string) =>
    typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : fb;

  return {
    app_name: String(input.app_name || DEFAULT_BRANDING.app_name).trim().slice(0, 80),
    app_subtitle: String(input.app_subtitle || DEFAULT_BRANDING.app_subtitle).trim().slice(0, 120),
    slogan: String(input.slogan || DEFAULT_BRANDING.slogan).trim().slice(0, 160),
    logo_url: String(input.logo_url || DEFAULT_BRANDING.logo_url).trim() || DEFAULT_BRANDING.logo_url,
    primary_color: hexOk(input.primary_color, DEFAULT_BRANDING.primary_color),
    accent_color: hexOk(input.accent_color, DEFAULT_BRANDING.accent_color),
    light_bg: hexOk(input.light_bg, DEFAULT_BRANDING.light_bg),
    dark_bg: hexOk(input.dark_bg, DEFAULT_BRANDING.dark_bg),
    font_family: fontFamily,
    font_scale: fontScale,
    loader_style: loaderStyle,
    loader_messages: messages.length ? messages : DEFAULT_BRANDING.loader_messages,
    footer_text: String(input.footer_text || DEFAULT_BRANDING.footer_text).trim().slice(0, 180),
  };
}

export function getGoogleFontHref(fontFamily: string): string {
  const safe = FONT_OPTIONS.some((f) => f.value === fontFamily) ? fontFamily : "Plus Jakarta Sans";
  const encoded = encodeURIComponent(safe).replace(/%20/g, "+");
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;500;600;700;800&display=swap`;
}
