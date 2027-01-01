/**
 * Nabrzeże w Porto, które świeci tym mocniej, im więcej kart zrobionych dziś.
 *
 * Okna całej ulicy dzielą się po równo na cel dnia: przy połowie celu świeci
 * połowa okien, przy pełnym — całe nabrzeże. Z poziomami przybywa życia na
 * ulicy (mewy, pranie, tramwaj…), a rysunek jest za każdym razem ten sam —
 * nic tu nie jest losowe, żeby to było miejsce, a nie wzorek.
 */
import { useEffect, useMemo, useState } from "react";

import { cx } from "@/components/ui";

interface House {
  w: number;
  /** Liczba pięter z oknami nad parterem. */
  floors: number;
  cols: number;
  wall: string;
  trim: string;
  shutter?: string;
  tiles?: boolean;
  roof: "gable" | "flat" | "dormer";
  ground: "arch" | "awning" | "door";
  awning?: string;
}

const TELHA = "#c4502f";
const STREET: House[] = [
  { w: 52, floors: 3, cols: 2, wall: "#e9a02c", trim: "#fff4d8", shutter: "#1b7458", roof: "gable", ground: "awning", awning: "#cb4526" },
  { w: 60, floors: 4, cols: 3, wall: "#d8e7f3", trim: "#ffffff", tiles: true, roof: "dormer", ground: "arch" },
  { w: 44, floors: 4, cols: 2, wall: "#c9482a", trim: "#ffe9d9", roof: "gable", ground: "door" },
  { w: 58, floors: 3, cols: 3, wall: "#ee9a86", trim: "#fff3ec", shutter: "#17457f", roof: "dormer", ground: "awning", awning: "#17457f" },
  { w: 48, floors: 5, cols: 2, wall: "#2f7f8f", trim: "#e6f5f4", roof: "gable", ground: "arch" },
  { w: 62, floors: 4, cols: 3, wall: "#f0c04b", trim: "#fffaf0", shutter: "#8a2f50", roof: "flat", ground: "arch" },
  { w: 46, floors: 3, cols: 2, wall: "#8a2f50", trim: "#fbe3ea", roof: "gable", ground: "door" },
  { w: 56, floors: 4, cols: 3, wall: "#8fc7ad", trim: "#f5fffa", shutter: "#115240", roof: "dormer", ground: "awning", awning: "#f4b62c" },
  { w: 50, floors: 5, cols: 2, wall: "#e2745b", trim: "#fff0e8", roof: "gable", ground: "arch" },
  { w: 60, floors: 3, cols: 3, wall: "#4c86ba", trim: "#eef6fd", roof: "flat", ground: "awning", awning: "#cb4526" },
];

const FLOOR = 27;
const GROUND = 34;
const QUAY = 232;

/** Co i od którego poziomu pojawia się na nabrzeżu. */
export const STREET_LIFE: { level: number; name: string }[] = [
  { level: 1, name: "łódź rabelo" },
  { level: 3, name: "mewy nad dachami" },
  { level: 5, name: "pranie na sznurze" },
  { level: 8, name: "żółty tramwaj" },
  { level: 12, name: "girlandy nad ulicą" },
  { level: 16, name: "lampiony świętojańskie" },
  { level: 21, name: "druga łódź" },
];

/** Stała kolejność zapalania: rozrzucona po ulicy, nie od lewej do prawej. */
function lightOrder(count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  return order.sort((a, b) => ((a * 61 + 17) % 97) - ((b * 61 + 17) % 97) || a - b);
}

type Sky = { from: string; to: string; back: string };
export function skyFor(hour: number): Sky {
  if (hour >= 6 && hour < 10) return { from: "#bfdcf0", to: "#ffe3c4", back: "#b9cbd8" };
  if (hour >= 10 && hour < 17) return { from: "#9fd0ee", to: "#e2f1f6", back: "#b4cddb" };
  if (hour >= 17 && hour < 21) return { from: "#a9c4ea", to: "#ffcfa8", back: "#c3bcc9" };
  return { from: "#a6b4e3", to: "#efd3e2", back: "#b3b4d2" };
}

