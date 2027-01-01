/**
 * Regaty: kto w tym tygodniu popłynął dalej w górę Douro.
 *
 * Kilometry liczy serwer z historii nauki (`/api/stats/race`) — ekran tylko
 * układa kolejność i mówi, ile kto traci.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { api } from "@/api/client";
import type { Race, Rider } from "@/api/types";
import { Rabelo } from "./scene/Ribeira";
import { cx, plural } from "./ui";

export function useRace() {
  return useQuery({
    queryKey: ["race"],
    queryFn: () => api.get<Race>("/api/stats/race"),
    retry: false,
  });
}

/** Żagle w kolejności zakładania kont, więc każdy ma zawsze ten sam. */
export const SAILS = ["#f4b62c", "#cb4526", "#1b7458", "#7c2145"];
export type Sailor = Rider & { sail: string };

export const sailors = (race: Race): Sailor[] => race.riders.map((rider, index) => ({ ...rider, sail: SAILS[index % SAILS.length] }));

/** Od najdalszej łodzi; remis zostawia kolejność kont. */
export const ranked = (list: Sailor[], by: "week" | "total") => [...list].sort((a, b) => b[by] - a[by]);
/** Miejsce w tabeli; przy remisie takie samo. */
export const place = (list: Sailor[], rider: Sailor, by: "week" | "total") => list.filter((other) => other[by] > rider[by]).length + 1;

/** Jedno zdanie o tym tygodniu, z punktu widzenia zalogowanej osoby. */
export function verdict(list: Sailor[]): string {
  const me = list.find((rider) => rider.me);
  const others = ranked(list.filter((rider) => !rider.me), "week");
  if (!me || others.length === 0) return "";
  const rival = others[0];
  if (me.week === 0 && rival.week === 0) return "W tym tygodniu nikt jeszcze nie wypłynął.";
  const gap = Math.abs(me.week - rival.week);
  if (gap === 0) return `Remis: ${me.name} i ${rival.name} płyną burta w burtę.`;
  return me.week > rival.week ? `Prowadzisz. Przewaga: ${gap} km.` : `Prowadzi ${rival.name}. Do odrobienia: ${gap} km.`;
}

const WIDTH = 390;
const LANE = 62;
/** Łódź ma 68 jednostek szerokości; z tyłu i z przodu zostaje trochę wody. */
const START = 22;
const FINISH = WIDTH - 82;
/** Poniżej tylu kilometrów lider nie stoi jeszcze przy prawym brzegu, żeby jeden punkt nie wyglądał jak pogrom. */
const FULL_RIVER = 50;

