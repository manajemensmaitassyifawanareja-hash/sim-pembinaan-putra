import type { Metadata } from "next";
import "./globals.css";
import BrandProvider from "@/components/BrandProvider";
import { getAppSettings } from "@/lib/db-init";
import { FONT_OPTIONS, FONT_SCALE_MAP, getGoogleFontHref } from "@/lib/branding";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getAppSettings();
  return {
    title: `${s.app_name} — ${s.app_subtitle}`,
    description: s.slogan,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialBranding = await getAppSettings();
  const fontMeta = FONT_OPTIONS.find((f) => f.value === initialBranding.font_family) ?? FONT_OPTIONS[0];
  const fontHref = getGoogleFontHref(initialBranding.font_family);
  const rootStyle = {
    "--brand-primary": initialBranding.primary_color,
    "--brand-accent": initialBranding.accent_color,
    "--brand-bg-light": initialBranding.light_bg,
    "--brand-bg-dark": initialBranding.dark_bg,
    "--brand-font": fontMeta.cssStack,
    "--brand-font-size": FONT_SCALE_MAP[initialBranding.font_scale] || "15px",
  } as React.CSSProperties;

  return (
    <html lang="id" style={rootStyle} suppressHydrationWarning>
      <head>
        <link id="sim-dynamic-google-font" rel="stylesheet" href={fontHref} />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('sim-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}`,
          }}
        />
      </head>
      <body className="antialiased">
        <BrandProvider initialBranding={initialBranding}>{children}</BrandProvider>
      </body>
    </html>
  );
}
