/**
 * Motywacja: poziom z punktami, tydzień z serią, odznaki i najbliższy cel.
 *
 * Wszystkie liczby przychodzą z `/api/stats/motivation` — serwer liczy je
 * z historii nauki, więc ekran niczego tu nie dopowiada od siebie.
 */
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { api } from "@/api/client";
import type { Badge, Motivation } from "@/api/types";
import { cx, plural } from "./ui";

export function useMotivation() {
  return useQuery({
    queryKey: ["motivation"],
    queryFn: () => api.get<Motivation>("/api/stats/motivation"),
  });
}

/** Polska forma „punktów”: 1 punkt, 2 punkty, 5 punktów. Skrót XP zostaje
 *  tylko tam, gdzie liczba stoi sama, jak na liczniku. */
export function points(count: number) {
  return plural(count, "punkt", "punkty", "punktów");
}

// ── ikony ────────────────────────────────────────────────────────────────
export function FlameIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d={FLAME} />
    </svg>
  );
}

// Płomień w kształcie z zestawu Lucide (licencja ISC).
const FLAME = "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z";

const BADGE_GLYPHS: Record<Badge["id"], ReactNode> = {
  // Słownictwo: „ã” — litera, której nie ma w polskim, a w portugalskim jest
  // na każdym kroku.
  words: <text x="12" y="17.2" textAnchor="middle" fontSize="17" fontWeight="600" fontFamily="var(--font-pt)" fill="currentColor" stroke="none">ã</text>,
  streak: <path d={FLAME} fill="currentColor" />,
  mastered: <path d="M7.5 12a2.6 2.6 0 1 1 0 .01M7.5 9.4c2.6 0 6.4 5.2 9 5.2a2.6 2.6 0 1 0 0-5.2c-2.6 0-6.4 5.2-9 5.2" />,
  answers: <path d="m6.5 12.5 3.6 3.5 7.4-8" />,
  decks: (
    <>
      <rect x="6" y="8.5" width="9.5" height="10" rx="1.6" />
      <path d="M9 5.5h7.4A1.6 1.6 0 0 1 18 7.1v8.4" />
    </>
  ),
  perfect: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </>
  ),
};

