import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { api } from "@/api/client";
import type { DelayedRecall, Forecast, HardItem, Heatmap, HeatmapDay, Overview, QueueSummary } from "@/api/types";
import type { Badge } from "@/api/types";
import { BADGE_HINTS, BadgeMedal, points, useMotivation } from "@/components/motivation";
import { Ribeira, STREET_LIFE, skyFor } from "@/components/scene/Ribeira";
import { Card, Label, Spinner, cx, plural } from "@/components/ui";

const STATE_LABELS: Record<string, string> = {
  new: "nowe",
  learning: "w nauce",
  review: "znane",
  relearning: "do poprawy",
};

export function ProgressPage() {
  const overview = useQuery({
    queryKey: ["overview"],
    queryFn: () => api.get<Overview>("/api/stats/overview"),
  });
  const summary = useQuery({
    queryKey: ["queue-summary"],
    queryFn: () => api.get<QueueSummary>("/api/study/queue/summary"),
  });

  if (overview.isLoading || !overview.data) return <Spinner />;
  const data = overview.data;
  const states = data.cards_by_state ?? {};
  const totalCards = Object.values(states).reduce((sum, value) => sum + value, 0);

  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <h1 className="display mb-5 text-[36px] lg:text-[44px]">Postęp</h1>

      {/* Na komputerze dwie kolumny: poziom i odznaki obok liczb i wykresów. */}
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-14">
      <div className="min-w-0">
        <LevelAndBadges />
      </div>

      <div className="min-w-0">
      <div className="mt-8 grid grid-cols-3 gap-3 rounded-2xl bg-surface px-4 py-5 text-center lg:mt-0">
        <Tile value={data.streak} label="dni z rzędu" tone="" />
        <Tile value={states.review ?? 0} label="znanych słów" tone="" />
        {/* Retencja, nie skuteczność od początku świata: liczy ostatni miesiąc
            i tylko karty powtarzane, więc mówi, czy materiał zostaje w głowie
            teraz. Brak danych to „—", bo zero procent to zupełnie co innego. */}
        <Tile
          value={data.retention_30d === null ? "—" : `${data.retention_30d}%`}
          label="pamiętasz"
          tone=""
        />
      </div>

      <MemoryAfterDelay />
      <ActivityHeatmap />
      <ReviewForecast />

      <Card className="mt-3">
        <Label className="mb-3">Twoje karty</Label>
        {totalCards === 0 ? (
          <p className="text-[13.5px] text-ink-2">
            Jeszcze nic tu nie ma. Pierwsza sesja utworzy karty powtórek.
          </p>
        ) : (
          <div className="grid gap-2.5">
            {Object.entries(STATE_LABELS).map(([key, label]) => {
              const value = states[key] ?? 0;
              const share = totalCards ? (value / totalCards) * 100 : 0;
              return (
                <div key={key}>
                  <div className="mb-1 flex items-center justify-between text-[13px]">
                    <span className="text-ink-2">{label}</span>
                    <span className="tnum">{value}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <span
                      className={`block h-full rounded-full ${
                        key === "review" ? "bg-good" : key === "relearning" ? "bg-bad" : "bg-accent"
                      }`}
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <HardestWords />

      <Card className="mt-3">
        <Label className="mb-2">Baza</Label>
        <div className="grid gap-1.5 text-[13.5px]">
          <Row label="Słów w słowniku" value={data.items_total} />
          <Row label="Wszystkich powtórek" value={data.reviews_total} />
          <Row label="Czas nauki" value={formatDuration(data.seconds_total)} />
          <Row label="Powtórek czekających" value={summary.data?.due ?? 0} />
          <Row label="Słów jeszcze nieruszonych" value={summary.data?.new_available ?? 0} />
        </div>
      </Card>
      </div>
      </div>
    </div>
  );
}

/**
 * Poziom i odznaki — to, co rośnie z każdą sesją, na samej górze postępu.
 * Odznaka niezdobyta nie jest ukryta: widać, czego brakuje i ile.
 */
function LevelAndBadges() {
  const motivation = useMotivation();
  const data = motivation.data;
  if (!data) return null;
  const { xp } = data;
  const sky = skyFor(new Date().getHours());
  const upcoming = STREET_LIFE.find((entry) => entry.level > xp.level);
  return (
    <>
      <section aria-label="Poziom" className="overflow-hidden rounded-[28px] bg-rio text-white">
        <div style={{ background: `linear-gradient(${sky.from}, ${sky.to} 60%)` }}>
          <Ribeira ratio={0.75} level={xp.level} className="pt-3" />
        </div>
        <div className="px-5 pb-6 pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="display text-[30px]">{xp.title}</h2>
            <span className="text-[15px] text-white/90 tnum">poziom {xp.level}</span>
          </div>
          <p className="mt-0.5 text-[15px] text-white/90">{xp.subtitle}</p>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={Math.round(xp.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Postęp do poziomu ${xp.level + 1}`}>
            <div className="h-full rounded-full bg-ocre" style={{ width: `${Math.max(xp.progress * 100, 3)}%` }} />
          </div>
          <div className="mt-2 flex justify-between gap-3 text-[14.5px] text-white/90 tnum">
            <span>
              {xp.next_level_at - xp.total} {points(xp.next_level_at - xp.total)} do poziomu {xp.level + 1}
            </span>
            <span>{xp.total} XP</span>
          </div>
          {upcoming && (
            <p className="mt-3 text-[14.5px] text-white/90">
              Na poziomie {upcoming.level} na nabrzeżu pojawi się: <b className="text-white">{upcoming.name}</b>.
            </p>
          )}
        </div>
      </section>

      <details className="mt-3 rounded-2xl bg-surface px-5 py-3.5 text-[15px]">
        <summary className="cursor-pointer font-semibold">Za co są punkty</summary>
        <ul className="mt-2 grid gap-1 pb-1 text-ink-2">
          <li>Fiszki: 10 za dobrą odpowiedź, 4 za pomyłkę</li>
          <li>Cel dnia: 50</li>
          <li>Mówienie: 10, 7 albo 4 za zdanie</li>
          <li>Gry: do 40 za rundę, zależnie od celności</li>
          <li>Czytanki: 20 za tekst i 5 za każdą dobrą odpowiedź</li>
        </ul>
      </details>

      <section className="mt-8" aria-label="Odznaki">
        <div className="flex items-baseline justify-between">
          <Label>Odznaki</Label>
          <span className="text-[14px] text-ink-2 tnum">
            {data.badges.reduce((sum, badge) => sum + badge.tier, 0)} z{" "}
            {data.badges.reduce((sum, badge) => sum + badge.tier_count, 0)} stopni
          </span>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {data.badges.map((badge) => (
            <BadgeTile key={badge.id} badge={badge} />
          ))}
        </ul>
      </section>
    </>
  );
}

function BadgeTile({ badge }: { badge: Badge }) {
  return (
    <li className="flex flex-col items-center rounded-2xl bg-surface px-3 pb-4 pt-5 text-center">
      <BadgeMedal badge={badge} size={64} />
      <h3 className="mt-3 text-[16px] font-semibold leading-tight">{badge.name}</h3>
      <p className="mt-1 text-[14px] leading-snug text-ink-2">{badge.title ?? BADGE_HINTS[badge.id]}</p>
      <div className="mt-auto w-full pt-3">
        <div className="flex gap-1" role="img" aria-label={`${badge.tier} z ${badge.tier_count} stopni`}>
          {badge.tiers.map((tier, index) => (
            <span key={tier} className={cx("h-1.5 flex-1 rounded-full", index < badge.tier ? "bg-ocre" : "bg-surface-3")} />
          ))}
        </div>
        <p className="mt-2 text-[14px] text-ink-2 tnum">
          {badge.value}
          {badge.next !== null && ` z ${badge.next}`}
        </p>
      </div>
    </li>
  );
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

const DELAY_LABELS: Record<DelayedRecall["delays"][number]["delay"], string> = {
  day: "ok. 1 dnia",
  week: "ok. tygodnia",
  month: "ok. miesiąca",
};
/** Poniżej tylu odpowiedzi procent skacze od przypadku, więc go nie pokazujemy. */
const MIN_ANSWERS = 10;

/**
 * Ile zostaje w głowie po przerwie — jedyna liczba, która mówi, czy nauka działa.
 *
 * Dwa paski, bo wybór z czterech odpowiedzi zawyża wynik: część trafień to
 * zgadnięcia. To pasek „z pamięci” jest tym, na który warto patrzeć.
 */
function MemoryAfterDelay() {
  const query = useQuery({
    queryKey: ["delayed-recall"],
    queryFn: () => api.get<DelayedRecall>("/api/stats/delayed"),
    retry: false,
  });
  const delays = query.data?.delays ?? [];
  if (!delays.some((entry) => entry.recall.total + entry.choice.total > 0)) return null;
  return (
    <Card className="mt-3">
      <Label className="mb-3">Pamięć po przerwie</Label>
      <div className="grid gap-4">
        {delays.map((entry) => (
          <div key={entry.delay}>
            <div className="mb-1.5 text-[15px] font-semibold">Po {DELAY_LABELS[entry.delay]}</div>
            <DelayBar label="z pamięci" tone="bg-rio" value={entry.recall} />
            <DelayBar label="z wyborem" tone="bg-rio/40" value={entry.choice} />
          </div>
        ))}
      </div>
      <p className="mt-3 text-[14px] text-ink-2">
        Dobre odpowiedzi po takiej przerwie od poprzedniej. Z wyborem bywa wyżej, bo można zgadnąć. Dłuższe przerwy
        dostają słowa lepiej znane, więc paski nie pokazują samego zapominania.
      </p>
    </Card>
  );
}

function DelayBar({ label, tone, value }: { label: string; tone: string; value: { total: number; percent: number | null } }) {
  const enough = value.percent !== null && value.total >= MIN_ANSWERS;
  return (
    <div className="mt-1 grid grid-cols-[84px_1fr_104px] items-center gap-2.5 text-[14px]">
      <span className="text-ink-2">{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-surface-3">
        {enough && <span className={`block h-full rounded-full ${tone}`} style={{ width: `${value.percent}%` }} />}
      </span>
      <span className="text-right tnum">
        {enough ? (
          <>
            <b className="font-semibold">{value.percent}%</b> <span className="text-ink-2">z {value.total}</span>
          </>
        ) : (
          <span className="text-ink-2">za mało danych</span>
        )}
      </span>
    </div>
  );
}

/**
 * Kalendarz aktywności — jeden kwadrat na dzień, ostatnie pół roku.
 *
 * Dni puste są tu równie ważne jak pełne: bez nich nie widać przerw, a przerwy
 * są jedyną rzeczą, o której ta mapa ma coś powiedzieć. Kolumna to tydzień,
 * poniedziałek u góry — tak jak w polskim kalendarzu.
 */
function ActivityHeatmap() {
  const query = useQuery({
    queryKey: ["heatmap"],
    queryFn: () => api.get<Heatmap>("/api/stats/heatmap?days=182"),
    retry: false,
  });
  if (!query.data || query.data.days.length === 0) return null;
  const days = query.data.days;

  // Dopełnienie do poniedziałku, żeby kolumny były tygodniami, a nie
  // przypadkowymi siódemkami dni.
  const first = new Date(days[0].date);
  const padding = (first.getDay() + 6) % 7;
  const cells: (HeatmapDay | null)[] = [...Array(padding).fill(null), ...days];
  const weeks: (HeatmapDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <Card className="mt-3">
      <div className="mb-3 flex items-baseline justify-between">
        <Label>Aktywność</Label>
        <span className="text-[12.5px] text-ink-3">
          {query.data.active_days} {plural(query.data.active_days, "dzień", "dni", "dni")} nauki
        </span>
      </div>
      {/* Czytnik ekranu dostaje jedno zdanie podsumowania. Sto osiemdziesiąt
          etykiet „14 lutego: 0 kart" to nie dostępność, tylko hałas. */}
      <div
        role="img"
        aria-label={`Aktywność z ostatnich ${days.length} dni: ${query.data.active_days} dni z nauką, ${query.data.total_reviews} kart łącznie.`}
        className="flex gap-[3px] overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {weeks.map((week, index) => (
          <div key={index} className="grid flex-none gap-[3px]">
            {week.map((day, position) =>
              day === null ? (
                <span key={position} className="h-[11px] w-[11px]" />
              ) : (
                <span
                  key={day.date}
                  title={`${day.date}: ${day.reviews} ${plural(day.reviews, "karta", "karty", "kart")}`}
                  className={`h-[11px] w-[11px] rounded-[3px] ${intensity(day)}`}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-3">
        mniej
        <span className="h-[9px] w-[9px] rounded-[2px] bg-surface-3" />
        <span className="h-[9px] w-[9px] rounded-[2px] bg-accent/30" />
        <span className="h-[9px] w-[9px] rounded-[2px] bg-accent/60" />
        <span className="h-[9px] w-[9px] rounded-[2px] bg-accent" />
        więcej
      </div>
    </Card>
  );
}

/** Wysokość obszaru słupków w pikselach. */
const BAR_AREA = 76;

function intensity(day: HeatmapDay): string {
  if (day.reviews === 0) return "bg-surface-3";
  if (day.reviews < 10) return "bg-accent/30";
  if (day.reviews < 25) return "bg-accent/60";
  return "bg-accent";
}

/**
 * Ile powtórek wypada w najbliższych dwóch tygodniach.
 *
 * Sens tego wykresu jest ostrzegawczy: pokazuje górkę, zanim się w nią wejdzie,
 * więc da się nadrobić dzień wcześniej zamiast zobaczyć nagle sto kart.
 */
function ReviewForecast() {
  const query = useQuery({
    queryKey: ["forecast"],
    queryFn: () => api.get<Forecast>("/api/stats/forecast?days=14"),
    retry: false,
  });
  if (!query.data || query.data.total === 0) return null;
  const days = query.data.days;
  const peak = Math.max(...days.map((day) => day.due), 1);

  return (
    <Card className="mt-3">
      <div className="mb-3 flex items-baseline justify-between">
        <Label>Powtórki na najbliższe dni</Label>
        <span className="text-[12.5px] text-ink-3 tnum">{query.data.total} łącznie</span>
      </div>
      {/* Wysokość słupka w pikselach, nie w procentach: procent potrzebuje
          rodzica o znanej wysokości, a w kolumnie elastycznej takiego nie ma —
          słupki wychodziły niewidoczne, zostawały same podpisy dat. */}
      <div className="flex items-end gap-[3px]" style={{ height: BAR_AREA + 16 }}>
        {days.map((day, index) => (
          <div key={day.date} className="flex flex-1 flex-col items-center justify-end gap-1">
            <span
              className={`w-full rounded-t-[3px] ${index === 0 ? "bg-accent" : "bg-accent/40"}`}
              style={{ height: day.due > 0 ? Math.max((day.due / peak) * BAR_AREA, 4) : 1 }}
              title={`${day.date}: ${day.due}`}
            />
            <span className="h-[12px] text-[9px] leading-[12px] text-ink-3">
              {index % 2 === 0 ? new Date(day.date).getDate() : ""}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * Słowa, które wracają jako pomyłka najczęściej.
 *
 * Lista jest krótka i ma prowadzić do działania, nie do zawstydzenia — stąd
 * przejście prosto do pozycji, gdzie da się ją zawiesić albo zacząć od zera.
 */
function HardestWords() {
  const query = useQuery({
    queryKey: ["hardest"],
    queryFn: () => api.get<{ items: HardItem[] }>("/api/stats/hardest?limit=8"),
    retry: false,
  });
  const items = query.data?.items ?? [];
  if (items.length === 0) return null;

  return (
    <div className="mt-3">
      <Label className="mb-2">Idzie najgorzej</Label>
      <div className="grid gap-2">
        {items.map((item) => (
          <Link
            key={item.item_id}
            to={`/slownik/${item.item_id}`}
            className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-2.5 transition hover:brightness-[1.02]"
          >
            <div className="min-w-0 flex-1">
              <div className="pt truncate text-[16px] leading-tight">{item.pt}</div>
              <div className="truncate text-[13.5px] text-ink-2">{item.pl}</div>
            </div>
            <div className="flex-none text-right">
              <div
                className={`text-[15px] font-bold tnum ${
                  item.accuracy < 50 ? "text-bad" : "text-warm"
                }`}
              >
                {item.accuracy}%
              </div>
              <div className="text-[12px] text-ink-3 tnum">
                {item.misses} z {item.attempts}
              </div>
            </div>
          </Link>
        ))}
      </div>
      <Link to="/gry?slowa=trudne" className="mt-3 block rounded-2xl bg-ocre px-5 py-3.5 text-center text-[16px] font-semibold text-ink hover:brightness-105">
        Zagraj trudnymi słowami
      </Link>
      <p className="mt-2 text-[14px] text-ink-2">Dotknij słowa, żeby je zawiesić albo zacząć jego naukę od zera.</p>
    </div>
  );
}

function Tile({ value, label, tone }: { value: number | string; label: string; tone: string }) {
  return (
    <div className="py-1">
      <div className={`display text-[30px] leading-none tnum ${tone}`}>{value}</div>
      <div className="mt-1.5 text-[14px] text-ink-2">{label}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-ink-2">{label}</span>
      <span className="tnum">{value}</span>
    </div>
  );
}