export function Ribeira({
  ratio,
  level = 1,
  width = 390,
  hour = new Date().getHours(),
  className,
}: {
  /** Jaka część okien świeci, 0–1. */
  ratio: number;
  level?: number;
  width?: number;
  hour?: number;
  className?: string;
}) {
  const street = useMemo(() => {
    const houses: (House & { x: number; first: number })[] = [];
    let x = -6;
    let first = 0;
    for (let i = 0; x < width; i++) {
      const house = STREET[i % STREET.length];
      houses.push({ ...house, x, first });
      x += house.w;
      first += house.floors * house.cols;
    }
    return { houses, windows: first, order: lightOrder(first) };
  }, [width]);

  const lit = Math.round(Math.min(Math.max(ratio, 0), 1) * street.windows);
  // Okna zapalone od ostatniej wizyty rozświetlają się na oczach — po powrocie
  // z sesji widać, co ona dała.
  const [before] = useState(() => readLit(width));
  useEffect(() => saveLit(width, lit), [width, lit]);
  const rank = useMemo(() => {
    const map = new Array<number>(street.windows);
    street.order.forEach((windowIndex, position) => (map[windowIndex] = position));
    return map;
  }, [street]);

  const sky = skyFor(hour);

  return (
    <svg
      viewBox={`0 0 ${width} 262`}
      className={cx("block w-full", className)}
      role="img"
      aria-label={`Nabrzeże w Porto. Świeci ${lit} z ${street.windows} okien — tyle, ile z celu dnia jest zrobione.`}
    >
      <defs>
        <pattern id="tiles" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="#e4eff8" />
          <path d="M4 .8 7.2 4 4 7.2.8 4Z" fill="none" stroke="#6b9ccb" strokeWidth=".9" />
          <circle cx="4" cy="4" r=".9" fill="#6b9ccb" />
        </pattern>
      </defs>

      <Hill width={width} color={sky.back} />
      {level >= 3 && <Gulls width={width} />}
      {level >= 16 && <Lanterns width={width} />}

      {street.houses.map((house, index) => (
        <HouseFront key={index} house={house} rank={rank} lit={lit} before={before} balcony={index % 3 === 1} />
      ))}

      {level >= 5 && <Laundry houses={street.houses} />}
      {level >= 12 && <Garland width={width} />}

      {/* nabrzeże */}
      <rect x="0" y={QUAY} width={width} height="9" fill="#e8dcc4" />
      <rect x="0" y={QUAY + 7} width={width} height="4" fill="#bda98a" />
      {level >= 8 && <Tram x={width * 0.6} />}

      {/* rzeka z odbiciem fasad */}
      <rect x="0" y={QUAY + 11} width={width} height={262 - QUAY - 11} fill="var(--color-rio)" />
      {street.houses.map((house, index) => (
        <rect key={index} x={house.x + 4} y={QUAY + 11} width={house.w - 8} height={9 + (index % 3) * 3} fill={house.wall} opacity=".38" />
      ))}
      <path d={waves(width, QUAY + 17)} fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".45" />
      <Rabelo x={width * 0.14} sail="#8a2f50" />
      {level >= 21 && <Rabelo x={width * 0.74} sail="#cb4526" />}
    </svg>
  );
}

