/** Wybór gry. Każda ma własny obrazek z tego, co się w niej robi. */
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { api } from "@/api/client";
import type { GameId, GameSummary } from "@/api/types";
import { cx } from "@/components/ui";

const GAMES: { id: GameId; name: string; hint: string; tone: string; art: ReactNode }[] = [
  {
    id: "pary",
    name: "Pary",
    hint: "Minuta na łączenie słów ze znaczeniami",
    tone: "bg-ocre text-ink",
    art: (
      <>
        <rect x="10" y="14" width="34" height="22" rx="6" fill="#17457f" />
        <rect x="56" y="14" width="34" height="22" rx="6" fill="#fff" />
        <rect x="10" y="44" width="34" height="22" rx="6" fill="#fff" />
        <rect x="56" y="44" width="34" height="22" rx="6" fill="#17457f" />
        <path d="M44 25C52 25 48 55 56 55M44 55C52 55 48 25 56 25" fill="none" stroke="#13243c" strokeWidth="3" />
      </>
    ),
  },
  {
    id: "lodzie",
    name: "Łodzie",
    hint: "Usłysz słowo i złap właściwą łódź",
    tone: "bg-rio text-white",
    art: (
      <>
        <path d="M50 8v46" stroke="#e8b98d" strokeWidth="3" />
        <path d="M24 12h52c-4 11-4 20 0 31H24c4-11 4-20 0-31Z" fill="#cb4526" />
        <path d="M24 12h52l-1 4H25Z" fill="#fff" />
        <path d="M10 47c5 7 9 8 16 8h50c7 0 11-3 16-10-1 13-8 18-17 18H27C17 63 12 58 10 47Z" fill="#4a2c1a" />
        <path d="M4 72h16M32 72h22M66 72h24" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".6" />
      </>
    ),
  },
  {
    id: "kafelki",
    name: "Kafelki",
    hint: "Ułóż słowo z rozsypanych liter",
    tone: "bg-[#2f7f8f] text-white",
    art: (
      <>
        {[["ç", 10, 24, -7], ["ã", 38, 14, 4], ["o", 64, 28, -3]].map(([letter, x, y, r]) => (
          <g key={letter} transform={`rotate(${r} ${Number(x) + 14} ${Number(y) + 14})`}>
            <rect x={x} y={y} width="29" height="29" rx="4" fill="#fff" />
            <path d={`M${x} ${Number(y) + 8}a8 8 0 0 0 8-8M${Number(x) + 21} ${y}a8 8 0 0 0 8 8M${x} ${Number(y) + 21}a8 8 0 0 1 8 8M${Number(x) + 29} ${Number(y) + 21}a8 8 0 0 0-8 8`} fill="none" stroke="#7fa9d3" strokeWidth="2" />
            <text x={Number(x) + 14.5} y={Number(y) + 21} textAnchor="middle" fontSize="20" fontWeight="700" fill="#103461">
              {letter}
            </text>
          </g>
        ))}
      </>
    ),
  },
  {
    id: "szybko",
    name: "Szybko",
    hint: "Zgadza się czy nie? 45 sekund",
    tone: "bg-telha text-white",
    art: (
      <>
        <rect x="24" y="12" width="52" height="56" rx="9" fill="#fff" transform="rotate(8 50 40)" />
        <path d="M36 42l9 9 18-21" fill="none" stroke="#1b7458" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" transform="rotate(8 50 40)" />
        <path d="M6 26h11M3 40h11M6 54h11" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".7" />
      </>
    ),
  },
  {
    id: "zdania",
    name: "Zdania",
    hint: "Poukładaj słowa w całe zdanie",
    tone: "bg-vinho text-white",
    art: (
      <>
        <rect x="8" y="16" width="30" height="18" rx="6" fill="#f4b62c" />
        <rect x="42" y="16" width="48" height="18" rx="6" fill="#fff" />
        <rect x="8" y="40" width="44" height="18" rx="6" fill="#fff" />
        <rect x="56" y="40" width="26" height="18" rx="6" fill="#ee9a86" />
      </>
    ),
  },
];

export function GamesPage() {
  const summary = useQuery({ queryKey: ["games-summary"], queryFn: () => api.get<GameSummary>("/api/games/summary") });

  const [params, setParams] = useSearchParams();
  const hard = params.get("slowa") === "trudne";

  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <h1 className="display text-[36px] lg:text-[44px]">Gry</h1>
      <p className="mt-1.5 max-w-[46ch] text-[16px] text-ink-2">
        Na słowach, które już znasz, a najczęściej na tych świeżych i trudnych. Trafienia liczą się do celu dnia i dają kilometry w regatach, a planu powtórek nie zmieniają.
      </p>
      <div className="mt-5 flex gap-1 rounded-2xl bg-surface-2 p-1 sm:max-w-[380px]" role="group" aria-label="Którymi słowami grać">
        {[
          [false, "Wszystkie słowa"],
          [true, "Tylko trudne"],
        ].map(([value, label]) => (
          <button
            key={String(label)}
            type="button"
            aria-pressed={hard === value}
            onClick={() => setParams(value ? { slowa: "trudne" } : {}, { replace: true })}
            className={cx("flex-1 rounded-xl py-2.5 text-[16px] font-semibold", hard === value ? "bg-ocre text-ink" : "text-ink-2")}
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:gap-4">
        {GAMES.map((game, index) => {
          const stats = summary.data?.games[game.id];
          return (
            // Dwie duże na górze, trzy mniejsze pod nimi — pierwsze dwie wciągają najbardziej.
            <li key={game.id} className={cx("sm:last:col-span-2", index < 2 ? "lg:col-span-3" : "lg:col-span-2 lg:last:col-span-2")}>
              <Link
                to={`/gry/${game.id}${hard ? "?slowa=trudne" : ""}`}
                className={cx("flex h-full items-center gap-4 rounded-3xl py-4 pl-4 pr-5 transition hover:brightness-105 active:scale-[.99] lg:min-h-[168px]", game.tone)}
              >
                <svg viewBox="0 0 100 80" className="w-[104px] flex-none lg:w-[116px]" aria-hidden="true">
                  {game.art}
                </svg>
                <span className="min-w-0">
                  <span className="display block text-[25px]">{game.name}</span>
                  <span className="mt-1 block text-[15px] leading-snug">{game.hint}</span>
                  {stats && <span className="mt-2 block text-[14.5px] font-semibold tnum">Rekord {stats.best}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <Link to="/quizy" className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-surface px-5 py-4 hover:brightness-[1.02]">
        <span>
          <span className="block text-[17px] font-semibold">Quiz</span>
          <span className="block text-[15px] text-ink-2">Spokojny sprawdzian z wynikiem w procentach</span>
        </span>
        <svg viewBox="0 0 24 24" className="h-5 w-5 flex-none text-ink-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}
