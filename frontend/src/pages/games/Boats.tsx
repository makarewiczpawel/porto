/** Łodzie: słychać słowo, rzeką płyną trzy łodzie ze znaczeniami. Trzeba zdążyć. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { say } from "@/api/speech";
import type { GameWord } from "@/api/types";
import { cx } from "@/components/ui";
import { Board, GameShell, comboPoints, reducedMotion, shortMeaning, shuffled, useMissed, type Outcome } from "./shared";

const LIVES = 3;
const LANES = 3;
const RIPPLES = ["M20 6h34M96 16h18M176 5h44M262 17h26M336 8h40", "M8 15h26M70 5h40M160 17h20M226 7h36M320 16h50", "M34 8h20M104 17h44M196 6h22M270 15h40M356 6h22"];
const SAILS = ["#8a2f50", "#cb4526", "#1b7458"];

export function BoatsPage() {
  return (
    <GameShell game="lodzie" count={30} minimum={6}>
      {(words, finish, close) => <Boats words={words} finish={finish} close={close} />}
    </GameShell>
  );
}

/** Pierwsze fale płyną spokojnie, potem rzeka przyspiesza. */
const crossing = (wave: number) => Math.max(4200, 8200 - wave * 260);

function Boats({ words, finish, close }: { words: GameWord[]; finish: (o: Outcome) => void; close: () => void }) {
  const [wave, setWave] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState<{ picked: string | null; good: boolean } | null>(null);
  const tally = useRef({ score: 0, correct: 0, wrong: 0 });
  const missed = useMissed();
  const calm = useMemo(reducedMotion, []);

  const target = words[wave % words.length];
  const boats = useMemo(() => {
    const others = shuffled(words.filter((w) => w.id !== target.id)).slice(0, LANES - 1);
    return shuffled([target, ...others]).map((word, lane) => ({ word, lane, delay: Math.random() * 500 }));
    // `wave` też, bo po pełnym obrocie to samo słowo ma dostać inne łodzie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wave, target, words]);

  const speak = useCallback(() => void say(target.display_pt, { url: target.audio }), [target]);

  useEffect(() => {
    const timer = window.setTimeout(speak, 250);
    return () => window.clearTimeout(timer);
  }, [speak, wave]);

  const settle = useCallback(
    (picked: string | null) => {
      if (answer) return;
      const good = picked === target.id;
      setAnswer({ picked, good });
      if (good) {
        tally.current.correct += 1;
        tally.current.score += comboPoints(combo);
        setScore(tally.current.score);
        setCombo(combo + 1);
      } else {
        tally.current.wrong += 1;
        missed.add(target);
        setCombo(0);
        setLives((n) => n - 1);
        void say(target.display_pt, { url: target.audio });
      }
    },
    [answer, combo, missed, target],
  );

  // Zegar fali jest osobny od animacji: ta mogłaby nie dobiec do końca przy
  // ograniczonym ruchu albo w uśpionej karcie.
  const duration = crossing(wave);
  useEffect(() => {
    if (answer) return;
    const timer = window.setTimeout(() => settle(null), duration + 500);
    return () => window.clearTimeout(timer);
  }, [answer, duration, settle, wave]);

  useEffect(() => {
    if (!answer) return;
    const timer = window.setTimeout(
      () => {
        if (lives <= 0) finish({ ...tally.current, missed: missed.list.current });
        else {
          setAnswer(null);
          setWave((n) => n + 1);
        }
      },
      answer.good ? 700 : 1700,
    );
    return () => window.clearTimeout(timer);
  }, [answer, finish, lives, missed.list]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const lane = Number(event.key) - 1;
      const boat = boats.find((b) => b.lane === lane);
      if (boat) settle(boat.word.id);
      else if (event.key.toLowerCase() === "r") speak();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boats, settle, speak]);

  // Słowo bez nagrania musi być widać — ze słuchu nie byłoby jak odpowiedzieć.
  const showText = !target.audio || answer !== null;

  return (
    <Board
      close={close}
      value={lives / LIVES}
      right={
        <span aria-label={`Zostało prób: ${lives}`} className="flex gap-1">
          {Array.from({ length: LIVES }, (_, i) => (
            <svg key={i} viewBox="0 0 24 24" className={cx("h-5 w-5", i < lives ? "text-telha" : "text-surface-3")} fill="currentColor" aria-hidden="true">
              <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 6a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" />
            </svg>
          ))}
        </span>
      }
      score={score}
      combo={combo}
      prompt="Złap łódź z tym słowem"
    >
      <button
        type="button"
        onClick={speak}
        className="mx-auto mt-1 flex min-h-[68px] w-full max-w-[420px] items-center justify-center gap-3 rounded-2xl bg-surface px-5"
        aria-label="Posłuchaj jeszcze raz"
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7 flex-none text-rio" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
        {showText ? (
          <span className="text-left">
            <span className={cx("pt block text-[24px] leading-tight", answer && (answer.good ? "text-good" : "text-bad"))}>{target.display_pt}</span>
            {answer && !answer.good && <span className="block text-[16px] font-medium">to {shortMeaning(target)}</span>}
          </span>
        ) : (
          <span className="text-[16px] font-medium text-ink-2">Posłuchaj jeszcze raz</span>
        )}
      </button>

      <div className="relative -mx-5 my-4 flex min-h-[340px] flex-1 flex-col overflow-hidden bg-rio lg:mx-0 lg:max-h-[520px] lg:rounded-3xl">
        <div className="h-3 flex-none bg-[#e8dcc4]" />
        {boats.map(({ word, lane, delay }) => {
          const right = answer && word.id === target.id;
          const wrong = answer && answer.picked === word.id && !answer.good;
          return (
            <div key={`${wave}-${lane}`} className="relative flex-1">
              <svg viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 bottom-[8%] h-6 w-full">
                <path d={RIPPLES[lane]} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".28" vectorEffect="non-scaling-stroke" />
              </svg>
              <button
                type="button"
                onClick={() => settle(word.id)}
                disabled={answer !== null}
                className={cx(
                  "absolute top-1/2 -mt-[54px] w-[168px]",
                  calm ? "left-1/2 -ml-[84px]" : "animate-sail",
                  answer && !right && !wrong && "opacity-40",
                )}
                style={
                  calm
                    ? undefined
                    : { animationDuration: `${duration}ms`, animationDelay: `${delay}ms`, animationPlayState: answer ? "paused" : "running" }
                }
              >
                <svg viewBox="0 0 168 108" className="block w-full" aria-hidden="true">
                  <path d="M84 4v84" stroke="#4a2c1a" strokeWidth="4" />
                  <path d="M20 10h128c-7 20-7 38 0 58H20c7-20 7-38 0-58Z" fill={right ? "#1a7446" : wrong ? "#b3262b" : SAILS[lane]} />
                  <path d="M20 10h128l-1.5 6h-125Z" fill="#fff" opacity=".8" />
                  <path d="M2 74c10 12 18 14 30 14h100c14 0 24-5 34-18-3 24-16 32-32 32H34C16 102 5 92 2 74Z" fill="#4a2c1a" />
                  <path d="M5 83c8 7 16 10 28 10h100c13 0 22-3 30-11" fill="none" stroke="#f4b62c" strokeWidth="2.4" />
                </svg>
                <span className="absolute inset-x-[16%] top-[17%] grid h-[44%] place-items-center text-center text-[17px] font-semibold leading-tight text-white">
                  {shortMeaning(word)}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </Board>
  );
}