function HouseFront({
  house,
  rank,
  lit,
  before,
  balcony,
}: {
  house: House & { x: number; first: number };
  rank: number[];
  lit: number;
  before: number;
  balcony: boolean;
}) {
  const height = GROUND + house.floors * FLOOR + 6;
  const y = QUAY - height;
  const { x, w } = house;
  const step = w / house.cols;
  return (
    <g>
      {house.roof === "flat" ? (
        <>
          <rect x={x} y={y - 6} width={w} height="7" fill={house.trim} />
          <path d={`M${x + 4} ${y - 6}v-5m${(w - 8) / 4} 5v-5m${(w - 8) / 4} 5v-5m${(w - 8) / 4} 5v-5m${(w - 8) / 4} 5v-5M${x + 2} ${y - 11}h${w - 4}`} stroke="#13243c" strokeWidth="1" opacity=".55" fill="none" />
        </>
      ) : (
        <>
          <path d={`M${x - 2} ${y + 1} L${x + 7} ${y - 13} H${x + w - 7} L${x + w + 2} ${y + 1}Z`} fill={TELHA} />
          <path d={`M${x + 3} ${y - 6}H${x + w - 3}`} stroke="#9c3018" strokeWidth="1" opacity=".5" />
          <rect x={x + w - 15} y={y - 22} width="6" height="12" fill="#d8b89a" />
          {house.roof === "dormer" && (
            <g>
              <path d={`M${x + w / 2 - 9} ${y - 6}v-9l9-8 9 8v9Z`} fill={house.trim} />
              <rect x={x + w / 2 - 3.5} y={y - 15} width="7" height="9" rx="1" fill="#3a5673" />
            </g>
          )}
        </>
      )}
      <rect x={x} y={y} width={w} height={height} fill={house.tiles ? "url(#tiles)" : house.wall} />
      <rect x={x} y={y} width={w} height="3" fill={house.trim} opacity=".85" />
      <rect x={x} y={y} width="1.5" height={height} fill="#13243c" opacity=".12" />

      {Array.from({ length: house.floors * house.cols }, (_, i) => {
        const col = i % house.cols;
        const floor = Math.floor(i / house.cols);
        const cx0 = x + step * col + step / 2;
        const wy = y + 8 + floor * FLOOR;
        const position = rank[house.first + i];
        const on = position < lit;
        const fresh = on && position >= before;
        return (
          <g key={i}>
            {house.shutter && (
              <path d={`M${cx0 - 8.4} ${wy}h3v16h-3ZM${cx0 + 5.4} ${wy}h3v16h-3Z`} fill={house.shutter} />
            )}
            <rect x={cx0 - 5.4} y={wy - 1.4} width="10.8" height="18.6" rx="1.4" fill={house.trim} />
            <rect
              x={cx0 - 4}
              y={wy}
              width="8"
              height="15.6"
              rx=".8"
              fill={on ? "#ffe680" : "#3a5673"}
              className={fresh ? "window-new" : undefined}
              style={fresh ? { animationDelay: `${0.25 + ((position - before) % 24) * 0.05}s` } : undefined}
            />
            <path d={`M${cx0} ${wy}v15.6M${cx0 - 4} ${wy + 6}h8`} stroke={house.trim} strokeWidth="1" />
            {balcony && floor === 1 && (
              <path d={`M${cx0 - 8} ${wy + 10}h16v8h-16ZM${cx0 - 4} ${wy + 10}v8M${cx0} ${wy + 10}v8M${cx0 + 4} ${wy + 10}v8`} fill="none" stroke="#13243c" strokeWidth="1" />
            )}
          </g>
        );
      })}

      <GroundFloor house={house} />
    </g>
  );
}

function GroundFloor({ house }: { house: House & { x: number } }) {
  const { x, w } = house;
  const y = QUAY - GROUND + 6;
  if (house.ground === "awning") {
    const stripes = Math.floor((w - 10) / 8);
    return (
      <g>
        <rect x={x + 6} y={y + 4} width={w - 12} height="24" fill="#13243c" opacity=".78" />
        <rect x={x + 9} y={y + 12} width={w - 18} height="10" fill="#ffe9a8" />
        {Array.from({ length: stripes }, (_, i) => (
          <path key={i} d={`M${x + 5 + i * 8} ${y + 1}h8v8a4 4 0 0 1-8 0Z`} fill={i % 2 ? "#fff" : house.awning} />
        ))}
      </g>
    );
  }
  if (house.ground === "arch") {
    const count = house.cols;
    const step = w / count;
    return (
      <g>
        {Array.from({ length: count }, (_, i) => {
          const c = x + step * i + step / 2;
          return (
            <g key={i}>
              <path d={`M${c - 7.5} ${QUAY}v-17a7.5 7.5 0 0 1 15 0v17Z`} fill={house.trim} />
              <path d={`M${c - 5.5} ${QUAY}v-16.5a5.5 5.5 0 0 1 11 0V${QUAY}Z`} fill={i === 1 ? "#1b7458" : "#28405e"} />
            </g>
          );
        })}
      </g>
    );
  }
  return (
    <g>
      <rect x={x + w / 2 - 8} y={y} width="16" height={QUAY - y} fill={house.trim} />
      <rect x={x + w / 2 - 6} y={y + 6} width="12" height={QUAY - y - 6} fill="#17457f" />
      <rect x={x + w / 2 - 6} y={y + 1.5} width="12" height="3.5" fill="#ffe9a8" />
      <circle cx={x + w / 2 + 3.6} cy={y + 17} r="1" fill="#f4b62c" />
    </g>
  );
}

