import { useEffect, useState } from "react";

import { ApiError, api } from "@/api/client";
import { diffHint, feedbackLabel, gradeAnswer } from "@/api/grade";
import type { AiExplanation, MatchPair, Opposite, Task, WordLink } from "@/api/types";
import { TappableText } from "@/components/WordBubble";
import { countWords } from "@/api/words";
import { Listening } from "./modes/Listening";
import { Matching } from "./modes/Matching";
import { SpeakButton } from "./SpeakButton";
import { WordLinks } from "./WordLinks";
import { Translate } from "./modes/Translate";
import { TypeAnswer } from "./modes/TypeAnswer";
import { WordBank } from "./modes/WordBank";
import { Button, Kbd, cx } from "./ui";

export interface AnswerEvent {
  rating?: number;
  selectedIndex?: number;
  userAnswer?: string;
  pairs?: MatchPair[];
  isCorrect: boolean;
  correctAnswer: string;
  /** Set for typed answers: exact | accent | typo | wrong. */
  match?: string;
  /** Expected answer with the differences marked. */
  diff?: string;
  /** Replaces the "correct answer" line for modes that have no single answer. */
  summary?: string;
  /** Nagłówek oceny, gdy „Dobrze / Nie tym razem" nie oddaje wyniku. */
  heading?: string;
}

interface Props {
  task: Task;
  locked: boolean;
  accentStrict?: boolean;
  /** Czy wymowa ma odezwać się sama, gdy portugalski pojawi się na ekranie. */
  autoPlay?: boolean;
  /**
   * Study sessions grade on the client for instant feedback; quizzes do not —
   * their payload arrives without the answer key on purpose, so there is
   * nothing here to compare against.
   */
  localGrading?: boolean;
  onAnswer: (event: AnswerEvent) => void;
}

/**
 * One entry point for every exercise form. Adding a mode is a new branch and a
 * component — the session around it does not change.
 */
export function TaskRenderer({
  task,
  locked,
  accentStrict,
  autoPlay,
  localGrading = true,
  onAnswer,
}: Props) {
  const shared = {
    task,
    locked,
    accentStrict,
    autoPlay,
    localGrading,
    onAnswer,
  };
  switch (task.mode) {
    case "mcq_pt_pl":
    case "mcq_pl_pt":
      return <MultipleChoice {...shared} />;
    case "listening":
      return (
        <Listening
          task={task}
          locked={locked}
          localGrading={localGrading}
          onAnswer={onAnswer}
        />
      );
    case "typing":
      return <Typing {...shared} />;
    case "translate_ai":
      return <Translate task={task} locked={locked} onAnswer={onAnswer} />;
    case "cloze":
      return <Cloze {...shared} />;
    case "word_bank":
      return <Sentence {...shared} />;
    case "matching":
      return (
        <Matching
          task={task}
          onDone={(pairs) => {
            const firstTry = pairs.filter((p) => p.is_correct).length;
            onAnswer({
              pairs,
              isCorrect: firstTry === pairs.length,
              correctAnswer: "",
              heading: firstTry === pairs.length ? "Komplet!" : "Rozgrzewka zaliczona",
              // A matching round has no single right answer to show — what
              // matters is how many pairs landed without a wrong attempt.
              summary:
                firstTry === pairs.length
                  ? `Wszystkie ${pairs.length} pary za pierwszym razem.`
                  : `${firstTry} z ${pairs.length} par za pierwszym razem — reszta wróci wcześniej.`,
            });
          }}
        />
      );
    case "flashcard":
    default:
      return (
        <Flashcard
          task={task}
          locked={locked}
          autoPlay={autoPlay}
          onAnswer={onAnswer}
        />
      );
  }
}

function gradedEvent(
  value: string,
  task: Task,
  accentStrict: boolean | undefined,
  localGrading = true,
): AnswerEvent {
  const expected = task.expected ?? task.pt;
  if (!localGrading || !expected) {
    // A quiz question: record what was typed and let the server score it.
    return { userAnswer: value, isCorrect: false, correctAnswer: "" };
  }
  const result = gradeAnswer(value, expected, {
    alternatives: task.alternatives ?? [],
    accentStrict,
  });
  return {
    userAnswer: value,
    isCorrect: result.isCorrect,
    correctAnswer: expected,
    match: result.match,
    diff: result.match === "exact" ? undefined : diffHint(value, expected),
  };
}

