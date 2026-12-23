/** Kafelki: ułóż słowo z liter na ceramicznych kaflach. Osiem słów na rundę. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { say } from "@/api/speech";
import type { GameWord } from "@/api/types";
import { cx } from "@/components/ui";
import { Board, GameShell, comboPoints, shuffled, useMissed, type Outcome } from "./shared";

const ROUND = 8;
const bare = (char: string) => char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function TilesPage() {
  return (
    <GameShell game="kafelki" count={40} minimum={4} filter={(w) => /^[\p{L}\p{M}]{3,11}$/u.test(w.pt)}>
      {(words, finish, close) => <Tiles words={words.slice(0, ROUND)} finish={finish} close={close} />}
    </GameShell>
  );
}

function scramble(word: string): string[] {
  const letters = [...word];
  for (let attempt = 0; attempt < 8; attempt++) {
    const mixed = shuffled(letters);
    if (mixed.join("") !== word) return mixed;
  }
  return letters;
}

function Tiles({ words, finish, close }: { words: GameWord[]; finish: (o: Outcome) => void; close: () => void }) {
  const [index, setIndex] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [slips, setSlips] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const tally = useRef({ score: 0, correct: 0, wrong: 0 });
  const missed = useMissed();

  const word = words[index];
  const letters = useMemo(() => scramble(word.pt), [word]);
  const target = useMemo(() => [...word.pt], [word]);
  const done = used.length === target.length;

  const tap = useCallback(
    (tile: number) => {
      if (done || used.includes(tile)) return;
      if (letters[tile] === target[used.length]) {
        const next = [...used, tile];
        setUsed(next);
        if (next.length === target.length) {
          void say(word.display_pt, { url: word.audio });
          const clean = slips === 0;
          if (clean) {
            tally.current.correct += 1;
            setCombo((n) => n + 1);
          } else {
            tally.current.wrong += 1;
            missed.add(word);
            setCombo(0);
          }
          tally.current.score += Math.max(target.length * 4 - slips * 6, 5) + (clean ? comboPoints(combo) : 0);
          setScore(tally.current.score);
        }
        return;
      }
      setSlips((n) => n + 1);
      setShake(tile);
      window.setTimeout(() => setShake(null), 300);
    },
    [combo, done, letters, missed, slips, target, used, word],
  );

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => {
      if (index + 1 >= words.length) {
        finish({ ...tally.current, missed: missed.list.current });
        return;
      }
      setUsed([]);
      setSlips(0);
      setIndex(index + 1);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [done, finish, index, missed.list, words.length]);

  // Na komputerze litery można po prostu pisać; „a” trafia też w „ã”.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.length !== 1 || event.metaKey || event.ctrlKey || done) return;
      const wanted = target[used.length];
      const free = letters.map((letter, tile) => ({ letter, tile })).filter(({ tile }) => !used.includes(tile));
      const key = event.key.toLowerCase();
      const hit =
        bare(wanted) === bare(key) ? free.find(({ letter }) => letter === wanted) : free.find(({ letter }) => bare(letter) === bare(key));
      if (hit) tap(hit.tile);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, letters, tap, target, used]);

  // Po drugiej pomyłce podświetla się właściwa litera — gra ma uczyć, nie zacinać.
  const hint = slips >= 2 && !done ? letters.findIndex((letter, tile) => letter === target[used.length] && !used.includes(tile)) : -1;
  const wide = target.length > 7;

  return (
    <Board
      close={close}
      value={(index + (done ? 1 : 0)) / words.length}
      right={`${index + 1}/${words.length}`}
      score={score}
      combo={combo}
      prompt="Ułóż słowo z kafelków"
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
        <div className="display text-[32px]">{word.pl}</div>
        <div className="mt-6 flex max-w-full flex-wrap items-center justify-center gap-1.5">
          {word.article && <span className="pt mr-1.5 text-[24px] text-ink-2">{word.article}</span>}
          {target.map((letter, i) => (
            <span
              key={i}
              className={cx(
                "grid place-items-center rounded-lg pt",
                wide ? "h-11 w-8 text-[22px]" : "h-14 w-11 text-[28px]",
                i < used.length ? (done ? (slips === 0 ? "bg-good text-white" : "bg-ocre") : "bg-rio text-white") : "bg-surface-2",
              )}
            >
              {i < used.length ? letter : ""}
            </span>
          ))}
        </div>
      </div>
      <div className="mx-auto mb-6 flex w-full max-w-[380px] flex-wrap justify-center gap-2">
        {letters.map((letter, tile) => (
          <button
            key={`${index}-${tile}`}
            type="button"
            onClick={() => tap(tile)}
            disabled={used.includes(tile)}
            className={cx(
              "azulejo pt grid h-[68px] w-[68px] place-items-center rounded-lg text-[30px] text-rio-deep transition active:scale-95 disabled:opacity-0",
              shake === tile && "animate-shake !bg-bad-soft",
              hint === tile && "ring-4 ring-ocre",
            )}
          >
            {letter}
          </button>
        ))}
      </div>
    </Board>
  );
}