/** Druga linia domów na wzgórzu, wieża i most — jednym jasnym tonem, bo daleko. */
function Hill({ width, color }: { width: number; color: string }) {
  const roofs = [];
  for (let x = -10, i = 0; x < width; i++) {
    const w = 34 + ((i * 13) % 22);
    const h = 40 + ((i * 29) % 46);
    roofs.push(`M${x} 210V${112 - h * 0.7}l${w / 2}-11 ${w / 2} 11V210Z`);
    x += w - 3;
  }
  const t = width * 0.42;
  return (
    <g fill={color}>
      <path d={roofs.join("")} opacity=".55" />
      <path d={`M${t} 120V34h4V20h3l4-14 4 14h3v14h4v86Z`} />
      <circle cx={t + 11} cy="44" r="4" fill="#fff" opacity=".7" />
      {width > 700 && (
        <g fill="none" stroke={color} strokeWidth="4">
          <path d={`M${width - 330} 78H${width}`} strokeWidth="6" />
          <path d={`M${width - 300} 200C${width - 260} 70 ${width - 90} 70 ${width - 50} 200`} />
          <path d={`M${width - 262} 78v52M${width - 222} 78v26M${width - 175} 78v18M${width - 128} 78v26M${width - 88} 78v52`} strokeWidth="2.5" />
        </g>
      )}
    </g>
  );
}

export function Rabelo({ x, sail }: { x: number; sail: string }) {
  return (
    <g transform={`translate(${x} 250)`}>
      <g className="animate-bob">
        <path d="M24-2V-46" stroke="#4a2c1a" strokeWidth="2.2" />
        <path d="M8-42h32c-3 11-3 20 0 29H8c3-9 3-18 0-29Z" fill={sail} />
        <path d="M8-42h32l-.9 4.6H8.9Z" fill="#fff" opacity=".85" />
        <circle cx="16" cy="-4" r="4.6" fill="#a8683a" />
        <circle cx="26" cy="-4" r="4.6" fill="#8f5630" />
        <circle cx="36" cy="-4" r="4.6" fill="#a8683a" />
        <path d="M-8-9C-2 0 2 2 8 2h34c7 0 12-4 18-13-2 13-9 17-17 17H8C-2 6-7 1-8-9Z" fill="#4a2c1a" />
        <path d="M-6-4c4 5 8 7 14 7h34c6 0 10-2 14-6" fill="none" stroke="#f4b62c" strokeWidth="1.4" />
      </g>
    </g>
  );
}

function Gulls({ width }: { width: number }) {
  return (
    <path
      d={[[0.18, 26], [0.25, 15], [0.8, 22]].map(([p, y]) => `M${width * p} ${y}q5-6 8 0q4-6 9 0`).join("")}
      fill="none"
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  );
}

function Laundry({ houses }: { houses: (House & { x: number })[] }) {
  const house = houses[3];
  if (!house) return null;
  const x = house.x + 4;
  const y = QUAY - GROUND - 5;
  const colors = ["#fff", "#f4b62c", "#cb4526", "#fff", "#4c86ba"];
  return (
    <g>
      <path d={`M${x} ${y}q${(house.w - 8) / 2} 5 ${house.w - 8} 0`} fill="none" stroke="#13243c" strokeWidth=".9" />
      {colors.map((color, i) => (
        <rect key={i} x={x + 4 + i * 9} y={y + 2} width="7" height={i % 2 ? 8 : 10} fill={color} />
      ))}
    </g>
  );
}

