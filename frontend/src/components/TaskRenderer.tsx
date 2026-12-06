import { useEffect, useState } from "react";

import { ApiError, api } from "@/api/client";
import { diffHint, feedbackLabel, gradeAnswer } from "@/api/grade";
import type { AiExplanation, MatchPair, Task } from "@/api/types";
import { TappableText } from "@/components/WordBubble";
import { countWords } from "@/api/words";
import { Listening } from "./modes/Listening";
import { Matching } from "./modes/Matching";
import { SpeakButton } from "./SpeakButton";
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
              heading: firstTry === pairs.length ? "✓ Komplet" : "◐ Rozgrzewka zaliczona",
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
  { value: 1, label: "Znów", tone: "hover:border-bad hover:text-bad" },
  { value: 2, label: "Trudne", tone: "hover:border-accent hover:text-accent" },
  { value: 3, label: "Dobrze", tone: "hover:border-accent hover:text-accent" },
  { value: 4, label: "Łatwe", tone: "hover:border-good hover:text-good" },
];

function Flashcard({ task, locked, autoPlay, onAnswer }: Props) {
  const [revealed, setRevealed] = useState(false);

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
      if (revealed && ["1", "2", "3", "4"].includes(event.key)) {
        const rating = Number(event.key);
        onAnswer({
          rating,
          isCorrect: rating > 1,
          correctAnswer: task.back ?? task.pl,
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, locked, onAnswer, task]);

  const front = task.front ?? task.pt;
  const back = task.back ?? task.pl;
  const frontIsPortuguese = task.direction === "recognition";

  return (
    <>
      <div className="flex flex-1 flex-col justify-center">
        {/* Głośnik jest rodzeństwem karty, nie jej dzieckiem: przycisk w
            przycisku to nieprawidłowy HTML, a tapnięcie w wymowę odsłaniałoby
            przy okazji odpowiedź. Kotwiczy go ten `relative` opinający samą
            kartę — na całej kolumnie odjechałby nad nią. */}
        <div className="relative">
          <button
            type="button"
            onClick={() => !revealed && setRevealed(true)}
            disabled={revealed}
            className={cx(
              "grid min-h-[220px] w-full content-center justify-items-center gap-3 rounded-3xl border border-line bg-surface-2 px-5 py-7 text-center",
              !revealed && "hover:border-accent-line",
            )}
          >
            <div
              className={cx(
                "text-[42px] leading-tight tracking-[-0.01em]",
                frontIsPortuguese && "pt",
              )}
            >
              {front}
            </div>
            {!revealed ? (
              <div className="text-[13px] text-ink-3">
                <span className="lg:hidden">Tapnij, żeby odsłonić</span>
                <span className="hidden lg:inline">
                  Kliknij albo naciśnij <Kbd className="mx-0.5 align-middle">spacja</Kbd>, żeby odsłonić
                </span>
              </div>
            ) : (
              <div className="animate-reveal grid justify-items-center gap-3">
                <div
                  className={cx(
                    "text-2xl font-semibold",
                    !frontIsPortuguese && "pt",
                  )}
                >
                  {back}
                </div>
                {task.example && (
                  <div className="pt text-[15px] text-ink-2">
                    {task.example.pt}
                  </div>
                )}
                {task.notes && (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-left text-[13px] text-ink-2">
                    {task.notes}
                  </div>
                )}
              </div>
            )}
          </button>

          {(frontIsPortuguese || revealed) && (
            <div className="absolute right-3 top-3 grid justify-items-end gap-2">
              {/* Samo odtworzenie tylko wtedy, gdy portugalski jest pytaniem.
                  Na karcie produkcyjnej (polski na wierzchu) to Ty masz
                  powiedzieć słowo — usłyszenie go w chwili odsłonięcia
                  odbiera sens ćwiczeniu. Przycisk zostaje, cisza jest
                  domyślna. */}
              <SpeakButton
                text={frontIsPortuguese ? front : back}
                url={task.audio?.pt}
                slowUrl={task.audio?.pt_slow}
                autoPlay={autoPlay && frontIsPortuguese}
              />
              {revealed && task.example && (
                <SpeakButton
                  text={task.example.pt}
                  url={task.audio?.example}
                  size="sm"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {revealed && !locked && (
        <div className="animate-reveal">
          <div className="mb-2 text-center text-xs text-ink-3">
            Jak poszło?
          </div>
          <div className="grid grid-cols-4 gap-2">
            {RATINGS.map((rating) => (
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
                  "relative grid gap-0.5 rounded-xl border border-line bg-surface px-1 py-2.5 text-[13px] font-semibold transition",
                  rating.tone,
                )}
              >
                <Kbd className="absolute left-1.5 top-1.5">{rating.value}</Kbd>
                {rating.label}
                <small className="text-[12px] font-normal text-ink-3">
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
      <div className="flex flex-1 flex-col justify-center">
        <div className="text-center text-[12px] font-bold uppercase tracking-[0.1em] text-ink-3">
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
                "relative grid min-h-[76px] place-items-center rounded-2xl border px-3 py-4 text-center text-[15px] font-medium leading-snug transition",
                !questionIsPortuguese && "pt text-[17px]",
                isAnswer && "border-good bg-good-soft text-good",
                isWrongPick && "border-bad bg-bad-soft text-bad",
                picked === null &&
                  "border-line bg-surface hover:border-accent hover:bg-accent-soft",
                picked !== null &&
                  !isAnswer &&
                  !isWrongPick &&
                  "border-line bg-surface opacity-60",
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
          <div className="text-[12px] font-bold uppercase tracking-[0.1em] text-ink-3">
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
          <div className="text-[12px] font-bold uppercase tracking-[0.1em] text-ink-3">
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
        ? "✓ Dobrze"
        : "✕ Nie tym razem");

  return (
    <div
      className={cx(
        // Na telefonie pasek przyklejony do dołu ekranu; na komputerze osobna
        // karta — pasek urwany w połowie szerokiego okna wyglądał na zgubiony.
        "safe-bottom animate-reveal -mx-4 grid gap-2.5 border-t px-4 pb-4 pt-3.5 lg:mx-0 lg:mt-4 lg:rounded-2xl lg:border lg:px-6 lg:pt-6",
        isCorrect && !almost && "border-good-line bg-good-soft",
        (almost || (summary && !isCorrect)) && "border-warm/40 bg-warm/10",
        !isCorrect && !summary && "border-bad-line bg-bad-soft",
      )}
      aria-live="polite"
    >
      <div
        className={cx(
          "flex items-center gap-2 text-[15px] font-bold",
          isCorrect && !almost && "text-good",
          (almost || (summary && !isCorrect)) && "text-warm",
          !isCorrect && !summary && "text-bad",
        )}
      >
        {title}
        {speak && (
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

      <div className="text-[13.5px] text-ink-2">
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
        {note && <div className="mt-1 text-[13.5px] text-ink-3">{note}</div>}
      </div>

      {breakdown && countWords(breakdown.text) > 1 && (
        // Zwrot wchodzi do głowy jako jeden dźwięk i tak zostaje, dopóki nie
        // widać, z czego jest złożony. Moment oceny jest na to najlepszy:
        // poprawna wersja i tak stoi już na ekranie, a nauka nie czeka.
        <div className="rounded-xl border border-line bg-surface px-3 py-2">
          <div className="mb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">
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
        <div className="rounded-xl border border-line bg-surface px-3 py-2">
          <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">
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
    return <div className="rounded-xl border border-line bg-surface px-3 py-2 text-[13px]">{text}</div>;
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
