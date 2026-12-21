"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  DEFAULT_BRANDING,
  FONT_OPTIONS,
  FONT_SCALE_MAP,
  getGoogleFontHref,
  sanitizeBranding,
  type BrandingSettings,
} from "@/lib/branding";

interface BrandContextValue {
  branding: BrandingSettings;
  setBranding: (next: BrandingSettings) => void;
  refreshBranding: () => Promise<void>;
}

const BrandContext = createContext<BrandContextValue>({
  branding: DEFAULT_BRANDING,
  setBranding: () => {},
  refreshBranding: async () => {},
});

export function useBrand() {
  return useContext(BrandContext);
}

function applyBrandingToDocument(b: BrandingSettings) {
  const root = document.documentElement;
  root.style.setProperty("--brand-primary", b.primary_color);
  root.style.setProperty("--brand-accent", b.accent_color);
  root.style.setProperty("--brand-bg-light", b.light_bg);
  root.style.setProperty("--brand-bg-dark", b.dark_bg);
  const fontMeta = FONT_OPTIONS.find((f) => f.value === b.font_family) ?? FONT_OPTIONS[0];
  root.style.setProperty("--brand-font", fontMeta.cssStack);
  root.style.setProperty("--brand-font-size", FONT_SCALE_MAP[b.font_scale] || "15px");

  const linkId = "sim-dynamic-google-font";
  let link = document.getElementById(linkId) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  const href = getGoogleFontHref(b.font_family);
  if (link.href !== href) link.href = href;
}

export default function BrandProvider({
  initialBranding,
  children,
}: {
  initialBranding: BrandingSettings;
  children: React.ReactNode;
}) {
  const [branding, setBrandingState] = useState<BrandingSettings>(() =>
    sanitizeBranding(initialBranding)
  );

  function setBranding(next: BrandingSettings) {
    const clean = sanitizeBranding(next);
    setBrandingState(clean);
    applyBrandingToDocument(clean);
  }

  async function refreshBranding() {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.settings) {
        setBranding(data.settings);
      }
    } catch {
      // tetap gunakan nilai fallback yang ada
    }
  }

  useEffect(() => {
    applyBrandingToDocument(branding);
  }, [branding]);

  useEffect(() => {
    refreshBranding();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <BrandContext.Provider value={{ branding, setBranding, refreshBranding }}>
      {children}
    </BrandContext.Provider>
  );
}
