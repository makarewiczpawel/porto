/** Drzwi do zajęcia: łuk, płyciny i mosiężna gałka. Jedne na każde wejście. */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { AREAS, cx, type Area } from "./ui";

export function Door({ to, area, title, hint, children }: { to: string; area: Area; title: string; hint: string; children: ReactNode }) {
  return (
    <Link to={to} className="group block min-w-0 rounded-xl text-center">
      <span className={cx("door relative block aspect-[4/5] overflow-hidden border-[5px] border-surface", AREAS[area].solid)}>
        {/* płyciny */}
        <span className="absolute inset-x-[13%] bottom-[7%] top-[64%] flex gap-[8%] opacity-25">
          <span className="flex-1 rounded-[4px] border-2 border-current" />
          <span className="flex-1 rounded-[4px] border-2 border-current" />
        </span>
        <span className="absolute left-1/2 top-[36%] block w-[44%] -translate-x-1/2 -translate-y-1/2 transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
          {children}
        </span>
        <span className="absolute right-[9%] top-[56%] h-2 w-2 rounded-full bg-ocre ring-2 ring-black/15" />
      </span>
      <span className="mt-2 block text-[17px] font-semibold leading-tight">{title}</span>
      <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-2">{hint}</span>
    </Link>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function GamesGlyph() {
  return (
    <svg viewBox="0 0 48 48" {...line} aria-hidden="true">
      <rect x="6" y="14" width="20" height="26" rx="4" transform="rotate(-10 16 27)" fill="#fff" />
      <rect x="21" y="9" width="20" height="26" rx="4" transform="rotate(9 31 22)" fill="#fff" />
      <path d="M27.5 26.5 32 14.5l3.5 12.5M28.8 23.4l5.6.8" />
      <path d="M12 26q4-5 8 0" />
    </svg>
  );
}

export function MicGlyph() {
  return (
    <svg viewBox="0 0 48 48" {...line} aria-hidden="true">
      <rect x="17" y="5" width="14" height="24" rx="7" fill="currentColor" fillOpacity=".25" />
      <path d="M10 23a14 14 0 0 0 28 0M24 37v7M17 44h14" />
    </svg>
  );
}

export function BookGlyph() {
  return (
    <svg viewBox="0 0 48 48" {...line} aria-hidden="true">
      <path d="M24 13C19 8 11 8 5 10v28c6-2 14-2 19 3 5-5 13-5 19-3V10c-6-2-14-2-19 3Z" fill="currentColor" fillOpacity=".2" />
      <path d="M24 13v28M11 18c3-.6 6-.4 8 .8M11 25c3-.6 6-.4 8 .8M37 18c-3-.6-6-.4-8 .8M37 25c-3-.6-6-.4-8 .8" />
    </svg>
  );
}