/** Rzeka z lotu mewy: każda łódź na swoim torze, odległość w skali tygodnia. */
export function RiverRace({ list, className }: { list: Sailor[]; className?: string }) {
  const far = Math.max(...list.map((rider) => rider.week), FULL_RIVER);
  const top = 46;
  const height = top + list.length * LANE + 14;
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      className={cx("block w-full", className)}
      role="img"
      aria-label={`Regaty w tym tygodniu. ${ranked(list, "week").map((rider) => `${rider.name}: ${rider.week} km`).join(", ")}.`}
    >
      <rect width={WIDTH} height={height} fill="#cfe5f1" />
      <path d="M0 34Q40 8 92 22T190 14Q240 0 292 18T390 12V52H0Z" fill="#8fc7ad" />
      <path d="M0 40Q60 22 130 34T262 28 390 34V54H0Z" fill="#5fa588" />
      <path d="M18 40h40M30 35h34M232 35h46M244 30h30" stroke="#cce8dc" strokeWidth="1.6" strokeLinecap="round" />
      <rect y={top} width={WIDTH} height={height - top} fill="#17457f" />
      {list.map((rider, index) => {
        const water = top + (index + 1) * LANE;
        const x = START + (rider.week / far) * (FINISH - START);
        return (
          <g key={index}>
            <path d={`M${14 + index * 9} ${water + 6}h30M${150 - index * 20} ${water + 9}h22M${272 + index * 14} ${water + 5}h34`} stroke="#9dbbdb" strokeWidth="1.8" strokeLinecap="round" opacity=".55" />
            {rider.week > 0 && <path d={`M${START - 8} ${water + 1}H${x - 10}`} stroke="#fff" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity=".7" />}
            <g transform={`translate(0 ${water - 252})`}>
              <Rabelo x={x} sail={rider.sail} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Wiersz tabeli: miejsce, żagiel, imię i kilometry. */
export function RiderRow({ rider, rank, km, note }: { rider: Sailor; rank: number; km: number; note?: string }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="display w-6 flex-none text-center text-[22px] leading-none tnum">{rank}</span>
      <svg viewBox="0 0 24 24" className="h-7 w-7 flex-none" aria-hidden="true">
        <path d="M4 3h16c-2 6-2 11 0 17H4c2-6 2-11 0-17Z" fill={rider.sail} />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-semibold">
          {rider.name}
          {rider.me && <span className="font-normal text-ink-2"> (Ty)</span>}
        </span>
        {note && <span className="block text-[14px] text-ink-2">{note}</span>}
      </span>
      <span className="flex-none text-[17px] tnum">
        <b className="font-semibold">{km}</b> km
      </span>
    </li>
  );
}

export const winsText = (wins: number) =>
  wins === 0 ? "Bez wygranego tygodnia" : `${wins} ${plural(wins, "wygrany tydzień", "wygrane tygodnie", "wygranych tygodni")}`;

/** Kafelek na „Dziś”. Bez rywali nie ma wyścigu, więc nie ma i kafelka. */
export function RaceCard() {
  const race = useRace();
  if (!race.data || race.data.riders.length < 2) return null;
  const list = sailors(race.data);
  return (
    <section className="mt-9 lg:mt-8" aria-label="Regaty">
      <Link to="/regaty" className="block overflow-hidden rounded-2xl bg-surface hover:brightness-[1.02]">
        <RiverRace list={list} />
        <div className="px-5 pb-4 pt-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="display text-[24px]">Regaty</span>
            <span className="text-[14px] text-ink-2">{daysLeft(race.data.days_left)}</span>
          </div>
          <ul className="mt-1 divide-y divide-line">
            {ranked(list, "week").map((rider) => (
              <RiderRow key={rider.sail + rider.name} rider={rider} rank={place(list, rider, "week")} km={rider.week} />
            ))}
          </ul>
          <p className="mt-1 text-[15px] text-ink-2">{verdict(list)}</p>
        </div>
      </Link>
    </section>
  );
}

export const daysLeft = (days: number) => (days <= 1 ? "ostatni dzień" : `jeszcze ${days} ${plural(days, "dzień", "dni", "dni")}`);

/** Po sesji: ile przybyło i czy ktoś został z tyłu. `before` to stan sprzed sesji. */
export function RaceResult({ before }: { before: Race | undefined }) {
  const race = useRace();
  const [mountedAt] = useState(() => Date.now());
  // W pamięci leży jeszcze stan sprzed sesji; porównuje się dopiero świeży.
  if (!race.data || race.data.riders.length < 2 || race.dataUpdatedAt < mountedAt) return null;
  const list = sailors(race.data);
  const me = list.find((rider) => rider.me);
  if (!me) return null;
  const then = before?.week_start === race.data.week_start ? before : undefined;
  const myBefore = then?.riders.find((rider) => rider.me)?.week;
  const gained = myBefore === undefined ? 0 : me.week - myBefore;
  const passed =
    myBefore === undefined ? [] : list.filter((rider) => !rider.me && rider.week > 0 && rider.week >= myBefore && rider.week < me.week);
  return (
    <Link to="/regaty" className="block rounded-2xl bg-surface p-5 hover:brightness-[1.02]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="display text-[24px]">{passed.length > 0 ? "Wyprzedzasz!" : "Regaty"}</span>
        {gained > 0 && <span className="text-[16px] font-semibold tnum">+{gained} km</span>}
      </div>
      <p className="mt-1 text-[16px] text-ink-2">{verdict(list)}</p>
    </Link>
  );
}
