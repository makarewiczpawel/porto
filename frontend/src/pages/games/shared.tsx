/** Wspólna oprawa gier: słowa do rundy, rama ekranu, wynik i punkty. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";

import { api } from "@/api/client";
import { stop } from "@/api/speech";
import type { GameId, GameRoundResult, GameWord, GameWords } from "@/api/types";
import { points } from "@/components/motivation";
import { Button, EmptyState, ErrorNote, Spinner, TopBar, newId, plural } from "@/components/ui";

export interface Outcome {
  score: number;
  correct: number;
  wrong: number;
  /** Słowa, które sprawiły kłopot — do pokazania po rundzie. */
  missed: GameWord[];
}

/** Znaczenie do pokazania na małym kafelku: pierwsze z listy, bez dopisków. */
export function shortMeaning(word: GameWord): string {
  const first = word.pl.split(/[,;]/)[0].trim();
  const bare = first.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  return bare || first;
}

export function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Odliczanie w sekundach; woła `onEnd` raz. */
export function useCountdown(seconds: number, onEnd: () => void) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const until = performance.now() + seconds * 1000;
    const timer = window.setInterval(() => {
      const rest = Math.max(0, (until - performance.now()) / 1000);
      setLeft(rest);
      if (rest === 0) {
        window.clearInterval(timer);
        end.current();
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [seconds]);
  return left;
}

/**
 * Jedna gra od wczytania słów do wyniku. Sama gra dostaje słowa i oddaje wynik;
 * reszta (punkty, rekord, „jeszcze raz”) dzieje się tutaj.
 */
export function GameShell({
  game,
  count,
  filter,
  minimum = 6,
  children,
}: {
  game: GameId;
  count: number;
  filter?: (word: GameWord) => boolean;
  minimum?: number;
  children: (words: GameWord[], finish: (outcome: Outcome) => void, close: () => void) => ReactNode;
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const hard = params.get("slowa") === "trudne";
  const hub = hard ? "/gry?slowa=trudne" : "/gry";
  const queryClient = useQueryClient();
  const [round, setRound] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [saved, setSaved] = useState<GameRoundResult | null>(null);
  const [failed, setFailed] = useState(false);
  const roundId = useRef(newId());

  const query = useQuery({
    queryKey: ["game-words", game, round, hard],
    queryFn: () => api.get<GameWords>(`/api/games/words?count=${count}${hard ? "&focus=hard" : ""}`),
    staleTime: Infinity,
    gcTime: 0,
  });

  useEffect(() => () => stop(), []);

  const close = useCallback(() => {
    stop();
    navigate(hub);
  }, [navigate, hub]);

  const finished = useRef(false);
  const finish = useCallback(
    (result: Outcome) => {
      if (finished.current) return;
      finished.current = true;
      setOutcome(result);
      api
        .post<GameRoundResult>("/api/games/rounds", {
          id: roundId.current,
          game,
          score: Math.round(result.score),
          correct: result.correct,
          wrong: result.wrong,
        })
        .then((response) => {
          setSaved(response);
          for (const key of ["motivation", "games-summary", "race", "queue-summary", "overview", "heatmap"]) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
        })
        .catch(() => setFailed(true));
    },
    [game, queryClient],
  );

  // Ta sama tablica przez całą rundę — gry losują z niej układ planszy.
  const suits = useRef(filter);
  const words = useMemo(() => (query.data?.words ?? []).filter(suits.current ?? (() => true)), [query.data]);

  if (query.isLoading) return <Spinner label="Tasuję słowa…" />;
  if (query.isError) {
    return (
      <div className="safe-top-lg grid gap-4 px-5">
        <ErrorNote>Nie udało się pobrać słów. Gry potrzebują połączenia z internetem.</ErrorNote>
        <Button area="gry" onClick={() => void query.refetch()}>
          Spróbuj ponownie
        </Button>
        <Button variant="quiet" onClick={close}>
          Wróć do gier
        </Button>
      </div>
    );
  }

  if (words.length < minimum) {
    return (
      <div className="safe-top-lg px-5">
        <EmptyState
          title={hard ? "Za mało trudnych słów na tę grę" : "Za mało słów na tę grę"}
          hint={hard ? "To dobra wiadomość. Zagraj wszystkimi słowami albo wybierz inną grę." : "Poznaj kilka nowych słów w zwykłej nauce i wróć tutaj."}
          action={{ label: "Wróć do gier", to: "/gry" }}
        />
      </div>
    );
  }

  if (!outcome) return <div key={round} className="contents">{children(words, finish, close)}</div>;

  const again = () => {
    roundId.current = newId();
    finished.current = false;
    setOutcome(null);
    setSaved(null);
    setFailed(false);
    setRound((n) => n + 1);
  };
  const total = outcome.correct + outcome.wrong;
  return (
    <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-5">
      <div className="mt-2 rounded-[28px] bg-ocre px-6 py-8 text-center">
        <h1 className="display text-[30px]">
          {saved?.record ? "Nowy rekord!" : outcome.correct > outcome.wrong * 3 ? "Boa!" : "Runda skończona"}
        </h1>
        <div className="display animate-pop mt-3 text-[76px] leading-none tnum">{Math.round(outcome.score)}</div>
        <p className="mt-2 text-[16px] font-medium">
          {outcome.correct} z {total} {plural(total, "odpowiedzi", "odpowiedzi", "odpowiedzi")} dobrze
          {saved && !saved.record && saved.best > outcome.score && `, rekord to ${saved.best}`}
        </p>
      </div>
      {saved && saved.xp_gained > 0 && (
        <p className="mt-4 text-center text-[16px] font-semibold text-good tnum">
          +{saved.xp_gained} {points(saved.xp_gained)}
        </p>
      )}
      {saved?.km && saved.goal !== undefined && (
        <dl className="mt-4 grid gap-2 rounded-2xl bg-surface px-5 py-4 text-[16px]">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-2">Regaty</dt>
            <dd className="text-right font-semibold tnum">
              {saved.km.gained > 0 ? `+${saved.km.gained} km` : saved.km.today >= saved.km.max ? "dzisiejszy limit z gier" : "jeszcze bez kilometra"}
              <span className="font-normal text-ink-2">{`, dziś z gier ${saved.km.today} z ${saved.km.max}`}</span>
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-ink-2">Cel dnia</dt>
            <dd className="text-right font-semibold tnum">
              {saved.goal_met ? "zrobiony, dzień zaliczony" : `${saved.done_today ?? 0} z ${saved.goal}`}
            </dd>
          </div>
        </dl>
      )}
      {failed && <p className="mt-4 text-center text-[14px] text-ink-2">Brak połączenia, więc ta runda nie liczy się do punktów, celu dnia ani regat.</p>}
      {outcome.missed.length > 0 && (
        <div className="mt-6">
          <h2 className="text-[16px] font-semibold">Do zapamiętania</h2>
          <ul className="mt-2 divide-y divide-line rounded-2xl bg-surface px-4">
            {outcome.missed.slice(0, 6).map((word) => (
              <li key={word.id} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="pt text-[17px]">{word.display_pt}</span>
                <span className="text-right text-[15px] text-ink-2">{shortMeaning(word)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto grid gap-2 pb-4 pt-8">
        <Button area="gry" onClick={again}>
          Jeszcze raz
        </Button>
        <Button variant="ghost" onClick={close}>
          Inna gra
        </Button>
      </div>
    </div>
  );
}

/** Ekran w trakcie gry: pasek u góry, liczba punktów, plansza. */
export function Board({
  close,
  value,
  right,
  score,
  combo = 0,
  prompt,
  children,
  footer,
}: {
  close: () => void;
  value: number;
  right: ReactNode;
  score: number;
  combo?: number;
  prompt?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <TopBar onClose={close} value={value} area="gry" right={right} closeLabel="Zakończ grę" />
      <div className="flex min-h-[2.5rem] items-baseline justify-between gap-3">
        <span className="text-[15px] font-medium text-ink-2">{prompt}</span>
        <span className="flex items-baseline gap-2">
          {combo >= 3 && (
            <span key={combo} className="animate-pop rounded-lg bg-ocre px-2 py-0.5 text-[14px] font-bold tnum">
              seria {combo}
            </span>
          )}
          <span className="display text-[28px] tnum">{Math.round(score)}</span>
        </span>
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
      {footer && <div className="pb-3 pt-4">{footer}</div>}
    </div>
  );
}

/** Punkty za trafienie rosną z serią, do pięciokrotności. */
export const comboPoints = (combo: number) => 10 * Math.min(1 + Math.floor(combo / 3), 5);

/** Zbiera pomyłki bez powtórzeń. */
export function useMissed() {
  const ref = useRef<GameWord[]>([]);
  const add = useCallback((word: GameWord) => {
    if (!ref.current.some((entry) => entry.id === word.id)) ref.current.push(word);
  }, []);
  return { list: ref, add };
}
