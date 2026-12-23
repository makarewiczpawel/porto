/** Szybko: słowo i znaczenie, zgadza się czy nie. Czterdzieści pięć sekund. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { say } from "@/api/speech";
import type { GameWord } from "@/api/types";
import { Kbd, cx } from "@/components/ui";
import { Board, GameShell, comboPoints, shortMeaning, useCountdown, useMissed, type Outcome } from "./shared";

const SECONDS = 45;

export function QuickPage() {
  return (
    <GameShell game="szybko" count={50} minimum={6}>
      {(words, finish, close) => <Quick words={words} finish={finish} close={close} />}
    </GameShell>
  );
}

function Quick({ words, finish, close }: { words: GameWord[]; finish: (o: Outcome) => void; close: () => void }) {
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [reveal, setReveal] = useState<"good" | "bad" | null>(null);
  const [drag, setDrag] = useState(0);
  const from = useRef<number | null>(null);
  const tally = useRef({ score: 0, correct: 0, wrong: 0 });
  const missed = useMissed();
  const left = useCountdown(SECONDS, () => finish({ ...tally.current, missed: missed.list.current }));

  const word = words[index % words.length];
  const { shown, truth } = useMemo(() => {
    if (Math.random() < 0.5) return { shown: word, truth: true };
    const step = 1 + Math.floor(Math.random() * (words.length - 1));
    return { shown: words[(index + step) % words.length], truth: false };
  }, [index, word, words]);

  const answer = useCallback(
    (yes: boolean) => {
      if (reveal) return;
      const good = yes === truth;
      setReveal(good ? "good" : "bad");
      setDrag(0);
      if (good) {
        tally.current.correct += 1;
        tally.current.score += comboPoints(combo);
        setScore(tally.current.score);
        setCombo(combo + 1);
      } else {
        tally.current.wrong += 1;
        missed.add(word);
        setCombo(0);
        void say(word.display_pt, { url: word.audio });
      }
    },
    [combo, missed, reveal, truth, word],
  );

  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(
      () => {
        setReveal(null);
        setIndex((n) => n + 1);
      },
      reveal === "good" ? 240 : 1300,
    );
    return () => window.clearTimeout(timer);
  }, [reveal]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") answer(true);
      if (event.key === "ArrowLeft") answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer]);

  return (
    <Board
      close={close}
      value={left / SECONDS}
      right={`${Math.ceil(left)} s`}
      score={score}
      combo={combo}
      prompt="Zgadza się?"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => answer(false)} className="flex min-h-[72px] items-center justify-center gap-2 rounded-2xl bg-telha text-[20px] font-semibold text-white active:brightness-90">
            Nie <Kbd className="border-white/50 text-white">←</Kbd>
          </button>
          <button type="button" onClick={() => answer(true)} className="flex min-h-[72px] items-center justify-center gap-2 rounded-2xl bg-verde text-[20px] font-semibold text-white active:brightness-90">
            Tak <Kbd className="border-white/50 text-white">→</Kbd>
          </button>
        </div>
      }
    >
      {/* Kartę można też przesunąć palcem: w prawo tak, w lewo nie. */}
      <div
        className={cx(
          "my-4 grid flex-1 touch-pan-y select-none content-center justify-items-center gap-5 rounded-[28px] px-5 text-center transition-colors lg:max-h-[420px]",
          reveal === "good" ? "bg-good text-white" : reveal === "bad" ? "bg-bad text-white" : "bg-surface",
        )}
        style={{
          transform: drag ? `translateX(${drag}px) rotate(${drag / 28}deg)` : undefined,
          transition: from.current === null ? "transform .18s, background-color .15s" : "none",
        }}
        onPointerDown={(event) => {
          if (reveal) return;
          from.current = event.clientX;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => from.current !== null && setDrag(event.clientX - from.current)}
        onPointerUp={() => {
          from.current = null;
          if (Math.abs(drag) > 70) answer(drag > 0);
          else setDrag(0);
        }}
        onPointerCancel={() => {
          from.current = null;
          setDrag(0);
        }}
      >
        <div className="pt text-[38px] leading-tight">{word.display_pt}</div>
        <div className={cx("h-1 w-12 rounded-full", reveal ? "bg-white/50" : "bg-ocre")} />
        <div className="text-[24px] font-medium leading-snug">{shortMeaning(reveal === "bad" ? word : shown)}</div>
        {reveal === "bad" && <div className="text-[15px]">{truth ? "To była dobra para" : "Takie jest właściwe znaczenie"}</div>}
      </div>
    </Board>
  );
}
