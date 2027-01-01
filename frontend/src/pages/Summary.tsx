import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";

import type { Badge, Race, SessionSummary } from "@/api/types";
import { BadgeMedal, XpBar, points, takeUnlocks, useMotivation } from "@/components/motivation";
import { RaceResult } from "@/components/race";
import { Ribeira, skyFor } from "@/components/scene/Ribeira";
import { Button, Card, Label, plural } from "@/components/ui";
import { useSession } from "@/store/session";

export function SummaryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reset = useSession((s) => s.reset);
  const summary = location.state as SessionSummary | null;

  // Regaty sprzed sesji, zanim odświeżenie je nadpisze — z nich wiadomo, kogo się właśnie minęło.
  const [raceBefore] = useState(() => queryClient.getQueryData<Race>(["race"]));

  useEffect(() => {
    // Przy wyniku policzonym offline stan sesji MUSI zostać: w kolejce leżą
    // nieprzesłane odpowiedzi, a `reset()` skasowałby je razem z sesją.
    // Posprząta `sync()`, gdy połączenie wróci.
    if (!summary?.offline) reset();
    queryClient.invalidateQueries({ queryKey: ["queue-summary"] });
    queryClient.invalidateQueries({ queryKey: ["active-session"] });
    queryClient.invalidateQueries({ queryKey: ["decks"] });
    queryClient.invalidateQueries({ queryKey: ["motivation"] });
    queryClient.invalidateQueries({ queryKey: ["race"] });
  }, [reset, queryClient, summary?.offline]);

  useEffect(() => {
    if (!summary) navigate("/", { replace: true });
  }, [summary, navigate]);

  const motivation = useMotivation();
  const level = motivation.data?.xp.level ?? 1;
  const sky = skyFor(new Date().getHours());

  if (!summary) return null;

  const minutes = Math.floor(summary.seconds / 60);
  const seconds = summary.seconds % 60;

  return (
    // Kolumna na całą wysokość: podsumowanie bywa krótkie, a wtedy treść
    // wisiała w górnej połowie ekranu nad pustką. Przycisk siada na dole, tam
    // gdzie i tak jest kciuk.
    <div className="safe-bottom flex min-h-dvh flex-col bg-ground px-5">
      {/* To samo nabrzeże co na „Dziś”: nowe okna zapalają się na oczach. */}
      <div
        className="safe-top-lg -mx-5 overflow-hidden lg:mx-0 lg:mt-6 lg:rounded-[28px]"
        style={{ background: `linear-gradient(${sky.from}, ${sky.to} 60%)` }}
      >
        <div className="px-5 text-center">
          <div className="display text-[38px]">
            {summary.accuracy >= 90 ? "Excelente!" : summary.accuracy >= 70 ? "Muito bem!" : "Força!"}
          </div>
          <p className="mt-1 text-[16px] text-ink-2">
            {summary.completed_count} {plural(summary.completed_count, "karta", "karty", "kart")}
            {summary.offline ? "" : ` w ${minutes}:${String(seconds).padStart(2, "0")}`}
          </p>
        </div>
        <Ribeira ratio={summary.offline ? summary.accuracy / 100 : summary.done_today / Math.max(summary.goal, 1)} level={level} />
        <div className="grid grid-cols-3 gap-3 bg-rio px-5 pb-6 pt-3 text-center text-white">
          <Tile value={`${Math.round(summary.accuracy)}%`} label="dobrze" />
          <Tile value={String(summary.new_count)} label={plural(summary.new_count, "nowe słowo", "nowe słowa", "nowych słów")} />
          <Tile value={summary.offline ? "–" : String(summary.streak)} label={summary.offline ? "seria" : `${plural(summary.streak, "dzień", "dni", "dni")} z rzędu`} />
        </div>
      </div>
      {summary.offline && (
        <div className="mt-4 rounded-2xl bg-warm-soft px-4 py-3 text-[15px]">
          Bez połączenia, więc wynik jest policzony na urządzeniu. Odpowiedzi dolecą same, gdy wróci sieć; seria i
          statystyki dnia zaktualizują się wtedy.
        </div>
      )}

      <div className="mt-5 grid gap-4">
        {!summary.offline && <Earned gained={summary.xp_gained ?? 0} />}
        {!summary.offline && <RaceResult before={raceBefore} />}

        {/* Cel dzienny i kolejka to liczby serwera — offline byłyby zerami
            udającymi wynik. */}
        {!summary.offline && (
        <Card>
          <p className="text-[16px]">
            {summary.goal_met ? (
              <>Cel dzienny osiągnięty ({summary.done_today}/{summary.goal}).</>
            ) : (
              <>
                Do celu dziennego zostało <b>{Math.max(summary.goal - summary.done_today, 0)}</b> kart albo trafień w grach.
              </>
            )}{" "}
            {summary.next_due_count > 0 ? (
              <>
                Czeka jeszcze <b>{summary.next_due_count}</b>{" "}
                {plural(summary.next_due_count, "powtórka", "powtórki", "powtórek")}.
              </>
            ) : (
              <>Kolejka na teraz pusta.</>
            )}
          </p>
        </Card>
        )}

        {summary.mistakes.length > 0 && (
          <div className="mt-1">
            <Label className="mb-2">Do powtórzenia</Label>
            <div className="divide-y divide-line rounded-2xl bg-surface px-4">
              {summary.mistakes.map((mistake, index) => (
                <div key={`${mistake.item_id}-${index}`} className="py-3">
                  {/* Poprawna odpowiedź pod hasłem, zwykłym tekstem. Wcześniej
                      siedziała w czerwonej plakietce po prawej — a czerwień w
                      całej aplikacji znaczy „błąd", więc dokładnie to, czego
                      trzeba się nauczyć, wyglądało na rzecz do odrzucenia. */}
                  <div className="pt text-[20px] leading-snug">{mistake.pt}</div>
                  <div className="mt-0.5 text-[15px] text-ink-2">{mistake.pl}</div>
                  {mistake.user_answer && (
                    <div className="mt-1 text-[14px] text-ink-2">
                      twoja odpowiedź:{" "}
                      <span className="text-bad line-through decoration-bad/50">
                        {mistake.user_answer}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Przycisk zamykający dzień — przyklejony do dołu, żeby ekran kończył
          się tam, gdzie kończy się telefon. */}
      <div className="mt-auto pb-4 pt-6">
        <Button onClick={() => navigate("/")}>Gotowe na dziś</Button>
      </div>
    </div>
  );
}

/**
 * Punkty za sesję, pasek poziomu i to, co właśnie się odblokowało.
 *
 * „Co nowego” liczone jest raz — przy pierwszym wczytaniu stanu po sesji —
 * i zapamiętane na czas życia ekranu, żeby odświeżenie zapytania nie zjadło
 * gratulacji w połowie animacji.
 */
function Earned({ gained }: { gained: number }) {
  const motivation = useMotivation();
  const [unlocks, setUnlocks] = useState<{ levelUp: boolean; badges: Badge[] } | null>(null);
  // W pamięci podręcznej może leżeć stan sprzed sesji (z ekranu „Dziś”).
  // Porównujemy dopiero dane pobrane po wejściu tutaj — inaczej nowa odznaka
  // zostałaby zapisana jako „już widziana”, zanim ktokolwiek ją zobaczy.
  const [mountedAt] = useState(() => Date.now());

  useEffect(() => {
    if (motivation.data && motivation.dataUpdatedAt >= mountedAt && unlocks === null) {
      setUnlocks(takeUnlocks(motivation.data));
    }
  }, [motivation.data, motivation.dataUpdatedAt, mountedAt, unlocks]);

  const xp = motivation.data?.xp;
  return (
    <section className="rounded-2xl bg-surface p-5" aria-label="Zdobyte punkty">
      <div className="flex items-baseline justify-between gap-3">
        <div className="display animate-pop text-[34px] leading-none text-good tnum">+{gained}</div>
        <div className="text-[15px] text-ink-2">{points(gained)} za tę sesję</div>
      </div>
      {xp && (
        <div className="mt-4">
          <div className="mb-2 text-[14px] text-ink-2">
            Poziom {xp.level}, <span className="font-semibold text-ink">{xp.title}</span>
          </div>
          <XpBar xp={xp} />
        </div>
      )}
      {unlocks && (unlocks.levelUp || unlocks.badges.length > 0) && (
        <ul className="mt-5 grid gap-4 border-t border-line pt-5">
          {unlocks.levelUp && xp && (
            <li className="animate-pop">
              <div className="text-[15px] text-ink-2">Nowy poziom</div>
              <div className="display text-[28px]">{xp.title}</div>
            </li>
          )}
          {unlocks.badges.map((badge) => (
            <li key={badge.id} className="animate-pop flex items-center gap-4">
              <BadgeMedal badge={badge} size={52} />
              <div className="min-w-0">
                <div className="text-[15px] text-ink-2">Nowa odznaka: {badge.name}</div>
                <div className="text-[16px] font-medium leading-snug">„{badge.title}”</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="display text-[30px] leading-none tnum">{value}</div>
      <div className="mt-1.5 text-[14.5px] text-white/90">{label}</div>
    </div>
  );
}
