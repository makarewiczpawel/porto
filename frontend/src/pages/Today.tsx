import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import type { CatchUp, QueueSummary, StudySession } from "@/api/types";
import {
  FlameIcon,
  LevelMedal,
  NextGoal,
  WeekStrip,
  XpBar,
  useMotivation,
} from "@/components/motivation";
import { Button, Card, ErrorNote, Spinner, cx, plural } from "@/components/ui";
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

  return (
    <div>
      <Hero name={user?.display_name ?? ""} />

      <div className="relative -mt-7 grid gap-3 px-4">
        {unsent > 0 && (
          <div className="rounded-xl border border-warm/40 bg-warm-soft px-3 py-2 text-[12.5px] text-ink-2">
            {unsent} {unsent === 1 ? "odpowiedź czeka" : "odpowiedzi czeka"} na wysłanie — dolecą same,
            gdy wróci połączenie.
          </div>
        )}

        {/* Cel dnia: pierścień, co zostało i jeden przycisk. To jest powód,
            dla którego otwiera się aplikację — stoi najwyżej i najmocniej. */}
        <section className="rounded-3xl border border-line bg-surface p-4 shadow-card" aria-label="Cel dnia">
          <div className="flex items-center gap-4">
            <GoalRing value={data.done_today} max={data.goal} />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3">Cel dnia</div>
              <div className="mt-0.5 text-[17px] font-bold leading-snug">
                {data.goal_met ? "Zrobione na dziś" : `Jeszcze ${left} ${plural(left, "karta", "karty", "kart")}`}
              </div>
              <div className="mt-1 text-[13px] text-ink-2">
                {data.goal_met
                  ? "Seria przedłużona. Każda kolejna karta to dalej punkty."
                  : `Za domknięcie celu +50 punktów i dzień serii.`}
              </div>
              {data.streak > 0 && (
                <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-warm-soft px-2.5 py-1 text-[12px] font-bold text-warm">
                  <FlameIcon className="h-3.5 w-3.5" />
                  {data.streak} {plural(data.streak, "dzień", "dni", "dni")} z rzędu
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Stat value={data.due} label="do powtórki" tone="text-accent" />
            <Stat value={data.new_available} label="nowych słów w bazie" />
          </div>

          {startError && (
            <div className="mt-3">
              <ErrorNote>{startError}</ErrorNote>
            </div>
          )}

          <div className="mt-3">
            {nothingToDo ? (
              <div className="rounded-2xl bg-good-soft px-4 py-3 text-center">
                <div className="text-[15px] font-semibold text-good">Kolejka na teraz pusta ✓</div>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  {data.next_due_at
                    ? `Następne powtórki ${new Date(data.next_due_at).toLocaleString("pl-PL", {
                        weekday: "long",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}.`
                    : "Dodaj nowe słowa albo wróć jutro."}
                </p>
              </div>
            ) : (
              <Button onClick={() => start.mutate()} disabled={start.isPending}>
                {start.isPending ? "Przygotowuję…" : resumable ? "Wróć do sesji" : "Ucz się"}
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Button>
            )}
            {resumable && (
              <p className="mt-2 text-center text-xs text-ink-3">
                Przerwana sesja: zostało {resumable.tasks.length} z {resumable.planned_count} kart.
              </p>
            )}
          </div>
        </section>

        {data.catch_up && <CatchUpCard plan={data.catch_up} />}

        <WeekCard />

        <div className="mt-1 grid grid-cols-3 gap-2">
          <Shortcut to="/talie" label="Talie" hint="wybierz temat">
            <rect x="3" y="6" width="13" height="14" rx="2" />
            <path d="M8 3h11a2 2 0 0 1 2 2v11" />
          </Shortcut>
          <Shortcut to="/quizy" label="Quiz" hint="sprawdź się">
            <circle cx="12" cy="12" r="9" />
            <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7v.4" />
            <circle cx="12" cy="17.4" r="0.6" fill="currentColor" />
          </Shortcut>
          <Shortcut to="/slownik" label="Słownik" hint="szukaj, dodawaj">
            <path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z" />
            <path d="M8 7h7M8 11h7" />
          </Shortcut>
        </div>
      </div>
    </div>
  );
}

/**
 * Panel z kafelkiem: powitanie, poziom i punkty. Jedyne miejsce w aplikacji
 * na kobaltowym tle — tu stoi to, co rośnie z każdą sesją.
 */
function Hero({ name }: { name: string }) {
  const motivation = useMotivation();
  const xp = motivation.data?.xp;
  return (
    <header className="azulejo safe-top-lg rounded-b-[28px] px-5 pb-12">
      <div className="flex items-start justify-between gap-3">
        <h1 className="pt text-[26px] font-medium leading-tight">{greeting(name)}</h1>
        <Link
          to="/ustawienia"
          aria-label="Ustawienia"
          className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white/12 text-white/90"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </Link>
      </div>

      {xp ? (
        <Link to="/postep" className="mt-4 block" aria-label={`Poziom ${xp.level}, ${xp.title}. Zobacz odznaki`}>
          <div className="flex items-center gap-3">
            <LevelMedal level={xp.level} />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
                Poziom {xp.level}
              </div>
              <div className="pt text-[21px] leading-tight">{xp.title}</div>
              <div className="text-[12.5px] text-white/70">{xp.subtitle}</div>
            </div>
            <div className="text-right">
              <div className="text-[20px] font-extrabold leading-none tnum">{xp.total}</div>
              <div className="text-[11px] text-white/70">XP</div>
            </div>
          </div>
          <div className="mt-3.5">
            <XpBar xp={xp} onGlaze />
          </div>
        </Link>
      ) : (
        // Miejsce trzymane na poziom, żeby karta celu nie skakała po wczytaniu.
        <div className="mt-4 h-[92px]" aria-hidden="true" />
      )}
    </header>
  );
}

function WeekCard() {
  const motivation = useMotivation();
  const data = motivation.data;
  if (!data) return null;
  return (
    <>
      <section className="rounded-3xl border border-line bg-surface p-4 shadow-card" aria-label="Ostatni tydzień">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-bold">Twój tydzień</h2>
          <span className="text-[12px] text-ink-3 tnum">
            rekord serii: {data.best_streak} {plural(data.best_streak, "dzień", "dni", "dni")}
          </span>
        </div>
        <WeekStrip week={data.week} />
      </section>
      <Link to="/postep" className="block" aria-label="Zobacz wszystkie odznaki">
        <NextGoal motivation={data} />
      </Link>
    </>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3.5 py-2.5">
      <div className={cx("text-[22px] font-bold leading-tight tnum", tone)}>{value}</div>
      <div className="text-[12px] text-ink-2">{label}</div>
    </div>
  );
}

function GoalRing({ value, max }: { value: number; max: number }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  const done = value >= max;
  return (
    <div className="relative h-[104px] w-[104px] flex-none">
      <svg width="104" height="104" viewBox="0 0 104 104" className="-rotate-90" aria-hidden="true">
        <circle cx="52" cy="52" r={radius} fill="none" stroke="var(--color-surface-3)" strokeWidth="9" />
        <circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke={done ? "var(--color-good)" : "var(--color-accent)"}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center" aria-label={`${value} z ${max} kart`}>
        <div className="text-[26px] font-extrabold leading-none tracking-[-0.02em] tnum">{value}</div>
        <div className="text-[11.5px] font-semibold text-ink-3 tnum">z {max}</div>
      </div>
    </div>
  );
}

/**
 * Wiersz skrótu z ikoną i podpisem.
 *
 * Wcześniej trzy skróty wyglądały jak trzy puste prostokąty z drobną strzałką
 * — na telefonie nie do rozróżnienia jednym spojrzeniem. Ikona daje im
 * tożsamość, a druga linijka mówi, po co się tam wchodzi.
 */
function Shortcut({
  to,
  label,
  hint,
  children,
}: {
  to: string;
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className="grid justify-items-start gap-2 rounded-2xl border border-line bg-surface px-3 py-3 shadow-card transition active:scale-[0.98] hover:border-accent-line"
    >
      <span className="grid h-9 w-9 place-content-center rounded-xl bg-accent-soft text-accent">
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {children}
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-bold leading-tight">{label}</span>
        <span className="block text-[11.5px] text-ink-3">{hint}</span>
      </span>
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
      <Card className="border-good-line bg-good-soft">
        <div className="text-[14px] font-semibold text-good">Nadrobione ✓</div>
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
    <Card className="border-warm/40 bg-warm-soft">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[14px] font-semibold text-warm">
          {plan.last_day ? "Ostatnia porcja" : "Nadrabianie po przerwie"}
        </div>
        {!plan.last_day && (
          <div className="text-[12px] font-semibold text-ink-3 tnum">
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
          className="mt-2.5 h-[6px] overflow-hidden rounded-full bg-warm/25"
          role="progressbar"
          aria-valuenow={pace}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Postęp nadrabiania"
        >
          <div
            className="h-full rounded-full bg-warm transition-[width] duration-500"
            style={{ width: `${Math.max(pace, 3)}%` }}
          />
        </div>
      )}
    </Card>
  );
}
