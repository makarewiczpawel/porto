import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/** Polska odmiana przez liczbę: 1 wiersz, 2 wiersze, 5 wierszy. */
export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one;
  const lastTwo = count % 100;
  const last = count % 10;
  if (last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return few;
  return many;
}

/**
 * Pięć zajęć, pięć kolorów z ulicy. Klasy są wypisane w całości, bo Tailwind
 * znajduje je w kodzie jako tekst — sklejonych z kawałków by nie zobaczył.
 */
export const AREAS = {
  nauka: { solid: "bg-rio text-white", soft: "bg-rio-soft text-rio-deep", text: "text-rio", bar: "bg-rio" },
  gry: { solid: "bg-ocre text-ink", soft: "bg-ocre-soft text-ink", text: "text-ocre-deep", bar: "bg-ocre" },
  mow: { solid: "bg-telha text-white", soft: "bg-telha-soft text-telha-deep", text: "text-telha", bar: "bg-telha" },
  czytaj: { solid: "bg-vinho text-white", soft: "bg-vinho-soft text-vinho-deep", text: "text-vinho", bar: "bg-vinho" },
  slowa: { solid: "bg-verde text-white", soft: "bg-verde-soft text-verde-deep", text: "text-verde", bar: "bg-verde" },
} as const;
export type Area = keyof typeof AREAS;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "quiet";
  /** Kolor zajęcia, w którym stoi przycisk. Domyślnie rzeka. */
  area?: Area;
  size?: "md" | "sm";
};

export function Button({ variant = "primary", size = "md", area = "nauka", className, ...rest }: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold transition active:translate-y-px active:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed";
  const sizes =
    size === "sm" ? "rounded-xl px-4 py-2 text-sm" : "w-full rounded-2xl px-5 py-[15px] text-[17px]";
  const variants = {
    primary: AREAS[area].solid + " hover:brightness-110",
    ghost: "bg-surface text-ink border-[1.5px] border-line-strong hover:border-ink-3",
    quiet: "bg-transparent text-ink-2 hover:text-ink",
  }[variant];
  return <button className={cx(base, sizes, variants, className)} {...rest} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-2xl bg-surface p-4", className)}>{children}</div>
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("text-[16px] font-semibold text-ink", className)}>
      {children}
    </div>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "good" | "bad" | "warm";
}) {
  const tones = {
    neutral: "bg-surface-3 text-ink-2 border-line",
    accent: "bg-accent-soft text-accent border-accent-line",
    good: "bg-good-soft text-good border-good-line",
    bad: "bg-bad-soft text-bad border-bad-line",
    warm: "bg-warm-soft text-warm border-warm/25",
  }[tone];
  return (
    <span className={cx("inline-block rounded-full border px-2 py-0.5 text-[12px] font-semibold", tones)}>
      {children}
    </span>
  );
}

export function ProgressRing({ value, max, label }: { value: number; max: number; label: string }) {
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <div className="relative h-44 w-44">
      <svg width="176" height="176" viewBox="0 0 176 176" className="-rotate-90">
        {/* Tor cieńszy od wypełnienia: pusty pierścień ma wyglądać jak miejsce
            czekające na wypełnienie, a nie jak ciemne koło. */}
        <circle cx="88" cy="88" r={radius} fill="none" stroke="var(--color-surface-3)" strokeWidth="9" />
        <circle
          cx="88"
          cy="88"
          r={radius}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center justify-items-center text-center">
        <div className="text-[44px] font-bold leading-none tracking-[-0.03em] tnum">
          {value}
          <span className="text-[22px] font-semibold text-ink-3">/{max}</span>
        </div>
        <div className="mt-1 text-xs text-ink-3">{label}</div>
      </div>
    </div>
  );
}

export function Spinner({ label = "Ładowanie…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-3" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
      {label}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: { label: string; to: string };
}) {
  return (
    <div className="grid justify-items-center gap-3 py-14 text-center">
      <div className="text-lg font-semibold">{title}</div>
      {hint && <p className="max-w-[32ch] text-sm text-ink-2">{hint}</p>}
      {action && (
        <Link
          to={action.to}
          className="rounded-xl border border-line-strong bg-surface px-4 py-2 text-sm font-semibold"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-bad-line bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
      {children}
    </div>
  );
}

/**
 * Podpowiedź klawisza — tylko na komputerze, gdzie jest klawiatura.
 * Na telefonie znika, żeby nie zaśmiecać przycisków.
 */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "hidden min-w-[20px] place-items-center rounded-md border border-line-strong px-1.5 py-px font-[inherit] text-[11px] font-medium leading-4 text-ink-3 lg:inline-grid",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Pasek postępu — gruby na tyle, żeby kolor było widać. */
export function Bar({ value, area = "nauka", label, className }: { value: number; area?: Area; label?: string; className?: string }) {
  const pct = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div
      className={cx("h-2.5 overflow-hidden rounded-full bg-surface-3", className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cx("h-full rounded-full transition-[width] duration-500", AREAS[area].bar)}
        style={{ width: `${pct === 0 ? 0 : Math.max(pct, 3)}%` }}
      />
    </div>
  );
}

/** Góra ekranu pełnoekranowego: wyjście, postęp i licznik. */
export function TopBar({
  onClose,
  value,
  area,
  right,
  closeLabel = "Zakończ",
}: {
  onClose: () => void;
  value: number;
  area: Area;
  right?: ReactNode;
  closeLabel?: string;
}) {
  return (
    <div className="flex items-center gap-3 pb-2">
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="-ml-2 grid h-10 w-10 flex-none place-items-center rounded-full text-ink-2 hover:bg-surface-2"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <Bar value={value} area={area} label="Postęp" className="flex-1" />
      {right !== undefined && <span className="min-w-[2.5rem] text-right text-[14px] font-semibold text-ink-2 tnum">{right}</span>}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="-ml-1 inline-flex items-center gap-1 rounded-lg py-1 pr-2 text-[15px] font-medium text-ink-2 hover:text-ink">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m14.5 6-6 6 6 6" />
      </svg>
      {children}
    </Link>
  );
}

/** Identyfikator rundy; wysłany drugi raz nie liczy się podwójnie. */
export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
