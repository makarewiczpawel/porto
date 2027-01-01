import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import type { CatchUp, QueueSummary, StudySession } from "@/api/types";
import { BookGlyph, Door, GamesGlyph, MicGlyph } from "@/components/Door";
import { FlameIcon, NextGoal, WeekStrip, XpBar, useMotivation } from "@/components/motivation";
import { RaceCard } from "@/components/race";
import { ReminderOffer } from "@/components/Reminder";
import { Ribeira, skyFor } from "@/components/scene/Ribeira";
import { Bar, Button, Card, ErrorNote, Label, Spinner, plural } from "@/components/ui";
import { useAuth } from "@/store/auth";
import { useSession } from "@/store/session";

function greeting(name: string) {
  const hour = new Date().getHours();
  if (hour < 12) return `Bom\u00a0dia, ${name}`;
  if (hour < 19) return `Boa\u00a0tarde, ${name}`;
  return `Boa\u00a0noite, ${name}`;
}

export function TodayPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const begin = useSession((s) => s.begin);
  const unsent = useSession((s) => s.queue.length);
  const localSession = useSession((s) => s.session);

  const motivation = useMotivation();

  const summary = useQuery({
    queryKey: ["queue-summary"],
    queryFn: () => api.get<QueueSummary>("/api/study/queue/summary"),
  });

  const active = useQuery({
    queryKey: ["active-session"],
    queryFn: () => api.get<StudySession | null>("/api/study/sessions/active"),
  });

  const start = useMutation({
    mutationFn: async () => {
      const existing = await api.get<StudySession | null>("/api/study/sessions/active");
      if (existing && existing.tasks.length > 0) return existing;
      if (existing) {
        // Every question already answered — close it out so a new one can start.
        await api.post(`/api/study/sessions/${existing.id}/abandon`);
      }
      return api.post<StudySession>("/api/study/sessions", {});
    },
    onSuccess: (session) => {
      begin(session);
      queryClient.invalidateQueries({ queryKey: ["active-session"] });
      navigate("/nauka");
    },
  });

  if (summary.isLoading) return <Spinner />;
  if (summary.isError || !summary.data) {
    // Bez sieci kolejki nie da się pobrać, ale sesja pobrana wcześniej leży
    // w pamięci urządzenia — jedyne, co ma tu sens, to droga z powrotem do niej.
    return (
      <div className="grid gap-3 p-4">
        <ErrorNote>
          {localSession
            ? "Brak połączenia. Rozpoczęta sesja czeka na urządzeniu."
            : "Nie udało się pobrać dzisiejszej kolejki. Sprawdź połączenie."}
        </ErrorNote>
        {localSession && <Button onClick={() => navigate("/nauka")}>Wróć do sesji</Button>}
      </div>
    );
  }

  const data = summary.data;
  const resumable = active.data && active.data.tasks.length > 0 ? active.data : null;
  const nothingToDo = data.due === 0 && data.new_available === 0;
  const startError =
    start.error instanceof ApiError
      ? start.error.code === "NOTHING_TO_STUDY"
        ? "Na teraz nie ma czego powtarzać."
        : start.error.message
      : null;

  const left = Math.max(data.goal - data.done_today, 0);
  const goalPct = data.goal > 0 ? Math.min(data.done_today / data.goal, 1) : 0;

  const hour = new Date().getHours();
  const sky = skyFor(hour);
  const level = motivation.data?.xp.level ?? 1;

  return (
    <div className="lg:px-0 lg:pt-3">
      {/* Nabrzeże: niebo z powitaniem, ulica, a rzeka niesie cel dnia i przycisk. */}
      <section
        className="overflow-hidden lg:rounded-[28px]"
        style={{ background: `linear-gradient(${sky.from}, ${sky.to} 46%)` }}
        aria-label="Cel dnia"
      >
        <header className="safe-top-lg flex items-start justify-between gap-3 px-5 lg:px-9">
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-ink-2 first-letter:uppercase">{today()}</div>
            <h1 className="display mt-1 text-[33px] lg:text-[42px]">{greeting(user?.display_name ?? "")}</h1>
          </div>
          <nav className="-mr-1.5 flex flex-none lg:hidden" aria-label="Konto">
            <HeaderLink to="/postep" label="Postęp">
              <path d="M4 20V11M10 20V4M16 20v-7M21 20H3" />
            </HeaderLink>
            <HeaderLink to="/ustawienia" label="Ustawienia">
              <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
              <circle cx="16" cy="7" r="2.6" />
              <circle cx="8" cy="17" r="2.6" />
            </HeaderLink>
          </nav>
        </header>

        <Ribeira ratio={goalPct} level={level} hour={hour} width={390} className="-mt-1 lg:hidden" />
        <Ribeira ratio={goalPct} level={level} hour={hour} width={980} className="-mt-3 hidden lg:block" />

        <div className="-mt-px bg-rio px-5 pb-6 pt-3 text-white lg:flex lg:items-center lg:gap-10 lg:px-9 lg:pb-8 lg:pt-5">
          <div className="flex items-end justify-between gap-4 lg:flex-1 lg:justify-start lg:gap-14">
            <div>
              <div className="display text-[44px] leading-none tnum lg:text-[56px]">
                {data.done_today} <span className="text-[24px] lg:text-[28px]">z {data.goal}</span>
              </div>
              <div className="mt-1.5 text-[15px] text-white/90">
                {data.goal_met
                  ? "Cel zrobiony. Całe nabrzeże świeci."
                  : `Jeszcze ${left} ${plural(left, "karta", "karty", "kart")} albo trafień w grach i zaświeci całe nabrzeże.`}
              </div>
            </div>
            {data.streak > 0 && (
              <div className="flex-none text-right lg:text-left">
                <div className="display flex items-center justify-end gap-1.5 text-[30px] leading-none tnum lg:justify-start lg:text-[38px]">
                  <FlameIcon className="h-6 w-6 text-ocre" />
                  {data.streak}
                </div>
                <div className="mt-1.5 text-[15px] text-white/90">{plural(data.streak, "dzień", "dni", "dni")} z rzędu</div>
              </div>
            )}
          </div>

          <div className="mt-5 lg:mt-0 lg:w-[330px] lg:flex-none">
            {nothingToDo ? (
              <p className="text-[15px] text-white/90">
                Kolejka na teraz pusta.{" "}
                {data.next_due_at
                  ? `Następne powtórki ${new Date(data.next_due_at).toLocaleString("pl-PL", {
                      weekday: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}.`
                  : "Dodaj nowe słowa albo wróć jutro."}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => start.mutate()}
                  disabled={start.isPending}
                  className="w-full rounded-2xl bg-ocre px-5 py-4 text-[18px] font-semibold text-ink transition hover:brightness-105 focus-visible:outline-white active:translate-y-px disabled:opacity-60"
                >
                  {start.isPending ? "Przygotowuję…" : resumable ? "Wróć do sesji" : "Ucz się"}
                </button>
                <p className="mt-2.5 text-center text-[14px] text-white/85 tnum">
                  {resumable
                    ? `Zostało ${resumable.tasks.length} z ${resumable.planned_count} kart przerwanej sesji`
                    : `${data.due} do powtórki, ${data.new_available} ${plural(data.new_available, "nowe słowo", "nowe słowa", "nowych słów")} w bazie`}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="px-5 lg:px-0">
        {startError && (
          <div className="mt-4">
            <ErrorNote>{startError}</ErrorNote>
          </div>
        )}
        {unsent > 0 && (
          <p className="mt-4 text-[14px] text-ink-2">
            {unsent} {unsent === 1 ? "odpowiedź czeka" : "odpowiedzi czeka"} na wysłanie. Dolecą same, gdy wróci
            połączenie.
          </p>
        )}

        <div className="lg:mt-3 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0">
            <nav className="mt-8 grid grid-cols-3 gap-3 lg:gap-6" aria-label="Zajęcia">
              <Door to="/gry" area="gry" title="Zagraj" hint="5 gier na minutę">
                <GamesGlyph />
              </Door>
              <Door to="/mow" area="mow" title="Mów" hint="na głos, z oceną">
                <MicGlyph />
              </Door>
              <Door to="/czytaj" area="czytaj" title="Czytaj" hint="krótkie historie">
                <BookGlyph />
              </Door>
            </nav>

            {data.catch_up && (
              <div className="mt-8">
                <CatchUpCard plan={data.catch_up} />
              </div>
            )}
            <div className="mt-8 grid gap-3 empty:hidden">
              {data.new_available === 0 && (
                <Card>
                  <h2 className="text-[17px] font-semibold">Wszystkie słowa z bazy są już w nauce</h2>
                  <p className="mt-0.5 text-[15px] text-ink-2">Podaj temat, a powstanie z niego nowa talia.</p>
                  <Link to="/slownik/dodaj" className="mt-3 inline-block rounded-xl bg-verde px-4 py-2 text-[15px] font-semibold text-white">
                    Dodaj słowa
                  </Link>
                </Card>
              )}
              <ReminderOffer />
            </div>
          </div>

          <aside className="min-w-0">
            <RaceCard />
            <Motivation />
          </aside>
        </div>
      </div>
    </div>
  );
}

