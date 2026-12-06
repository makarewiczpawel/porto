/**
 * „Mów na głos” — ćwiczenie w stylu metody Callana.
 *
 * Aplikacja zadaje pytanie głosem, uczeń odpowiada na głos pełnym zdaniem,
 * potem słyszy wzorcową odpowiedź i jednym dotknięciem ocenia, jak poszło.
 * Pytanie podsuwa słowa do odpowiedzi — chodzi o tempo i całe zdanie, nie
 * o przypominanie sobie słówka. Ocena nie trafia do harmonogramu fiszek,
 * ale wynik zestawu daje punkty i liczy się do odznaki „Na głos”.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";

import { api } from "@/api/client";
import { say, stop, unlockAudio } from "@/api/speech";
import type { SpeakingDrill, SpeakingSet } from "@/api/types";
import { points } from "@/components/motivation";
import { Button, Kbd, Spinner, cx, plural } from "@/components/ui";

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

  // Koniec zestawu: wynik idzie na serwer — punkty i odznaka „Na głos”.
  const finished = queue !== null && queue.length > 0 && index >= queue.length;
  useEffect(() => {
    if (!finished || gained !== null) return;
    const values = Object.values(grades);
    const body = {
      id: roundId.current,
      good: values.filter((g) => g === "good").length,
      almost: values.filter((g) => g === "almost").length,
      bad: values.filter((g) => g === "bad").length,
    };
    api
      .post<{ xp_gained: number }>("/api/speaking/rounds", body)
      .then((result) => {
        setGained(result.xp_gained);
        void queryClient.invalidateQueries({ queryKey: ["motivation"] });
      })
      // Bez zasięgu zestaw po prostu nie liczy się do punktów — ćwiczenie było.
      .catch(() => setGained(0));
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
        <Link to="/" className="inline-flex items-center gap-1.5 text-[15px] text-ink-2">
          <span aria-hidden="true">←</span> Dziś
        </Link>
        <div className="mt-8">
          <h1 className="display text-[44px]">Mów na głos</h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-2">
            Pytania jak u lektora w metodzie Callana, ułożone ze słów, które już znasz.
          </p>
          <ol className="mt-6 grid gap-4 border-t border-line pt-6 text-[15px]">
            <Step n={1}>Posłuchaj pytania po portugalsku.</Step>
            <Step n={2}>
              Odpowiedz <b>na głos, pełnym zdaniem</b>, szybko — tak jak w pytaniu, tylko o sobie.
            </Step>
            <Step n={3}>Odsłoń wzorcową odpowiedź, posłuchaj i oceń się jednym dotknięciem.</Step>
          </ol>
          <ul className="mt-6 grid gap-1.5 text-[14px] text-ink-3">
            <li>„É uma cadeira?” — „Não, não é uma cadeira. É uma mesa.”</li>
            <li>„Falas português?” — „Sim, falo português.”</li>
            <li>„Onde está a chave?” — „A chave está em cima da mesa.”</li>
            <li>„Tens um carro?” — „Não, não tenho carro.”</li>
          </ul>
        </div>
        <div className="mt-auto pb-4 pt-8">
          {drills.length === 0 ? (
            <p className="text-[15px] text-ink-2">
              Najpierw poznaj kilka słówek w zwykłej nauce — pytania powstają tylko ze słów, które są
              już w Twoich powtórkach.
            </p>
          ) : (
            <Button onClick={() => start(drills)}>
              Zaczynamy · {drills.length} {plural(drills.length, "pytanie", "pytania", "pytań")}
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
        <h1 className="display mt-6 text-[44px]">{bad === 0 ? "Muito bem!" : "Força!"}</h1>
        {gained !== null && gained > 0 && (
          <div className="mt-3 text-[15px] text-ink-2">
            <span className="animate-pop inline-block text-[22px] font-light tracking-[-0.02em] text-ink tnum">
              +{gained}
            </span>{" "}
            {points(gained)} za ten zestaw
          </div>
        )}
        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5">
          <Count value={good} label="dobrze" tone="text-good" />
          <Count value={almost} label="prawie" tone="" />
          <Count value={bad} label="źle" tone="text-bad" />
        </div>
        {retry.length > 0 && (
          <ul className="mt-8 border-t border-line">
            {retry.map((d) => (
              <li key={d.id} className="border-b border-line py-3">
                <div className="pt text-[17px]">{d.answer_pt}</div>
                <div className="text-[13.5px] text-ink-3">{d.answer_pl}</div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto grid gap-2 pb-4 pt-8">
          {retry.length > 0 && <Button onClick={() => start(retry)}>Powtórz te {retry.length}</Button>}
          <Button
            variant={retry.length > 0 ? "ghost" : "primary"}
            disabled={query.isFetching}
            onClick={() => {
              void query.refetch().then((result) => start(result.data?.drills ?? []));
            }}
          >
            {query.isFetching ? "Przygotowuję…" : "Nowy zestaw"}
          </Button>
          <Button variant="quiet" onClick={() => navigate("/")}>
            Gotowe
          </Button>
        </div>
      </div>
    );
  }

  // ── pytanie ────────────────────────────────────────────────────────────
  const progress = (index / queue.length) * 100;
  return (
    <div className="safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <div className="flex items-center gap-3 pb-2">
        <button
          type="button"
          onClick={() => {
            stop();
            navigate("/");
          }}
          aria-label="Zakończ"
          className="text-xl leading-none text-ink-3 hover:text-ink"
        >
          ✕
        </button>
        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-ink transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-[13px] text-ink-3 tnum">
          {index + 1}/{queue.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-center text-center">
        <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-ink-3">{drill.cue_label}</div>
        <div className="mt-2 text-[40px] font-medium leading-tight tracking-[-0.02em]">{drill.cue}</div>

        <div className="mt-8 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => void say(drill.question_pt, { url: drill.question_audio })}
            className="inline-flex items-center gap-2 rounded-full border border-line-strong px-4 py-2 text-[14px] text-ink-2"
          >
            <SpeakerIcon /> Pytanie jeszcze raz
          </button>
          <button
            type="button"
            onClick={() => setShowQuestion((v) => !v)}
            className="rounded-full border border-line-strong px-4 py-2 text-[14px] text-ink-2"
          >
            {showQuestion ? "Ukryj" : "Pokaż"} pytanie
          </button>
        </div>
        {showQuestion && (
          <div className="mt-4">
            <div className="pt text-[22px]">{drill.question_pt}</div>
            <div className="text-[14px] text-ink-3">{drill.question_pl}</div>
          </div>
        )}

        {revealed && (
          <div className="mt-8 border-t border-line pt-6">
            <div className="text-[13px] text-ink-3">Wzorcowa odpowiedź</div>
            <button
              type="button"
              onClick={() => void say(drill.answer_pt, { url: drill.answer_audio })}
              className="pt mt-1 text-[24px] leading-snug"
            >
              {drill.answer_pt}
            </button>
            <div className="mt-1 text-[15px] text-ink-2">{drill.answer_pl}</div>
          </div>
        )}
      </div>

      <div className="pb-4 pt-4">
        {revealed ? (
          <div className="grid grid-cols-3 gap-2">
            <GradeButton onClick={() => grade("bad")} tone="bad" shortcut="1">
              Źle
            </GradeButton>
            <GradeButton onClick={() => grade("almost")} tone="almost" shortcut="2">
              Prawie
            </GradeButton>
            <GradeButton onClick={() => grade("good")} tone="good" shortcut="3">
              Dobrze
            </GradeButton>
          </div>
        ) : (
          <>
            <p className="mb-3 text-center text-[14px] text-ink-3">Odpowiedz na głos, potem sprawdź.</p>
            <Button onClick={reveal}>
              Pokaż odpowiedź
              <Kbd className="border-accent-ink/40 text-accent-ink/70">spacja</Kbd>
            </Button>
            <p className="mt-3 hidden text-center text-[13px] text-ink-3 lg:block">
              <Kbd className="mr-1 align-middle">R</Kbd> powtarza pytanie
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="text-[15px] text-ink-3 tnum">{n}</span>
      <span className="text-ink-2">{children}</span>
    </li>
  );
}

function Count({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div>
      <div className={cx("text-[26px] font-light tracking-[-0.03em] tnum", tone)}>{value}</div>
      <div className="text-[13px] text-ink-3">{label}</div>
    </div>
  );
}

function GradeButton({
  children,
  onClick,
  tone,
  shortcut,
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone: "good" | "almost" | "bad";
  shortcut: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full border py-[14px] text-[15px] font-medium transition active:opacity-80",
        tone === "good" && "border-good bg-good text-surface",
        tone === "almost" && "border-line-strong text-ink",
        tone === "bad" && "border-bad-line text-bad",
      )}
    >
      {children}
      <Kbd className={tone === "good" ? "border-surface/40 text-surface/80" : ""}>{shortcut}</Kbd>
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

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Starsze przeglądarki: losowy UUID v4 ręcznie.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
