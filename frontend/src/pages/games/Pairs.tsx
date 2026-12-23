/** Pary: dwie kolumny, minuta, a za każdą znalezioną parę wskakuje nowa. */
import { useEffect, useRef, useState } from "react";

import { say } from "@/api/speech";
import type { GameWord } from "@/api/types";
import { cx } from "@/components/ui";
import { Board, GameShell, comboPoints, shortMeaning, shuffled, useCountdown, useMissed, type Outcome } from "./shared";

const ROWS = 5;
const SECONDS = 60;

export function PairsPage() {
  return (
    <GameShell game="pary" count={40} minimum={ROWS}>
      {(words, finish, close) => <Pairs words={words} finish={finish} close={close} />}
    </GameShell>
  );
}

type Side = "pt" | "pl";
interface Pick {
  side: Side;
  slot: number;
}

function Pairs({ words, finish, close }: { words: GameWord[]; finish: (o: Outcome) => void; close: () => void }) {
  // Każda kolumna to pięć miejsc; słowo i znaczenie siedzą na różnych.
  const [columns, setColumns] = useState<Record<Side, (GameWord | null)[]>>(() => {
    const start = words.slice(0, ROWS);
    return { pt: shuffled(start), pl: shuffled(start) };
  });
  const next = useRef(ROWS);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [flash, setFlash] = useState<{ kind: "good" | "bad"; pt: number; pl: number } | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const tally = useRef({ score: 0, correct: 0, wrong: 0 });
  const missed = useMissed();
  const left = useCountdown(SECONDS, () => finish({ ...tally.current, missed: missed.list.current }));
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);

  function pick(side: Side, slot: number) {
    const word = columns[side][slot];
    if (!word || flash) return;
    if (!picked || picked.side === side) {
      setPicked({ side, slot });
      if (side === "pt") void say(word.display_pt, { url: word.audio });
      return;
    }
    const pt = side === "pt" ? slot : picked.slot;
    const pl = side === "pl" ? slot : picked.slot;
    const left = columns.pt[pt];
    const right = columns.pl[pl];
    setPicked(null);
    if (!left || !right) return;
    if (left.id === right.id) {
      if (side === "pt") void say(left.display_pt, { url: left.audio });
      tally.current.correct += 1;
      tally.current.score += comboPoints(combo);
      setScore(tally.current.score);
      setCombo(combo + 1);
      setFlash({ kind: "good", pt, pl });
      timers.current.push(
        window.setTimeout(() => {
          setFlash(null);
          setColumns((current) => refill(current, pt, pl));
        }, 260),
      );
    } else {
      tally.current.wrong += 1;
      missed.add(left);
      setCombo(0);
      setFlash({ kind: "bad", pt, pl });
      timers.current.push(window.setTimeout(() => setFlash(null), 380));
    }
  }

  /** Puste miejsca zostają do drugiego trafienia — inaczej nowa para zawsze
   *  stałaby dokładnie tam, gdzie znikła stara, i szukanie traciłoby sens. */
  function refill(current: Record<Side, (GameWord | null)[]>, pt: number, pl: number) {
    const columnsNext = { pt: [...current.pt], pl: [...current.pl] };
    columnsNext.pt[pt] = null;
    columnsNext.pl[pl] = null;
    const empty = columnsNext.pt.filter((w) => w === null).length;
    if (empty < 2) return columnsNext;
    const onBoard = new Set(columnsNext.pt.filter(Boolean).map((w) => w!.id));
    const fresh: GameWord[] = [];
    while (fresh.length < empty && fresh.length + onBoard.size < words.length) {
      const word = words[next.current++ % words.length];
      if (!onBoard.has(word.id) && !fresh.includes(word)) fresh.push(word);
    }
    for (const side of ["pt", "pl"] as const) {
      const queue = shuffled(fresh);
      columnsNext[side] = columnsNext[side].map((word) => word ?? queue.pop() ?? null);
    }
    return columnsNext;
  }

  const tile = (side: Side, slot: number) => {
    const word = columns[side][slot];
    const selected = picked?.side === side && picked.slot === slot;
    const flashing = flash && flash[side] === slot ? flash.kind : null;
    return (
      <button
        key={slot}
        type="button"
        disabled={!word}
        onClick={() => pick(side, slot)}
        aria-pressed={selected}
        className={cx(
          "grid min-h-[64px] flex-1 place-items-center rounded-2xl px-2 py-2 text-center leading-tight transition-colors",
          side === "pt" ? "pt text-[18px]" : "text-[16px] font-medium",
          !word && "bg-surface-2/60",
          word && !selected && !flashing && (side === "pt" ? "bg-rio text-white" : "bg-surface"),
          selected && "bg-ocre text-ink",
          flashing === "good" && "bg-good text-white",
          flashing === "bad" && "animate-shake bg-bad text-white",
        )}
      >
        {word && (side === "pt" ? word.display_pt : shortMeaning(word))}
      </button>
    );
  };

  return (
    <Board close={close} value={left / SECONDS} right={`${Math.ceil(left)} s`} score={score} combo={combo} prompt="Połącz słowa w pary">
      <div className="my-3 grid flex-1 grid-cols-2 gap-2.5 lg:max-h-[520px]">
        <div className="flex flex-col gap-2.5">{columns.pt.map((_, slot) => tile("pt", slot))}</div>
        <div className="flex flex-col gap-2.5">{columns.pl.map((_, slot) => tile("pl", slot))}</div>
      </div>
    </Board>
  );
}