function HeaderLink({ to, label, children }: { to: string; label: string; children: React.ReactNode }) {
  return (
    <Link to={to} aria-label={label} className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-white/40">
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
        {children}
      </svg>
    </Link>
  );
}

function today() {
  return new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}

/** Tydzień jako siedem kamienic, poziom i najbliższa odznaka. */
function Motivation() {
  const motivation = useMotivation();
  const data = motivation.data;
  if (!data) return null;
  const { xp } = data;
  return (
    <>
      <section className="mt-9 lg:mt-8" aria-label="Ostatni tydzień">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <Label>Twój tydzień</Label>
          <span className="text-[14px] text-ink-2 tnum">
            rekord: {data.best_streak} {plural(data.best_streak, "dzień", "dni", "dni")}
          </span>
        </div>
        <WeekStrip week={data.week} />
      </section>

      <Link to="/postep" className="mt-8 block rounded-2xl bg-surface p-5 hover:brightness-[1.02]" aria-label={`Poziom ${xp.level}, ${xp.title}. Zobacz postęp`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="display text-[24px]">{xp.title}</span>
          <span className="text-[14px] text-ink-2 tnum">poziom {xp.level}</span>
        </div>
        <div className="mt-3">
          <XpBar xp={xp} />
        </div>
        <div className="mt-5 border-t border-line pt-5">
          <NextGoal motivation={data} />
        </div>
      </Link>
    </>
  );
}

/**
 * Nadrabianie po przerwie — kafelek, który zmienia się w miarę nadrabiania.
 *
 * Poprzednia wersja pisała codziennie to samo: „uzbierało się N powtórek,
 * dziś M, w 7 dni wrócisz na bieżąco". Siedem dni było stałą, więc obietnica
 * nie przybliżała się ani o dzień, a wczorajsza praca nie zostawiała na
 * ekranie żadnego śladu — jedynym ruchem było N spadające o kilkanaście.
 *
 * Teraz kafelek ma cztery postacie, po jednej na etap planu, i pasek pokazujący
 * przebytą drogę. Zmienia się nie dlatego, że losuje formułki, tylko dlatego,
 * że w każdym z tych stanów co innego jest warte powiedzenia.
 */
function CatchUpCard({ plan }: { plan: CatchUp }) {
  if (plan.finished) {
    return (
      <Card>
        <div className="text-[15px] font-medium text-good">Nadrobione</div>
        <p className="mt-1 text-[13px] text-ink-2">
          Z <b>{plan.started_from}</b>{" "}
          {plural(plan.started_from, "zaległej powtórki", "zaległych powtórek", "zaległych powtórek")}{" "}
          zostało {plan.backlog}. Kolejka znów jest na bieżąco — dalej idzie zwykłym tempem.
        </p>
      </Card>
    );
  }

  const pace = Math.min(Math.round((plan.done / Math.max(plan.started_from, 1)) * 100), 100);

  return (
    <Card className="bg-surface">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[15px] font-medium">
          {plan.last_day ? "Ostatnia porcja" : "Nadrabianie po przerwie"}
        </div>
        {!plan.last_day && (
          <div className="text-[13px] font-semibold text-ink-3 tnum">
            {plan.days_left} {plural(plan.days_left, "dzień", "dni", "dni")}
          </div>
        )}
      </div>

      <p className="mt-1 text-[13px] text-ink-2">
        {plan.last_day ? (
          <>
            Zostało <b>{plan.backlog}</b>{" "}
            {plural(plan.backlog, "powtórka", "powtórki", "powtórek")}, dziś{" "}
            <b>{plan.today}</b> — po tej sesji kolejka wraca do zwykłego tempa.
          </>
        ) : plan.done === 0 ? (
          <>
            Uzbierało się <b>{plan.backlog}</b>{" "}
            {plural(plan.backlog, "powtórka", "powtórki", "powtórek")}. Zamiast wszystkiego naraz
            sesja weźmie dziś <b>{plan.today}</b> — i tyle samo przez kolejne dni.
          </>
        ) : (
          <>
            Nadrobione <b>{plan.done}</b> z {plan.started_from}. Dziś kolejne{" "}
            <b>{plan.today}</b>, reszta rozłożona na pozostałe dni.
          </>
        )}
      </p>

      {plan.done > 0 && !plan.last_day && (
        <Bar value={pace / 100} label="Postęp nadrabiania" className="mt-3" />
      )}
    </Card>
  );
}