function Tram({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${QUAY - 27})`}>
      <path d="M27-1V-9h10" stroke="#13243c" strokeWidth="1.4" fill="none" />
      <rect x="0" y="0" width="58" height="25" rx="4" fill="#f4b62c" />
      <rect x="0" y="16" width="58" height="9" rx="2" fill="#fff6dc" />
      <rect x="-1" y="-2" width="60" height="4" rx="2" fill="#8c5a08" />
      {[5, 18, 31, 44].map((wx) => (
        <rect key={wx} x={wx} y="5" width="9" height="9" rx="1" fill="#28405e" />
      ))}
      <circle cx="13" cy="26" r="4" fill="#13243c" />
      <circle cx="45" cy="26" r="4" fill="#13243c" />
    </g>
  );
}

function Garland({ width }: { width: number }) {
  const colors = ["#cb4526", "#fff", "#17457f", "#f4b62c", "#1b7458"];
  const flags = [];
  for (let i = 0; i * 13 < width; i++) {
    const sag = Math.sin(((i * 13) % 130) / 130 * Math.PI) * 9;
    flags.push(<path key={i} d={`M${i * 13 + 2} ${QUAY - 50 + sag}h9l-4.5 8Z`} fill={colors[i % 5]} stroke="#13243c" strokeWidth=".3" />);
  }
  return <g>{flags}</g>;
}

function Lanterns({ width }: { width: number }) {
  return (
    <g>
      {[[0.08, 40, 1], [0.6, 14, 1.15], [0.9, 48, 0.85]].map(([p, y, s], i) => (
        <g key={i} transform={`translate(${width * p} ${y}) scale(${s})`}>
          <path d="M-8-6Q0-16 8-6L5 8H-5Z" fill={["#cb4526", "#f4b62c", "#f08a7b"][i]} />
          <path d="M-3-10-2 8M3-10 2 8" stroke="#fff" strokeWidth="1" opacity=".6" />
          <path d="M-2.4 8h4.8l-1 4h-2.8Z" fill="#fff0a8" />
        </g>
      ))}
    </g>
  );
}

function waves(width: number, y: number) {
  let d = "";
  for (let i = 0; i < width / 46; i++) d += `M${i * 46 + ((i * 19) % 23)} ${y + ((i * 7) % 3) * 6}h${9 + ((i * 11) % 13)}`;
  return d;
}

// ── pamięć ostatniego widoku ─────────────────────────────────────────────
const LIT_KEY = "porto-windows";
const today = () => new Date().toDateString();

function readLit(width: number): number {
  try {
    const raw = JSON.parse(sessionStorage.getItem(`${LIT_KEY}-${width}`) ?? "null") as { day: string; lit: number } | null;
    return raw && raw.day === today() ? raw.lit : 0;
  } catch {
    return 0;
  }
}

function saveLit(width: number, lit: number) {
  try {
    sessionStorage.setItem(`${LIT_KEY}-${width}`, JSON.stringify({ day: today(), lit }));
  } catch {
    // Tryb prywatny: okna po prostu rozświetlą się za każdym razem.
  }
}

/** Jeden dzień tygodnia jako kamieniczka: światło, gdy cel był zrobiony. */
export function DayHouse({ state, index }: { state: "done" | "some" | "none"; index: number }) {
  const wall = state === "none" ? "#c9dae5" : STREET[[0, 2, 4, 5, 6, 7, 9][index % 7]].wall;
  const roof = state === "none" ? "#a3b9c9" : TELHA;
  const lit = state === "done" ? 4 : state === "some" ? 1 : 0;
  return (
    <svg viewBox="0 0 36 48" className="h-auto w-full max-w-[52px]" aria-hidden="true">
      <path d="M1 14 7 3h22l6 11Z" fill={roof} />
      <rect x="3" y="14" width="30" height="34" fill={wall} />
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={8 + (i % 2) * 12}
          y={18 + Math.floor(i / 2) * 12}
          width="8"
          height="9"
          rx="1"
          fill={i < lit ? "#ffe680" : state === "none" ? "#e6eff4" : "#28405e"}
          stroke={state === "none" ? "none" : "#fff"}
          strokeWidth="1"
        />
      ))}
      <path d="M14 48v-5a4 4 0 0 1 8 0v5Z" fill={state === "none" ? "#a3b9c9" : "#13243c"} />
    </svg>
  );
}
