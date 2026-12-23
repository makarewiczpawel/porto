/** Zdania: ułóż portugalskie zdanie z rozsypanych słów. */
import { useEffect, useMemo, useRef, useState } from "react";

import { say } from "@/api/speech";
import type { GameWord } from "@/api/types";
import { Button, cx } from "@/components/ui";
import { SpeakButton } from "@/components/SpeakButton";
import { Board, GameShell, comboPoints, shuffled, useMissed, type Outcome } from "./shared";

const ROUND = 6;
const pieces = (text: string) => text.split(/\s+/).filter(Boolean);
/** Bez znaków z brzegów: kropka przy słowie zdradzałaby, że jest ostatnie. */
const clean = (piece: string) => piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const plain = (piece: string) => clean(piece).toLowerCase();

const suits = (word: GameWord) => {
  if (!word.example) return false;
  const list = pieces(word.example.pt);
  return list.length >= 3 && list.length <= 8 && list.every((p) => clean(p) !== "");
};

export function SentencesPage() {
  return (
    <GameShell game="zdania" count={60} minimum={3} filter={suits}>
      {(words, finish, close) => <Sentences words={words.slice(0, ROUND)} finish={finish} close={close} />}
    </GameShell>
  );
}

function Sentences({ words, finish, close }: { words: GameWord[]; finish: (o: Outcome) => void; close: () => void }) {
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<"good" | "bad" | null>(null);
  const [tries, setTries] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const tally = useRef({ score: 0, correct: 0, wrong: 0 });
  const missed = useMissed();

  const word = words[index];
  const example = word.example!;
  const target = useMemo(() => pieces(example.pt), [example]);
  const bank = useMemo(() => {
    const own = target.map(clean);
    let mixed = shuffled(own);
    for (let i = 0; i < 6 && mixed.join(" ") === own.join(" "); i++) mixed = shuffled(own);
    return mixed;
  }, [target]);

  const full = placed.length === target.length;
  useEffect(() => {
    if (!full || verdict) return;
    const good = placed.every((tile, i) => plain(bank[tile]) === plain(target[i]));
    setVerdict(good ? "good" : "bad");
    if (good) {
      void say(example.pt, { url: example.audio });
      if (tries === 0) {
        tally.current.correct += 1;
        tally.current.score += target.length * 5 + comboPoints(combo);
        setCombo(combo + 1);
      } else {
        tally.current.score += target.length * 2;
      }
      setScore(tally.current.score);
      return;
    }
    if (tries === 0) {
      tally.current.wrong += 1;
      missed.add(word);
      setCombo(0);
    }
    setTries((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, verdict]);

  function next() {
    if (index + 1 >= words.length) {
      finish({ ...tally.current, missed: missed.list.current });
      return;
    }
    setPlaced([]);
    setVerdict(null);
    setTries(0);
    setIndex(index + 1);
  }

  /** Dobrze zaczęte zostaje, wraca tylko to, co od pierwszego złego słowa. */
  function retry() {
    const ok = placed.findIndex((tile, i) => plain(bank[tile]) !== plain(target[i]));
    setPlaced(placed.slice(0, Math.max(ok, 0)));
    setVerdict(null);
  }

  return (
    <Board
      close={close}
      value={(index + (verdict === "good" ? 1 : 0)) / words.length}
      right={`${index + 1}/${words.length}`}
      score={score}
      combo={combo}
      prompt="Ułóż zdanie po portugalsku"
      footer={
        verdict === "good" ? (
          <Button area="gry" onClick={next} autoFocus>
            Dalej
          </Button>
        ) : verdict === "bad" ? (
          <Button area="gry" onClick={retry} autoFocus>
            Popraw
          </Button>
        ) : (
          <div className="h-[56px]" />
        )
      }
    >
      <div className="flex flex-1 flex-col justify-center py-4">
        <p className="text-center text-[24px] font-semibold leading-snug">{example.pl}</p>
        <div
          className={cx(
            "mt-7 flex min-h-[132px] flex-wrap content-start gap-2 rounded-2xl p-3 transition-colors",
            verdict === "good" ? "bg-good-soft" : verdict === "bad" ? "animate-shake bg-bad-soft" : "bg-surface-2",
          )}
          aria-label="Twoje zdanie"
        >
          {placed.map((tile, i) => (
            <button
              key={tile}
              type="button"
              disabled={verdict !== null}
              onClick={() => setPlaced(placed.filter((p) => p !== tile))}
              className={cx(
                "pt h-12 rounded-xl px-3.5 text-[19px]",
                verdict === "bad" && plain(bank[tile]) !== plain(target[i]) ? "bg-bad text-white" : verdict === "good" ? "bg-good text-white" : "bg-rio text-white",
              )}
            >
              {bank[tile]}
            </button>
          ))}
        </div>
        {verdict === "good" ? (
          <div className="mt-5 flex items-center justify-center gap-3">
            <SpeakButton text={example.pt} url={example.audio} />
            <span className="pt text-[19px]">{example.pt}</span>
          </div>
        ) : (
          <div className="mt-5 flex min-h-[112px] flex-wrap content-start justify-center gap-2">
            {bank.map((piece, tile) => (
              <button
                key={`${index}-${tile}`}
                type="button"
                disabled={placed.includes(tile) || verdict !== null}
                onClick={() => setPlaced([...placed, tile])}
                className="pt h-12 rounded-xl bg-surface px-3.5 text-[19px] transition active:scale-95 disabled:opacity-25"
              >
                {piece}
              </button>
            ))}
          </div>
        )}
      </div>
    </Board>
  );
}