/** Medal odznaki. Zdobyta świeci ochrą, niezdobyta jest szkicem do wypełnienia. */
export function BadgeMedal({
  badge,
  size = 52,
  className,
}: {
  badge: Pick<Badge, "id" | "tier">;
  size?: number;
  className?: string;
}) {
  const earned = badge.tier > 0;
  return (
    <span
      className={cx(
        "relative grid flex-none place-items-center rounded-full",
        earned
          ? "bg-[radial-gradient(circle_at_30%_25%,var(--color-gold-bright),var(--color-gold)_75%)] text-white shadow-[0_6px_14px_-6px_var(--color-gold)]"
          : "border-2 border-dashed border-line-strong bg-surface-2 text-ink-3",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {earned && <span className="absolute inset-[3px] rounded-full border border-white/45" />}
      <svg
        viewBox="0 0 24 24"
        style={{ width: size * 0.5, height: size * 0.5 }}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {BADGE_GLYPHS[badge.id]}
      </svg>
      {badge.tier > 1 && (
        <span className="absolute -right-1 -bottom-1 grid h-[19px] min-w-[19px] place-items-center rounded-full border-2 border-surface bg-ink px-1 text-[10px] font-bold text-surface tnum">
          {badge.tier}
        </span>
      )}
    </span>
  );
}

// ── poziom ───────────────────────────────────────────────────────────────
export function LevelMedal({ level, className }: { level: number; className?: string }) {
  return (
    <span
      className={cx(
        "grid h-12 w-12 flex-none place-items-center rounded-2xl bg-[linear-gradient(150deg,var(--color-gold-bright),var(--color-gold))] text-[20px] font-extrabold text-[#2a1a02] shadow-[0_8px_18px_-8px_rgb(0_0_0/0.6)] tnum",
        className,
      )}
      aria-hidden="true"
    >
      {level}
    </span>
  );
}

/** Pasek punktów do następnego poziomu. `onGlaze` — na kobaltowym panelu. */
export function XpBar({
  xp,
  onGlaze = false,
}: {
  xp: Motivation["xp"];
  onGlaze?: boolean;
}) {
  const toGo = xp.next_level_at - xp.total;
  const pct = Math.round(xp.progress * 100);
  return (
    <div>
      <div
        className={cx("h-2.5 overflow-hidden rounded-full", onGlaze ? "bg-white/15" : "bg-surface-3")}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Postęp do poziomu ${xp.level + 1}`}
      >
        <div
          className="animate-fill h-full rounded-full bg-[linear-gradient(90deg,var(--color-gold),var(--color-gold-bright))]"
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
      <div
        className={cx(
          "mt-1.5 flex justify-between gap-2 text-[12px] tnum",
          onGlaze ? "text-white/75" : "text-ink-3",
        )}
      >
        <span>
          {toGo} {points(toGo)} do poziomu {xp.level + 1}
        </span>
        {xp.today > 0 && (
          <span className={cx("font-semibold", onGlaze ? "text-gold-bright" : "text-gold")}>
            +{xp.today} dziś
          </span>
        )}
      </div>
    </div>
  );
}

// ── tydzień ──────────────────────────────────────────────────────────────
const WEEKDAYS = ["Nd", "Pn", "Wt", "Śr", "Cz", "Pt", "So"];

/** Siedem ostatnich dni: koral z ptaszkiem — cel zrobiony; obwódka — była
 *  nauka, ale za mało; pusty — przerwa. Dziś ma podpis pogrubiony. */
export function WeekStrip({ week }: { week: Motivation["week"] }) {
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="Ostatnie 7 dni">
      {week.map((day, index) => {
        const today = index === week.length - 1;
        const weekday = WEEKDAYS[new Date(`${day.date}T12:00:00`).getDay()];
        const state = day.goal_met ? "cel zrobiony" : day.reviews > 0 ? `${day.reviews} kart` : "przerwa";
        return (
          <li key={day.date} className="grid justify-items-center gap-1" aria-label={`${weekday}: ${state}`}>
            <span
              className={cx(
                "grid h-9 w-9 place-items-center rounded-full text-[11px] font-bold",
                day.goal_met
                  ? "bg-warm text-white"
                  : day.reviews > 0
                    ? "border-2 border-warm/60 text-warm"
                    : "border-2 border-dashed border-line-strong text-ink-3",
                today && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
              )}
            >
              {day.goal_met ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5.5 12.5 4 4 9-9.5" />
                </svg>
              ) : day.reviews > 0 ? (
                <span className="tnum">{day.reviews}</span>
              ) : null}
            </span>
            <span className={cx("text-[11px]", today ? "font-bold text-ink" : "text-ink-3")}>{weekday}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ── najbliższy cel ───────────────────────────────────────────────────────
export function NextGoal({ motivation }: { motivation: Motivation }) {
  const goal = motivation.next_goal;
  if (!goal) return null;
  const badge = motivation.badges.find((entry) => entry.id === goal.badge);
  if (!badge) return null;
  const current = goal.badge === "streak" ? motivation.streak : badge.value;
  const below = [0, ...badge.tiers.filter((tier) => tier <= current)].pop() ?? 0;
  const pct = Math.round(((current - below) / Math.max(goal.target - below, 1)) * 100);

  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3.5">
      <BadgeMedal badge={{ id: goal.badge, tier: 0 }} size={46} className="border-gold/50 text-gold" />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold">Następna odznaka</div>
        <div className="text-[15.5px] font-semibold leading-tight">„{goal.title}”</div>
        <div className="mt-0.5 text-[12.5px] text-ink-2">
          jeszcze <b className="tnum">{goal.missing}</b> {missingUnit(goal.badge, goal.missing)}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gold/20">
          <div className="h-full rounded-full bg-gold" style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
      </div>
    </div>
  );
}

/** Jednostka brakującej liczby w mianowniku zdania „jeszcze N …”. */
export function missingUnit(id: Badge["id"], count: number): string {
  switch (id) {
    case "words":
      return plural(count, "słowo do nauczenia", "słowa do nauczenia", "słów do nauczenia");
    case "streak":
      return plural(count, "dzień z rzędu", "dni z rzędu", "dni z rzędu");
    case "mastered":
      return plural(count, "słowo do utrwalenia", "słowa do utrwalenia", "słów do utrwalenia");
    case "answers":
      return plural(count, "odpowiedź", "odpowiedzi", "odpowiedzi");
    case "decks":
      return plural(count, "talia do ukończenia", "talie do ukończenia", "talii do ukończenia");
    case "perfect":
      return plural(count, "sesja bez błędu", "sesje bez błędu", "sesji bez błędu");
  }
}

/** Opis odznaki — co trzeba zrobić, żeby ją zdobyć. */
export const BADGE_HINTS: Record<Badge["id"], string> = {
  words: "słowa, które przeszły już do powtórek",
  streak: "najdłuższa seria dni z wykonanym celem",
  mastered: "słowa, które wracają rzadziej niż co 3 tygodnie",
  answers: "wszystkie odpowiedzi w sesjach",
  decks: "talie, w których znasz każde słowo",
  perfect: "sesje od 10 kart w górę bez jednej pomyłki",
};

// ── nowe odznaki od ostatniego razu ──────────────────────────────────────
const SEEN_KEY = "porto-seen-progress";

type Seen = { level: number; tiers: Record<string, number> };

function readSeen(): Seen | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as Seen) : null;
  } catch {
    return null;
  }
}

/**
 * Co przybyło od ostatniego podsumowania: nowy poziom i nowe stopnie odznak.
 *
 * Pamięć „co już widziałeś” leży na urządzeniu — to tylko wygoda pokazania
 * gratulacji raz, a nie stan nauki. Bez niej (pierwsze uruchomienie, tryb
 * prywatny) po prostu nie ma czego świętować; liczby i tak są na serwerze.
 */
export function takeUnlocks(motivation: Motivation): { levelUp: boolean; badges: Badge[] } {
  const seen = readSeen();
  const now: Seen = {
    level: motivation.xp.level,
    tiers: Object.fromEntries(motivation.badges.map((badge) => [badge.id, badge.tier])),
  };
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(now));
  } catch {
    // Brak pamięci na urządzeniu — gratulacje przepadną, nauka nie.
  }
  if (!seen) return { levelUp: false, badges: [] };
  return {
    levelUp: motivation.xp.level > seen.level,
    badges: motivation.badges.filter((badge) => badge.tier > (seen.tiers[badge.id] ?? 0)),
  };
}
