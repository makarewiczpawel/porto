import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";

import type { Badge, SessionSummary } from "@/api/types";
import {
  BadgeMedal,
  FlameIcon,
  LevelMedal,
  XpBar,
  points,
  takeUnlocks,
  useMotivation,
} from "@/components/motivation";
import { Button, Card, Label, plural } from "@/components/ui";
import { useSession } from "@/store/session";

export function SummaryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reset = useSession((s) => s.reset);
  const summary = location.state as SessionSummary | null;

  useEffect(() => {
    // Przy wyniku policzonym offline stan sesji MUSI zostać: w kolejce leżą
    // nieprzesłane odpowiedzi, a `reset()` skasowałby je razem z sesją.
    // Posprząta `sync()`, gdy połączenie wróci.
    if (!summary?.offline) reset();
    queryClient.invalidateQueries({ queryKey: ["queue-summary"] });
    queryClient.invalidateQueries({ queryKey: ["active-session"] });
    queryClient.invalidateQueries({ queryKey: ["decks"] });
    queryClient.invalidateQueries({ queryKey: ["motivation"] });
  }, [reset, queryClient, summary?.offline]);

  useEffect(() => {
    if (!summary) navigate("/", { replace: true });
  }, [summary, navigate]);

  if (!summary) return null;

  const minutes = Math.floor(summary.seconds / 60);
  const seconds = summary.seconds % 60;

  return (
    // Kolumna na całą wysokość: podsumowanie bywa krótkie, a wtedy treść
    // wisiała w górnej połowie ekranu nad pustką. Przycisk siada na dole, tam
    // gdzie i tak jest kciuk.
    <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-4">
      <div className="grid justify-items-center gap-1 text-center">
        <div className="text-[12px] font-bold uppercase tracking-[0.14em] text-ink-3">
          {summary.accuracy >= 90 ? "Excelente!" : summary.accuracy >= 70 ? "Muito bem!" : "Força!"}
        </div>
        <div className="text-[64px] font-extrabold leading-none tracking-[-0.04em] tnum">
          {Math.round(summary.accuracy)}%
        </div>
        <p className="text-sm text-ink-2">
          Sesja skończona · {summary.completed_count}{" "}
          {plural(summary.completed_count, "karta", "karty", "kart")}
          {summary.offline ? "" : ` w ${minutes}:${String(seconds).padStart(2, "0")}`}
        </p>
        {summary.offline && (
          <div className="mt-3 rounded-xl border border-warm/40 bg-warm-soft px-3 py-2 text-[12.5px] text-ink-2">
            Bez połączenia — wynik policzony na urządzeniu. Odpowiedzi dolecą do serwera same,
            gdy wróci sieć; seria i statystyki dnia zaktualizują się wtedy.
          </div>
        )}
        {!summary.offline && summary.streak > 0 && (
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-warm-soft px-2.5 py-1 text-[12.5px] font-bold text-warm">
            <FlameIcon className="h-3.5 w-3.5" />
            {summary.streak} {plural(summary.streak, "dzień", "dni", "dni")} z rzędu
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-3">
        {!summary.offline && <Earned gained={summary.xp_gained ?? 0} />}

        <div className="grid grid-cols-3 gap-2">
          <Tile value={summary.correct_count} label="poprawnych" tone="text-good" />
          <Tile value={summary.completed_count - summary.correct_count} label="pomyłek" tone="text-bad" />
          <Tile value={summary.new_count} label="nowych słów" tone="text-accent" />
        </div>

        {/* Cel dzienny i kolejka to liczby serwera — offline byłyby zerami
            udającymi wynik. */}
        {!summary.offline && (
        <Card className={summary.goal_met ? "border-good-line bg-good-soft" : "border-line bg-surface-2"}>
          <p className="text-[13.5px]">
            {summary.goal_met ? (
              <>Cel dzienny osiągnięty ({summary.done_today}/{summary.goal}).</>
            ) : (
              <>
                Do celu dziennego zostało <b>{Math.max(summary.goal - summary.done_today, 0)}</b> kart.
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
            <div className="grid gap-2">
              {summary.mistakes.map((mistake, index) => (
                <Card key={`${mistake.item_id}-${index}`} className="py-3">
                  {/* Poprawna odpowiedź pod hasłem, zwykłym tekstem. Wcześniej
                      siedziała w czerwonej plakietce po prawej — a czerwień w
                      całej aplikacji znaczy „błąd", więc dokładnie to, czego
                      trzeba się nauczyć, wyglądało na rzecz do odrzucenia. */}
                  <div className="pt text-[17px] leading-snug">{mistake.pt}</div>
                  <div className="mt-0.5 text-[13.5px] text-ink-2">{mistake.pl}</div>
                  {mistake.user_answer && (
                    <div className="mt-1.5 text-[12px] text-ink-3">
                      twoja odpowiedź:{" "}
                      <span className="text-bad line-through decoration-bad/50">
                        {mistake.user_answer}
                      </span>
                    </div>
                  )}
                </Card>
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
    <section className="rounded-3xl border border-gold-line bg-gold-soft p-4" aria-label="Zdobyte punkty">
      <div className="flex items-center gap-3">
        {xp && <LevelMedal level={xp.level} />}
        <div className="min-w-0 flex-1">
          <div className="text-[28px] font-extrabold leading-none text-gold tnum animate-pop">+{gained}</div>
          <div className="text-[12.5px] text-ink-2">
            {points(gained)} za tę sesję{xp ? ` · poziom ${xp.level}, ${xp.title}` : ""}
          </div>
        </div>
      </div>
      {xp && (
        <div className="mt-3">
          <XpBar xp={xp} />
        </div>
      )}
      {unlocks && (unlocks.levelUp || unlocks.badges.length > 0) && (
        <div className="mt-3 grid gap-2 border-t border-gold-line pt-3">
          {unlocks.levelUp && xp && (
            <div className="animate-pop flex items-center gap-3">
              <span className="text-[14px] font-bold">Nowy poziom!</span>
              <span className="text-[13px] text-ink-2">
                Poziom {xp.level} — <span className="pt">{xp.title}</span>
              </span>
            </div>
          )}
          {unlocks.badges.map((badge) => (
            <div key={badge.id} className="animate-pop flex items-center gap-3">
              <BadgeMedal badge={badge} size={40} />
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold">Nowa odznaka</div>
                <div className="text-[14.5px] font-bold leading-tight">„{badge.title}”</div>
                <div className="text-[12px] text-ink-3">
                  {badge.name}: {badge.value} {badge.unit}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Tile({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2 px-2 py-3 text-center">
      <div className={`text-[22px] font-extrabold tnum ${tone}`}>{value}</div>
      <div className="text-[11.5px] text-ink-3">{label}</div>
    </div>
  );
}
