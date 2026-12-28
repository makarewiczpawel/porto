/**
 * „Pytania lektora” — ćwiczenie w stylu metody Callana.
 *
 * Aplikacja zadaje pytanie głosem, uczeń odpowiada na głos pełnym zdaniem,
 * potem słyszy wzorcową odpowiedź. Nagranie sprawdza rozpoznawanie mowy, ale
 * ostatnie słowo ma uczeń — ocenia się jednym dotknięciem.
 * Pytanie podsuwa słowa do odpowiedzi — chodzi o tempo i całe zdanie, nie
 * o przypominanie sobie słówka. Ocena nie trafia do harmonogramu fiszek,
 * ale wynik zestawu daje punkty i liczy się do odznaki „Na głos”.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { api } from "@/api/client";
import { say, stop, unlockAudio } from "@/api/speech";
import type { SpeakingDrill, SpeakingSet } from "@/api/types";
import { points } from "@/components/motivation";
import { MicButton, PlayOwn, SpokenSentence, useSpeechCheck, verdict } from "@/components/SpeechCheck";
import { BackLink, Button, Kbd, Spinner, TopBar, cx, newId, plural } from "@/components/ui";

type Grade = "good" | "almost" | "bad";

export function SpeakPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["speaking-drill"],
    queryFn: () => api.get<SpeakingSet>("/api/speaking/drill?count=12"),
    staleTime: Infinity,
  });

  const [queue, setQueue] = useState<SpeakingDrill[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showQuestion, setShowQuestion] = useState(false);
  const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [gained, setGained] = useState<number | null>(null);
  // Identyfikator zestawu — wysłany drugi raz (słaby zasięg) nie liczy się podwójnie.
  const roundId = useRef<string>("");

  useEffect(() => () => stop(), []);

  const drill = queue?.[index];
  const speech = useSpeechCheck(drill?.answer_pt ?? "");
  const check = speech.result?.check ?? null;

  // Po sprawdzeniu odsłania się wzorzec i od razu słychać, jak miało być.
  useEffect(() => {
    if (!speech.result || !drill) return;
    setRevealed(true);
    void say(drill.answer_pt, { url: drill.answer_audio });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.result]);

  // Pytanie pada samo, jak u lektora — zaraz po pojawieniu się karty.
  useEffect(() => {
    if (!drill) return;
    setRevealed(false);
    setShowQuestion(false);
    const timer = window.setTimeout(() => {
      void say(drill.question_pt, { url: drill.question_audio });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [drill]);

  /** Przerwany zestaw też się liczy: te zdania naprawdę zostały powiedziane. */
  function leave() {
    stop();
    const values = Object.values(grades);
    if (values.length > 0 && gained === null) {
      void saveSpoken(roundId.current, {
        good: values.filter((g) => g === "good").length,
        almost: values.filter((g) => g === "almost").length,
        bad: values.filter((g) => g === "bad").length,
      }).then(() => queryClient.invalidateQueries({ queryKey: ["motivation"] }));
    }
    navigate("/mow");
  }

  // Koniec zestawu: wynik idzie na serwer — punkty i odznaka „Na głos”.
  const finished = queue !== null && queue.length > 0 && index >= queue.length;
  useEffect(() => {
    if (!finished || gained !== null) return;
    const values = Object.values(grades);
    void saveSpoken(roundId.current, {
      good: values.filter((g) => g === "good").length,
      almost: values.filter((g) => g === "almost").length,
      bad: values.filter((g) => g === "bad").length,
    }).then((xp) => {
      setGained(xp);
      void queryClient.invalidateQueries({ queryKey: ["motivation"] });
    });
  }, [finished, gained, grades, queryClient]);

  // Klawiatura na komputerze: spacja lub Enter odsłania odpowiedź,
  // 1/2/3 to źle/prawie/dobrze (w kolejności przycisków), R powtarza pytanie.
  useEffect(() => {
    if (!drill) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      // Spacja i Enter na przycisku z fokusem kliknęłyby go drugi raz.
      const onControl = target && ["BUTTON", "A", "INPUT", "TEXTAREA"].includes(target.tagName);
      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        void say(drill.question_pt, { url: drill.question_audio });
        return;
      }
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if (onControl) return;
        event.preventDefault();
        setRevealed(true);
        void say(drill.answer_pt, { url: drill.answer_audio });
        return;
      }
      const grade = revealed ? ({ "1": "bad", "2": "almost", "3": "good" } as const)[event.key as "1" | "2" | "3"] : undefined;
      if (grade) {
        event.preventDefault();
        stop();
        setGrades((current) => ({ ...current, [drill.id]: grade }));
        setIndex((current) => current + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drill, revealed]);

  // Pierwsze otwarcie nagrywa pytania głosem z ustawień — to chwila, ale
  // dzięki niej nic nie zabrzmi głosem telefonu.
  if (query.isLoading || (query.isFetching && !queue)) return <Spinner label="Przygotowuję pytania i nagrania…" />;
  const drills = query.data?.drills ?? [];

  function start(list: SpeakingDrill[]) {
    unlockAudio();
    roundId.current = newId();
    setGrades({});
    setGained(null);
    setIndex(0);
    setQueue(list);
  }


  function reveal() {
    if (!drill) return;
    setRevealed(true);
    void say(drill.answer_pt, { url: drill.answer_audio });
  }

  function grade(value: Grade) {
    if (!drill || !queue) return;
    stop();
    setGrades((current) => ({ ...current, [drill.id]: value }));
    setIndex((current) => current + 1);
  }

  // ── wstęp ──────────────────────────────────────────────────────────────
  if (!queue) {
    return (
      <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-5">
        <BackLink to="/mow">Mów</BackLink>
        <h1 className="display mt-5 text-[36px]">Pytania lektora</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
          Usłyszysz pytanie ze słów, które już znasz. Odpowiedz od razu, <b className="text-ink">na głos i pełnym zdaniem</b>. Potem
          porównasz się ze wzorem.
        </p>
        <dl className="mt-6 grid gap-2.5">
          {[
            ["É uma cadeira?", "Não, não é uma cadeira. É uma mesa."],
            ["Falas português?", "Sim, falo português."],
            ["Onde está a chave?", "A chave está em cima da mesa."],
          ].map(([question, answer]) => (
            <div key={question} className="grid gap-1.5">
              <dt className="pt mr-10 justify-self-start rounded-2xl rounded-bl-md bg-surface px-4 py-2.5 text-[17px]">{question}</dt>
              <dd className="pt ml-10 justify-self-end rounded-2xl rounded-br-md bg-telha px-4 py-2.5 text-[17px] text-white">{answer}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto pb-4 pt-8">
          {drills.length === 0 ? (
            <p className="text-[15px] text-ink-2">
              Najpierw poznaj kilka słówek w zwykłej nauce. Pytania powstają tylko ze słów, które są już w Twoich
              powtórkach.
            </p>
          ) : (
            <Button area="mow" onClick={() => start(drills)}>
              Zacznij {drills.length} {plural(drills.length, "pytanie", "pytania", "pytań")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ── koniec ─────────────────────────────────────────────────────────────
  if (!drill) {
    const values = Object.values(grades);
    const good = values.filter((g) => g === "good").length;
    const almost = values.filter((g) => g === "almost").length;
    const bad = values.filter((g) => g === "bad").length;
    const retry = queue.filter((d) => grades[d.id] && grades[d.id] !== "good");
    return (
      <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-5">
        <SpokenSummary good={good} almost={almost} bad={bad} gained={gained} />
        {retry.length > 0 && (
          <ul className="mt-6 divide-y divide-line rounded-2xl bg-surface px-4">
            {retry.map((d) => (
              <li key={d.id} className="py-3">
                <div className="pt text-[17px]">{d.answer_pt}</div>
                <div className="text-[15px] text-ink-2">{d.answer_pl}</div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto grid gap-2 pb-4 pt-8">
          {retry.length > 0 && <Button area="mow" onClick={() => start(retry)}>Powtórz te {retry.length}</Button>}
          <Button
            area="mow"
            variant={retry.length > 0 ? "ghost" : "primary"}
            disabled={query.isFetching}
            onClick={() => {
              void query.refetch().then((result) => start(result.data?.drills ?? []));
            }}
          >
            {query.isFetching ? "Przygotowuję…" : "Nowy zestaw"}
          </Button>
          <Button variant="quiet" onClick={() => navigate("/mow")}>
            Gotowe
          </Button>
        </div>
      </div>
    );
  }

  // ── pytanie ────────────────────────────────────────────────────────────
  const suggested = check ? verdict(check.score).grade : null;
  return (
    <div className="safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <TopBar
        area="mow"
        value={index / queue.length}
        right={`${index + 1}/${queue.length}`}
        onClose={leave}
      />

      <div className="flex flex-1 flex-col justify-center py-4 text-center">
        <div className="rounded-[28px] bg-telha-soft px-5 py-7">
          <div className="text-[16px] font-medium text-telha-deep">{drill.cue_label}</div>
          <div className="display mt-1 text-[36px]">{drill.cue}</div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => void say(drill.question_pt, { url: drill.question_audio })}
              className="inline-flex items-center gap-2 rounded-xl bg-surface px-3.5 py-2 text-[15px] font-medium"
            >
              <SpeakerIcon /> Powtórz pytanie
            </button>
            <button
              type="button"
              onClick={() => setShowQuestion((v) => !v)}
              aria-expanded={showQuestion}
              className="rounded-xl bg-surface px-3.5 py-2 text-[15px] font-medium"
            >
              {showQuestion ? "Ukryj tekst" : "Pokaż tekst"}
            </button>
          </div>
          {showQuestion && (
            <div className="mt-4">
              <div className="pt text-[21px]">{drill.question_pt}</div>
              <div className="text-[15px] text-ink-2">{drill.question_pl}</div>
            </div>
          )}
        </div>

        {revealed && (
          <div className="mt-6">
            {check ? (
              <>
                <div className="display text-[24px]">{verdict(check.score).title}</div>
                <SpokenSentence text={drill.answer_pt} check={check} className="mt-2 block text-[24px] leading-relaxed" />
              </>
            ) : (
              <>
                <div className="text-[15px] text-ink-2">{speech.result ? "Nie udało się sprawdzić nagrania. Porównaj na słuch:" : "Wzorcowa odpowiedź"}</div>
                <div className="pt mt-1 text-[24px] leading-snug">{drill.answer_pt}</div>
              </>
            )}
            <div className="mt-1 text-[16px] text-ink-2">{drill.answer_pl}</div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void say(drill.answer_pt, { url: drill.answer_audio })}
                className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-2 text-[15px] font-medium"
              >
                <SpeakerIcon /> Lektor
              </button>
              {speech.result && <PlayOwn recording={speech.result.recording} />}
            </div>
          </div>
        )}
      </div>

      <div className="pb-4 pt-2">
        {revealed ? (
          <>
            <p className="mb-2.5 text-center text-[15px] text-ink-2">Jak poszło?</p>
            <div className="grid grid-cols-3 gap-2">
              <GradeButton onClick={() => grade("bad")} tone="bad" shortcut="1" suggested={suggested === "bad"}>
                Źle
              </GradeButton>
              <GradeButton onClick={() => grade("almost")} tone="almost" shortcut="2" suggested={suggested === "almost"}>
                Prawie
              </GradeButton>
              <GradeButton onClick={() => grade("good")} tone="good" shortcut="3" suggested={suggested === "good"}>
                Dobrze
              </GradeButton>
            </div>
          </>
        ) : (
          <>
            {speech.supported && <MicButton speech={speech} />}
            <Button variant={speech.supported ? "quiet" : "primary"} area="mow" className="mt-1" onClick={reveal}>
              {speech.supported ? "Pokaż odpowiedź bez nagrywania" : "Pokaż odpowiedź"}
              <Kbd>spacja</Kbd>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Wynik na serwer; bez zasięgu przepada po cichu, bo samo ćwiczenie już było. */
export function saveSpoken(id: string, counts: { good: number; almost: number; bad: number }): Promise<number> {
  return api
    .post<{ xp_gained: number }>("/api/speaking/rounds", { id, ...counts })
    .then((result) => result.xp_gained)
    .catch(() => 0);
}

/** Wynik zestawu — wspólny dla pytań i powtarzania. */
export function SpokenSummary({ good, almost, bad, gained }: { good: number; almost: number; bad: number; gained: number | null }) {
  return (
    <>
      <div className="rounded-[28px] bg-telha px-6 py-8 text-center text-white">
        <h1 className="display text-[38px]">{bad === 0 ? "Muito bem!" : "Força!"}</h1>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <Count value={good} label="dobrze" />
          <Count value={almost} label="prawie" />
          <Count value={bad} label="źle" />
        </div>
      </div>
      {gained !== null && gained > 0 && (
        <p className="animate-pop mt-4 text-center text-[16px] font-semibold text-good tnum">
          +{gained} {points(gained)}
        </p>
      )}
    </>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="display text-[34px] leading-none tnum">{value}</div>
      <div className="mt-1.5 text-[15px]">{label}</div>
    </div>
  );
}

function GradeButton({
  children,
  onClick,
  tone,
  shortcut,
  suggested,
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone: "good" | "almost" | "bad";
  shortcut: string;
  /** Ocena podpowiadana przez sprawdzenie nagrania. */
  suggested?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-2xl py-[15px] text-[16px] font-semibold transition active:opacity-80",
        tone === "good" && "bg-good text-white",
        tone === "almost" && "bg-ocre text-ink",
        tone === "bad" && "bg-bad text-white",
        suggested && "ring-4 ring-ink ring-offset-2 ring-offset-ground",
      )}
    >
      {children}
      <Kbd className="border-current/40 text-current">{shortcut}</Kbd>
    </button>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}
