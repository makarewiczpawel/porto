import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import type { CatchUp, QueueSummary, StudySession } from "@/api/types";
import { FlameIcon, NextGoal, WeekStrip, XpBar, useMotivation } from "@/components/motivation";
import { Button, Card, ErrorNote, Label, Spinner, cx, plural } from "@/components/ui";
import { useAuth } from "@/store/auth";
import { useSession } from "@/store/session";

function greeting(name: string) {
  const hour = new Date().getHours();
  if (hour < 12) return `Bom dia, ${name}`;
  if (hour < 19) return `Boa tarde, ${name}`;
  return `Boa noite, ${name}`;
}

export function TodayPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const begin = useSession((s) => s.begin);
  const unsent = useSession((s) => s.queue.length);
  const localSession = useSession((s) => s.session);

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

  return (
    <div className="safe-top-lg px-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] text-ink-3 first-letter:uppercase">{today()}</div>
          <h1 className="display mt-1 text-[40px] lg:text-[56px]">{greeting(user?.display_name ?? "")}</h1>
        </div>
        <Link
          to="/ustawienia"
          aria-label="Ustawienia"
          className="mt-1 grid h-9 w-9 flex-none place-items-center rounded-full text-ink-2 hover:bg-surface-2 lg:hidden"
        >
          <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </Link>
      </header>

      {unsent > 0 && (
        <p className="mt-4 text-[13px] text-ink-2">
          {unsent} {unsent === 1 ? "odpowiedź czeka" : "odpowiedzi czeka"} na wysłanie — dolecą same, gdy wróci
          połączenie.
        </p>
      )}

      {/* Na szerokim ekranie dwie kolumny: po lewej to, co do zrobienia
          dziś, po prawej tydzień, poziom i odznaka. Na telefonie i na małym
          laptopie jedna pod drugą — przy 1024 px lewa kolumna robiła się za
          wąska i przyciski łamały się na dwie linie. */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
      <div className="min-w-0 lg:max-w-[640px] xl:max-w-none">
      {/* Cel dnia: dwie duże liczby i jedna cienka linia. To jest powód,
          dla którego otwiera się aplikację, więc stoi najwyżej. */}
      <section className="mt-9 lg:mt-12" aria-label="Cel dnia">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[56px] font-light leading-none tracking-[-0.04em] tnum lg:text-[80px]">
              {data.done_today}
              <span className="text-ink-3">/{data.goal}</span>
            </div>
            <div className="mt-2 text-[14px] text-ink-2">
              {data.goal_met
                ? "Cel dnia zrobiony"
                : `kart dziś · jeszcze ${left} do celu`}
            </div>
          </div>
          {data.streak > 0 && (
            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[28px] font-light leading-none tracking-[-0.03em] tnum">
                <FlameIcon className="h-[18px] w-[18px] text-warm" />
                {data.streak}
              </div>
              <div className="mt-2 text-[14px] text-ink-2">
                {plural(data.streak, "dzień", "dni", "dni")} z rzędu
              </div>
            </div>
          )}
        </div>
        <div
          className="mt-5 h-[3px] overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-valuenow={Math.round(goalPct * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Postęp celu dnia"
        >
          <div
            className={cx("h-full rounded-full transition-[width] duration-700", data.goal_met ? "bg-good" : "bg-ink")}
            style={{ width: `${Math.max(goalPct * 100, 1)}%` }}
          />
        </div>
      </section>

      <section className="mt-8" aria-label="Kolejka">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-[13px] text-ink-3">Do powtórki</dt>
            <dd className="mt-0.5 text-[24px] font-normal tracking-[-0.02em] tnum">{data.due}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-ink-3">Nowe słowa w bazie</dt>
            <dd className="mt-0.5 text-[24px] font-normal tracking-[-0.02em] tnum">{data.new_available}</dd>
          </div>
        </dl>

        {startError && (
          <div className="mt-4">
            <ErrorNote>{startError}</ErrorNote>
          </div>
        )}

        <div className="mt-6">
          {nothingToDo ? (
            <p className="text-[15px] text-ink-2">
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
            <Button onClick={() => start.mutate()} disabled={start.isPending}>
              {start.isPending ? "Przygotowuję…" : resumable ? "Wróć do sesji" : "Ucz się"}
            </Button>
          )}
          <Link
            to="/mow"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-line-strong px-5 py-[13px] text-[15px] font-medium text-ink hover:bg-surface-2"
          >
            Mów na głos
            <span className="text-ink-3">· pytania jak u lektora</span>
          </Link>
          {resumable && (
            <p className="mt-2 text-center text-[13px] text-ink-3">
              Przerwana sesja: zostało {resumable.tasks.length} z {resumable.planned_count} kart.
            </p>
          )}
        </div>
      </section>

      {data.catch_up && (
        <div className="mt-8">
          <CatchUpCard plan={data.catch_up} />
        </div>
      )}
      </div>

      <aside className="min-w-0 lg:max-w-[640px] xl:mt-12 xl:max-w-none xl:border-l xl:border-line xl:pl-12">
        <Motivation />

        {/* Na komputerze te same miejsca są w bocznym pasku. */}
        <nav className="mt-10 border-t border-line lg:hidden" aria-label="Skróty">
          <Shortcut to="/talie" label="Talie" hint="ucz się jednego tematu" />
          <Shortcut to="/quizy" label="Quiz" hint="sprawdź się bez wpływu na powtórki" />
          <Shortcut to="/slownik" label="Słownik" hint="szukaj, dodawaj, słuchaj" />
        </nav>
      </aside>
      </div>
    </div>
  );
}

function today() {
  return new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}

/**
 * Tydzień, poziom i najbliższa odznaka — trzy spokojne wiersze zamiast
 * kolorowych kafli. Wszystko z `/api/stats/motivation`.
 */
function Motivation() {
  const motivation = useMotivation();
  const data = motivation.data;
  if (!data) return null;
  const { xp } = data;
  return (
    <>
      <section className="mt-10 xl:mt-0" aria-label="Ostatni tydzień">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <Label>Tydzień</Label>
          <span className="text-[13px] text-ink-3 tnum">
            rekord serii {data.best_streak} {plural(data.best_streak, "dzień", "dni", "dni")}
          </span>
        </div>
        <WeekStrip week={data.week} />
      </section>

      <Link to="/postep" className="mt-10 block" aria-label={`Poziom ${xp.level}, ${xp.title}. Zobacz odznaki`}>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <Label>Poziom {xp.level}</Label>
          <span className="text-[13px] text-ink-3 tnum">{xp.total} XP</span>
        </div>
        <div className="display text-[30px]">{xp.title}</div>
        <div className="mt-3">
          <XpBar xp={xp} />
        </div>
      </Link>

      <Link to="/postep" className="mt-8 block" aria-label="Zobacz wszystkie odznaki">
        <NextGoal motivation={data} />
      </Link>
    </>
  );
}

function Shortcut({ to, label, hint }: { to: string; label: string; hint: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 border-b border-line py-4 hover:opacity-80">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium">{label}</span>
        <span className="block text-[13px] text-ink-3">{hint}</span>
      </span>
      <svg viewBox="0 0 24 24" className="h-4 w-4 flex-none text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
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
        <div className="text-[15px] font-medium text-good">Nadrobione ✓</div>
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
        <div
          className="mt-3 h-[3px] overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-valuenow={pace}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Postęp nadrabiania"
        >
          <div
            className="h-full rounded-full bg-ink transition-[width] duration-500"
            style={{ width: `${Math.max(pace, 3)}%` }}
          />
        </div>
      )}
    </Card>
  );
}
