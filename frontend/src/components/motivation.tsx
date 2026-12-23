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
import { DayHouse } from "./scene/Ribeira";
import { Bar, cx, plural } from "./ui";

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
  words: <text x="12" y="17.2" textAnchor="middle" fontSize="17" fontWeight="600" fontFamily="var(--font-ui)" fill="currentColor" stroke="none">ã</text>,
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
  games: (
    <>
      <rect x="5.5" y="7" width="8" height="11" rx="1.6" transform="rotate(-8 9.5 12.5)" />
      <path d="M13.5 5.5l3.7.7a1.5 1.5 0 0 1 1.2 1.8l-1.4 7a1.5 1.5 0 0 1-1.4 1.2" />
    </>
  ),
  reading: <path d="M12 8c-2-1.5-4.5-1.5-7-.9v9.8c2.5-.6 5-.6 7 .9 2-1.5 4.5-1.5 7-.9V7.1C16.5 6.5 14 6.5 12 8zM12 8v9.8" />,
  // Mikrofon — „Mów na głos”.
  speaking: (
    <>
      <rect x="9.5" y="4" width="5" height="10" rx="2.5" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3" />
    </>
  ),
};

/** Każda odznaka ma swój kolor — ten sam, co zajęcie, za które się ją dostaje. */
const BADGE_COLORS: Record<Badge["id"], string> = {
  words: "bg-verde text-white",
  streak: "bg-ocre text-ink",
  mastered: "bg-rio text-white",
  answers: "bg-telha text-white",
  decks: "bg-verde text-white",
  perfect: "bg-vinho text-white",
  speaking: "bg-telha text-white",
  games: "bg-ocre text-ink",
  reading: "bg-vinho text-white",
};

/** Znak odznaki. Zdobyta jest w kolorze, niezdobyta to sam kontur. */
export function BadgeMedal({
  badge,
  size = 44,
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
        earned ? BADGE_COLORS[badge.id] : "border-2 border-dashed border-line-strong text-ink-3",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        style={{ width: size * 0.5, height: size * 0.5 }}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {BADGE_GLYPHS[badge.id]}
      </svg>
    </span>
  );
}

// ── poziom ───────────────────────────────────────────────────────────────
/** Punkty do następnego poziomu. */
export function XpBar({ xp }: { xp: Motivation["xp"] }) {
  const toGo = xp.next_level_at - xp.total;
  return (
    <div>
      <Bar value={xp.progress} label={`Postęp do poziomu ${xp.level + 1}`} />
      <div className="mt-2 flex justify-between gap-2 text-[14px] text-ink-2 tnum">
        <span>
          {toGo} {points(toGo)} do poziomu {xp.level + 1}
        </span>
        {xp.today > 0 && <span className="font-semibold text-good">+{xp.today} dziś</span>}
      </div>
    </div>
  );
}

// ── tydzień ──────────────────────────────────────────────────────────────
const WEEKDAYS = ["Nd", "Pn", "Wt", "Śr", "Cz", "Pt", "So"];

/** Siedem ostatnich dni jako kamienice: cały dom świeci — cel zrobiony; jedno
 *  okno — była nauka, ale za mało; szary dom — przerwa. */
export function WeekStrip({ week }: { week: Motivation["week"] }) {
  return (
    <ol className="grid grid-cols-7 items-end gap-1.5" aria-label="Ostatnie 7 dni">
      {week.map((day, index) => {
        const today = index === week.length - 1;
        const weekday = WEEKDAYS[new Date(`${day.date}T12:00:00`).getDay()];
        const state = day.goal_met ? "cel zrobiony" : day.reviews > 0 ? `${day.reviews} kart` : "przerwa";
        return (
          <li key={day.date} className="grid justify-items-center gap-1.5" aria-label={`${weekday}: ${state}`}>
            <DayHouse state={day.goal_met ? "done" : day.reviews > 0 ? "some" : "none"} index={index} />
            <span className={cx("text-[14px]", today ? "font-bold text-ink" : "text-ink-2")}>{today ? "dziś" : weekday}</span>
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
    <div className="flex items-center gap-4">
      <BadgeMedal badge={{ id: goal.badge, tier: 0 }} size={44} />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] text-ink-2">Następna odznaka</div>
        <div className="text-[16px] font-medium leading-snug">„{goal.title}”</div>
        <Bar value={pct / 100} className="mt-2 h-2" />
        <div className="mt-1.5 text-[14px] text-ink-2">
          jeszcze <span className="font-semibold text-ink tnum">{goal.missing}</span> {missingUnit(goal.badge, goal.missing)}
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
    case "speaking":
      return plural(count, "zdanie na głos", "zdania na głos", "zdań na głos");
    case "games":
      return plural(count, "runda gry", "rundy gry", "rund gry");
    case "reading":
      return plural(count, "czytanka", "czytanki", "czytanek");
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
  speaking: "zdania powiedziane na głos",
  games: "rozegrane rundy we wszystkich grach",
  reading: "przeczytane teksty",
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
