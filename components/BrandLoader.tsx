"use client";

import { DEFAULT_LOGO_DATA_URI } from "@/lib/logo-asset";

import { useEffect, useState } from "react";
import { useBrand } from "./BrandProvider";
import type { LoaderStyle } from "@/lib/branding";

export default function BrandLoader({
  overrideStyle,
  overrideMessages,
  compact = false,
}: {
  overrideStyle?: LoaderStyle;
  overrideMessages?: string[];
  compact?: boolean;
}) {
  const { branding } = useBrand();
  const style = overrideStyle ?? branding.loader_style;
  const messages = (overrideMessages && overrideMessages.length > 0
    ? overrideMessages
    : branding.loader_messages
  ).filter(Boolean);
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    if (messages.length <= 1) return;
    const timer = setInterval(() => {
      setMsgIdx((prev) => (prev + 1) % messages.length);
    }, 2200);
    return () => clearInterval(timer);
  }, [messages.length]);

  const currentMsg = messages[msgIdx % Math.max(1, messages.length)] || branding.slogan;

  return (
    <div
      className={`flex w-full flex-col items-center justify-center p-6 ${
        compact ? "min-h-[200px]" : "min-h-screen"
      }`}
    >
      <div className="glass-panel flex w-full max-w-sm flex-col items-center px-7 py-8 text-center">
        {style === "cincin-emas" && (
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div
              className="absolute inset-0 animate-spin rounded-full border-4 border-transparent"
              style={{ borderTopColor: branding.primary_color, borderRightColor: branding.accent_color }}
            />
            <div
              className="absolute inset-2 animate-spin rounded-full border-[3px] border-transparent [animation-direction:reverse] [animation-duration:1.4s]"
              style={{ borderBottomColor: branding.accent_color, borderLeftColor: branding.primary_color }}
            />
            <img
              src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }}
              alt={branding.app_name}
              className="h-14 w-14 rounded-full object-contain"
            />
          </div>
        )}

        {style === "pulse-logo" && (
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div
              className="absolute inset-1 animate-ping rounded-full opacity-25"
              style={{ backgroundColor: branding.accent_color }}
            />
            <img
              src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }}
              alt={branding.app_name}
              className="relative h-16 w-16 animate-pulse rounded-full object-contain"
            />
          </div>
        )}

        {style === "minimalis" && (
          <div className="flex flex-col items-center gap-3">
            <img
              src={branding.logo_url || "/logo-emblem.png"}
          onError={(e) => { if (e.currentTarget.src !== DEFAULT_LOGO_DATA_URI) e.currentTarget.src = DEFAULT_LOGO_DATA_URI; }}
              alt={branding.app_name}
              className="h-14 w-14 rounded-full object-contain"
            />
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-2.5 w-2.5 animate-bounce rounded-full"
                  style={{
                    backgroundColor: i === 1 ? branding.accent_color : branding.primary_color,
                    animationDelay: `${i * 0.15}s`,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        <p className="mt-4 text-sm font-extrabold tracking-wide text-slate-900 dark:text-white">
          {branding.app_name}
        </p>
        <p className="mt-1 min-h-[2.25rem] text-xs font-medium text-slate-600 dark:text-slate-300">
          {currentMsg}
        </p>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
          <div
            className="animate-brand-shimmer h-full w-1/2 rounded-full"
            style={{
              background: `linear-gradient(90deg, ${branding.primary_color}, ${branding.accent_color})`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