// ── flashcard ─────────────────────────────────────────────────────────────
const RATINGS = [
  { value: 1, label: "Znów", tone: "bg-bad text-white" },
  { value: 2, label: "Trudne", tone: "bg-ocre text-ink" },
  { value: 3, label: "Dobrze", tone: "bg-good text-white" },
  { value: 4, label: "Łatwe", tone: "bg-rio text-white" },
];

/** W rundzie utrwalającej liczy się tylko to, czy słowo się przypomniało. */
const RETRY_RATINGS = [
  { value: 1, label: "Jeszcze nie", tone: "bg-bad text-white" },
  { value: 3, label: "Pamiętam", tone: "bg-good text-white" },
];

function Flashcard({ task, locked, autoPlay, onAnswer }: Props) {
  const [revealed, setRevealed] = useState(false);
  const ratings = task.retry ? RETRY_RATINGS : RATINGS;

  useEffect(() => {
    setRevealed(false);
  }, [task.index]);

  useEffect(() => {
    if (locked) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === " " && !revealed) {
        event.preventDefault();
        setRevealed(true);
        return;
      }
      const rating = ratings[Number(event.key) - 1]?.value;
      if (revealed && rating) {
        onAnswer({
          rating,
          isCorrect: rating > 1,
          correctAnswer: task.back ?? task.pl,
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, locked, onAnswer, task, ratings]);

  const front = task.front ?? task.pt;
  const back = task.back ?? task.pl;
  const frontIsPortuguese = task.direction === "recognition";
  const longestWord = Math.max(...front.split(/\s+/).map((word) => word.length));

  return (
    <>
      <div className="flex flex-1 flex-col justify-center pb-5">
        {/* Przed odsłonięciem cała karta jest kolorowa. Po odsłonięciu kolor
            zostaje przy pytaniu, a odpowiedź ma jasne pole pod paskiem
            kafelków — od razu widać, co było pytaniem, a co odpowiedzią. */}
        <div className="overflow-hidden rounded-[28px] bg-surface">
          <div
            className={cx(
              "relative px-5 text-center text-white",
              // Po odsłonięciu głośnik stoi obok słowa, nie pod nim — odwrót
              // fiszki razem z oceną ma się zmieścić na ekranie telefonu.
              revealed
                ? "flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-5"
                : "grid min-h-[320px] content-center justify-items-center gap-4 py-9",
              // Kierunek widać po kolorze: rzeka pyta po portugalsku, zieleń po polsku.
              frontIsPortuguese ? "bg-rio" : "bg-verde",
            )}
          >
            <div
              className={cx(
                "max-w-full font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]",
                // Długie słowo ma zmieścić się w jednym wierszu na telefonie, a zwrot nie zająć pół ekranu.
                longestWord > 13 || front.length > 18 ? "text-[32px]" : "text-[42px]",
                frontIsPortuguese && "pt",
              )}
            >
              {front}
            </div>
            {/* Samo odtworzenie tylko wtedy, gdy portugalski jest pytaniem.
                Na karcie produkcyjnej (polski na wierzchu) to Ty masz
                powiedzieć słowo — usłyszenie go w chwili odsłonięcia odbiera
                sens ćwiczeniu. Głośnik leży nad przyciskiem odsłaniania,
                żeby tapnięcie w wymowę nie pokazywało odpowiedzi — i przy
                dolnej krawędzi, bo w środek karty tapie się, żeby ją odsłonić. */}
            {frontIsPortuguese && (
              <SpeakButton
                text={front}
                url={task.audio?.pt}
                slowUrl={task.audio?.pt_slow}
                autoPlay={autoPlay}
                className={cx("z-10", revealed ? "relative" : "absolute bottom-6")}
              />
            )}
            {!revealed && (
              <>
                <div className="text-[15px] text-white/85">
                  <span className="lg:hidden">Tapnij, żeby odsłonić</span>
                  <span className="hidden lg:inline">
                    Kliknij albo naciśnij <Kbd className="mx-0.5 border-white/50 align-middle text-white">spacja</Kbd>, żeby odsłonić
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Odsłoń odpowiedź"
                  onClick={() => setRevealed(true)}
                  className="absolute inset-0 rounded-[28px] focus-visible:-outline-offset-8 focus-visible:outline-white"
                />
              </>
            )}
          </div>

          {revealed && (
            <div className="animate-reveal">
              <div className="azulejo h-6 [background-position:0_12px] [background-repeat:round_repeat] [background-size:24px_24px]" aria-hidden="true" />
              <div className="grid gap-3.5 px-5 pb-5 pt-4">
                <div className="flex items-center justify-center gap-3">
                  <div
                    className={cx(
                      "min-w-0 text-center text-[28px] font-semibold leading-tight",
                      !frontIsPortuguese && "pt",
                    )}
                  >
                    {back}
                  </div>
                  {!frontIsPortuguese && (
                    <SpeakButton text={back} url={task.audio?.pt} slowUrl={task.audio?.pt_slow} />
                  )}
                </div>
                {task.example && (
                  <div
                    className={cx(
                      "flex items-center gap-3 rounded-2xl px-4 py-3",
                      frontIsPortuguese ? "bg-rio-soft" : "bg-verde-soft",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="pt text-[18px] leading-snug" lang="pt-PT">{task.example.pt}</div>
                      <div className="mt-1 text-[16px] leading-snug text-ink-2">{task.example.pl}</div>
                    </div>
                    <SpeakButton text={task.example.pt} url={task.audio?.example} />
                  </div>
                )}
                {task.notes && <p className="px-4 text-[15px] leading-snug text-ink-2">{task.notes}</p>}
                <WordLinks links={task.links} opposites={task.opposites} plain />
              </div>
            </div>
          )}
        </div>
      </div>

      {revealed && !locked && (
        <div className="safe-bottom animate-reveal sticky bottom-0 z-10 -mx-5 -mb-4 bg-ground px-5 pt-2 lg:mx-0 lg:mb-0 lg:px-0">
          <div className="mb-2 text-center text-[15px] text-ink-2">
            Jak poszło?
          </div>
          <div className={cx("grid gap-2", task.retry ? "grid-cols-2" : "grid-cols-4")}>
            {ratings.map((rating, position) => (
              <button
                key={rating.value}
                type="button"
                onClick={() =>
                  onAnswer({
                    rating: rating.value,
                    isCorrect: rating.value > 1,
                    correctAnswer: back,
                  })
                }
                className={cx(
                  "relative grid gap-0.5 rounded-2xl px-1 py-3 text-[15px] font-semibold transition hover:brightness-110 active:scale-[.97]",
                  rating.tone,
                )}
              >
                <Kbd className="absolute left-1.5 top-1.5 border-current/40 !text-inherit">{position + 1}</Kbd>
                {rating.label}
                <small className="text-[13px] font-medium">
                  {task.intervals?.[String(rating.value)] ?? ""}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// ── multiple choice ───────────────────────────────────────────────────────
function MultipleChoice({
  task,
  locked,
  autoPlay,
  localGrading = true,
  onAnswer,
}: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const [correctIndex, setCorrectIndex] = useState<number | null>(null);

  useEffect(() => {
    setPicked(null);
    setCorrectIndex(null);
  }, [task.index]);

  const options = task.options ?? [];
  const answerText = task.mode === "mcq_pt_pl" ? task.pl : task.pt;
  const questionIsPortuguese = task.mode === "mcq_pt_pl";

  function choose(index: number) {
    if (picked !== null || locked) return;
    setPicked(index);
    // In a quiz nothing is revealed between questions.
    const truth = localGrading
      ? options.findIndex((option) => option === answerText)
      : -1;
    setCorrectIndex(localGrading ? truth : null);
    onAnswer({
      selectedIndex: index,
      isCorrect: index === truth,
      correctAnswer: truth >= 0 ? options[truth] : answerText,
    });
  }

  useEffect(() => {
    if (locked || picked !== null) return;
    const onKey = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      if (index >= 0 && index < options.length) choose(index);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div
        className={cx(
          "mb-3 flex max-h-[420px] flex-1 flex-col justify-center rounded-[28px] px-5 py-8",
          questionIsPortuguese ? "bg-rio-soft" : "bg-verde-soft",
        )}
      >
        <div className="text-center text-[16px] font-medium text-ink-2">
          {questionIsPortuguese ? "Co to znaczy?" : "Jak to powiedzieć?"}
        </div>
        <div className="mt-3 flex items-center justify-center gap-3">
          <div
            className={cx(
              "text-center text-[38px] leading-tight",
              questionIsPortuguese && "pt",
            )}
          >
            {task.question}
          </div>
          {/* Tylko gdy pytanie jest po portugalsku. W drugą stronę wymowa
              odpowiedzi przed jej wybraniem byłaby podpowiedzią. */}
          {questionIsPortuguese && (
            <SpeakButton
              text={task.question ?? task.pt}
              url={task.audio?.pt}
              slowUrl={task.audio?.pt_slow}
              autoPlay={autoPlay}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {options.map((option, index) => {
          const isAnswer = correctIndex === index;
          const isWrongPick = picked === index && correctIndex !== index;
          return (
            <button
              key={option}
              type="button"
              onClick={() => choose(index)}
              disabled={picked !== null}
              className={cx(
                "relative grid min-h-[84px] place-items-center rounded-2xl px-3 py-4 text-center text-[17px] font-medium leading-snug transition",
                !questionIsPortuguese && "pt text-[19px]",
                isAnswer && "bg-good text-white",
                isWrongPick && "bg-bad text-white",
                picked === null &&
                  "bg-surface hover:bg-rio-soft",
                picked !== null &&
                  !isAnswer &&
                  !isWrongPick &&
                  "bg-surface opacity-60",
              )}
            >
              <Kbd className="absolute left-2.5 top-2.5">{index + 1}</Kbd>
              {option}
            </button>
          );
        })}
      </div>
    </>
  );
}

// ── typing ────────────────────────────────────────────────────────────────
function Typing({ task, locked, accentStrict, localGrading, onAnswer }: Props) {
  return (
    <TypeAnswer
      disabled={locked}
      resetKey={task.index}
      prompt={
        <>
          <div className="text-[14px] font-medium text-ink-2">
            Napisz po portugalsku
          </div>
          {/* Pytanie jest bohaterem tego ekranu — przy poprzednim rozmiarze
              ginęło w pustce między paskiem postępu a klawiaturą. */}
          <p className="mt-3 text-[30px] font-semibold leading-tight">
            {task.question ?? task.pl}
          </p>
        </>
      }
      onSubmit={(value) =>
        onAnswer(gradedEvent(value, task, accentStrict, localGrading))
      }
    />
  );
}

// ── cloze ─────────────────────────────────────────────────────────────────
function Cloze({ task, locked, accentStrict, localGrading, onAnswer }: Props) {
  const cloze = task.cloze;
  if (!cloze)
    return (
      <Typing
        task={task}
        locked={locked}
        accentStrict={accentStrict}
        localGrading={localGrading}
        onAnswer={onAnswer}
      />
    );

  return (
    <TypeAnswer
      disabled={locked}
      resetKey={task.index}
      inline
      placeholder="brakujące słowo"
      prompt={
        <>
          <div className="text-[14px] font-medium text-ink-2">
            Uzupełnij lukę
          </div>
          <p className="pt mt-4 text-center text-[23px] leading-relaxed">
            {cloze.before}
            <span className="mx-1 inline-block min-w-[80px] border-b-2 border-accent align-baseline" />
            {cloze.after}
          </p>
          {task.question && (
            <p className="mt-3 text-center text-[13.5px] text-ink-3">
              {task.question}
            </p>
          )}
        </>
      }
      onSubmit={(value) =>
        onAnswer(gradedEvent(value, task, accentStrict, localGrading))
      }
    />
  );
}

// ── word bank ─────────────────────────────────────────────────────────────
function Sentence({
  task,
  locked,
  accentStrict,
  localGrading,
  onAnswer,
}: Props) {
  return (
    <WordBank
      task={task}
      disabled={locked}
      onSubmit={(sentence) =>
        onAnswer(gradedEvent(sentence, task, accentStrict, localGrading))
      }
    />
  );
}

// ── feedback ──────────────────────────────────────────────────────────────
export function Feedback({
  isCorrect,
  correctAnswer,
  nextDueLabel,
  note,
  match,
  diff,
  summary,
  heading,
  speak,
  explain,
  reply,
  breakdown,
  links,
  opposites,
  compact = false,
  onNext,
}: {
  isCorrect: boolean;
  correctAnswer: string;
  nextDueLabel: string;
  note: string | null;
  match?: string;
  diff?: string;
  summary?: string;
  heading?: string;
  /** Wymowa poprawnej odpowiedzi — moment, w którym najbardziej się przydaje. */
  speak?: {
    text: string;
    url?: string | null;
    slowUrl?: string | null;
    autoPlay?: boolean;
  };
  /** Dane do pytania „dlaczego źle?"; brak = przycisku nie ma. */
  explain?: { itemId: string; userAnswer: string; expected: string };
  /** Co usłyszysz po wypowiedzeniu tego zwrotu. */
  reply?: { pt: string; pl: string } | null;
  /** Portugalski napis do rozebrania na słowa. Kierunek zna wywołujący:
   *  przy rozpoznawaniu poprawną odpowiedzią jest polskie tłumaczenie, a
   *  polskich słów nie ma po co stukać. */
  breakdown?: { itemId: string; text: string };
  /** Skojarzenia — po pomyłce, gdy most do znanego słowa jest najbardziej potrzebny. */
  links?: WordLink[];
  opposites?: Opposite[];
  /** Po fiszce odpowiedź, notatka i wymowa stoją już na karcie — zostaje sama
   *  ocena z terminem, w jednym wierszu. */
  compact?: boolean;
  onNext: () => void;
}) {
  // Enter przechodzi dalej — ale dopiero ten Enter, który zaczął się już przy
  // widocznej informacji zwrotnej.
  //
  // Bez tego warunku klawiatura przeskakiwała cały ekran oceny: naciśnięcie
  // Enter wysyłało wpisaną odpowiedź, ten sam sekwencyjny event dobiegał do
  // okna już po pojawieniu się informacji zwrotnej i od razu ją zamykał.
  // Na telefonie nie było tego widać, bo tam odpowiada się przyciskiem.
  // Dlatego reagujemy na puszczenie klawisza i tylko wtedy, gdy wciśnięcie
  // też widzieliśmy.
  useEffect(() => {
    let armed = false;
    const onDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        armed = true;
        event.preventDefault();
      }
    };
    const onUp = (event: KeyboardEvent) => {
      if (!armed) return;
      if (event.key === "Enter" || event.key === " ") {
        armed = false;
        event.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [onNext]);

  const almost = match === "accent" || match === "typo";
  // Nagłówek podaje tryb, jeśli ma lepsze słowo na to, co się właśnie stało —
  // „Komplet" przy dopasowywaniu par znaczy co innego niż „Dobrze".
  const title =
    heading ??
    (match
      ? feedbackLabel(match as never)
      : isCorrect
        ? "Dobrze!"
        : "Nie tym razem");

  return (
    <div
      className={cx(
        // Na telefonie pasek przyklejony do dołu ekranu, więc „Dalej” widać
        // zawsze, także gdy karta jest dłuższa niż ekran; na komputerze osobna
        // karta — pasek urwany w połowie szerokiego okna wyglądał na zgubiony.
        "safe-bottom animate-reveal sticky bottom-0 z-10 -mx-5 -mb-4 grid gap-2.5 px-5 pt-3.5 lg:static lg:mx-0 lg:mb-0 lg:mt-4 lg:rounded-3xl lg:px-6 lg:pt-6",
        isCorrect && !almost && "border-good-line bg-good-soft",
        (almost || (summary && !isCorrect)) && "bg-warm-soft",
        !isCorrect && !summary && "border-bad-line bg-bad-soft",
      )}
      aria-live="polite"
    >
      <div
        className={cx(
          "display flex items-center gap-2 text-[21px]",
          isCorrect && !almost && "text-good",
          (almost || (summary && !isCorrect)) && "text-warm",
          !isCorrect && !summary && "text-bad",
        )}
      >
        {title}
        {compact && !summary && (
          <span className="ml-auto text-right font-[family-name:var(--font-ui)] text-[15px] font-normal tracking-normal text-ink-2">
            {nextDueLabel ? (
              <>
                Wraca za <b className="font-semibold text-ink">{nextDueLabel}</b>
              </>
            ) : (
              "Zapisane"
            )}
          </span>
        )}
        {speak && !compact && (
          <SpeakButton
            text={speak.text}
            url={speak.url}
            slowUrl={speak.slowUrl}
            size="sm"
            autoPlay={speak.autoPlay}
            className="ml-auto"
          />
        )}
      </div>

      {(!compact || summary) && (
        <div className="text-[15px] text-ink-2">
          {summary ? (
            summary
          ) : almost ? (
            <>
              Poprawnie:{" "}
              <b className="pt text-[16px] font-normal text-ink">
                {diff ?? correctAnswer}
              </b>
              . {match === "accent" ? "Brakuje akcentu" : "Literówka"} — liczy się
              jako trudne.
            </>
          ) : isCorrect ? (
            nextDueLabel ? (
              <>
                Wraca za <b className="font-semibold text-ink">{nextDueLabel}</b>.
              </>
            ) : (
              "Zapisane."
            )
          ) : (
            <>
              Poprawnie:{" "}
              <b className="pt text-[16px] font-normal text-ink">
                {correctAnswer}
              </b>
              .
            </>
          )}
          {note && !compact && <div className="mt-1 text-[13.5px] text-ink-3">{note}</div>}
        </div>
      )}

      <WordLinks links={links} opposites={opposites} />

      {breakdown && countWords(breakdown.text) > 1 && (
        // Zwrot wchodzi do głowy jako jeden dźwięk i tak zostaje, dopóki nie
        // widać, z czego jest złożony. Moment oceny jest na to najlepszy:
        // poprawna wersja i tak stoi już na ekranie, a nauka nie czeka.
        <div className="rounded-xl bg-surface px-3.5 py-2.5">
          <div className="mb-1 text-[14px] font-medium text-ink-2">
            Stuknij w słowo
          </div>
          <TappableText
            itemId={breakdown.itemId}
            text={breakdown.text}
            className="pt text-[16px] leading-relaxed"
          />
        </div>
      )}

      {reply && (
        // Zwrot bez odpowiedzi to połowa umiejętności — „Quanto custa?" nic nie
        // daje, jeśli „São dois e cinquenta" odbija się od ucha. Pokazujemy ją
        // dopiero przy ocenie, gdy poprawna wersja i tak jest już na ekranie.
        <div className="rounded-xl bg-surface px-3.5 py-2.5">
          <div className="text-[14px] font-medium text-ink-2">
            Usłyszysz w odpowiedzi
          </div>
          {breakdown ? (
            <TappableText
              itemId={breakdown.itemId}
              text={reply.pt}
              className="pt mt-0.5 text-[15px] leading-relaxed"
            />
          ) : (
            <div className="pt mt-0.5 text-[15px]">{reply.pt}</div>
          )}
          <div className="text-[13px] text-ink-2">{reply.pl}</div>
        </div>
      )}

      {explain && !isCorrect && <WhyWrong {...explain} />}

      <Button onClick={onNext} autoFocus>
        Dalej
        <Kbd className="border-accent-ink/40 text-accent-ink/70">Enter</Kbd>
      </Button>
    </div>
  );
}

/**
 * „Dlaczego źle?" — jedno kliknięcie, dwa zdania po polsku.
 *
 * Świadomie nie odzywa się samo. Przy dobrze znanym słowie pomyłka jest
 * literówką i wyjaśnienie tylko przeszkadza; sens ma wtedy, gdy człowiek sam
 * uzna, że nie rozumie. Serwer pamięta odpowiedź na tę samą pomyłkę, więc
 * powrót do tego samego błędu jest darmowy i natychmiastowy.
 */
function WhyWrong({
  itemId,
  userAnswer,
  expected,
}: {
  itemId: string;
  userAnswer: string;
  expected: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "off">("idle");
  const [text, setText] = useState("");

  async function ask() {
    setState("loading");
    try {
      const result = await api.post<AiExplanation>("/api/ai/explain", {
        item_id: itemId,
        user_answer: userAnswer,
        expected,
      });
      setText(result.explanation);
      setState("done");
    } catch (caught) {
      // Brak klucza albo wyczerpany budżet to nie awaria nauki — przycisk
      // znika, a sesja idzie dalej.
      if (caught instanceof ApiError && ["AI_NOT_CONFIGURED", "AI_BUDGET"].includes(caught.code)) {
        setState("off");
        return;
      }
      setText("Nie udało się teraz zapytać. Spróbuj przy następnej pomyłce.");
      setState("done");
    }
  }

  if (state === "off") return null;
  if (state === "done") {
    return <div className="rounded-xl bg-surface px-3.5 py-2.5 text-[13px]">{text}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => void ask()}
      disabled={state === "loading"}
      className="justify-self-start rounded-full border border-line-strong bg-surface px-3 py-1.5 text-[13.5px] font-semibold text-ink-2 disabled:opacity-50"
    >
      {state === "loading" ? "Pytam…" : "Dlaczego źle?"}
    </button>
  );
}
