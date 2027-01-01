import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import type { ItemDetail, Page, Item } from "@/api/types";
import { SpeakButton } from "@/components/SpeakButton";
import { WordLinks } from "@/components/WordLinks";
import { TappableText } from "@/components/WordBubble";
import { WordsTabs } from "@/components/WordsTabs";
import { countWords } from "@/api/words";
import { BackLink, Button, Card, EmptyState, Label, Pill, Spinner, cx, plural } from "@/components/ui";

const LEVELS = ["A1", "A2", "B1"];

export function DictionaryPage() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [level, setLevel] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["items", debounced, level],
    queryFn: () => {
      const params = new URLSearchParams({ per_page: "60" });
      if (debounced) params.set("search", debounced);
      if (level) params.set("level", level);
      return api.get<Page<Item>>(`/api/items?${params}`);
    },
  });

  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <WordsTabs />
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="display text-[36px] lg:text-[44px]">Słownik</h1>
        <Link
          to="/slownik/dodaj"
          className="rounded-xl bg-verde px-4 py-2 text-[15px] font-semibold text-white"
        >
          Dodaj
        </Link>
      </div>

      <div className="grid gap-2.5">
        <div className="flex items-center gap-2 rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-3 lg:max-w-[560px]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-3" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3"
            placeholder="Szukaj po polsku lub portugalsku"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip active={level === null} onClick={() => setLevel(null)}>
            Wszystkie
          </Chip>
          {LEVELS.map((value) => (
            <Chip key={value} active={level === value} onClick={() => setLevel(value)}>
              {value}
            </Chip>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <Spinner />
      ) : !query.data || query.data.items.length === 0 ? (
        <EmptyState title="Nic nie znaleziono" hint="Spróbuj innego słowa albo zdejmij filtr poziomu." />
      ) : (
        <>
          <Label className="mb-2 mt-4">
            {query.data.total} {plural(query.data.total, "słowo", "słowa", "słów")}
          </Label>
          <div className="grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
            {query.data.items.map((item) => (
              <ItemRow key={item.id} item={item} />
            ))}
          </div>
          {query.data.total > query.data.items.length && (
            <p className="py-4 text-center text-xs text-ink-3">
              Pokazano {query.data.items.length} z {query.data.total}. Zawęź wyszukiwanie.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "flex-none rounded-full border px-3 py-1.5 text-[13.5px] font-semibold",
        active ? "border-verde bg-verde text-white" : "border-transparent bg-surface text-ink-2",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Wiersz listy słów.
 *
 * `showLevel` istnieje dlatego, że w talii jednego poziomu każda pozycja ma tę
 * samą plakietkę — dwadzieścia razy „A1" pod sobą nie niesie żadnej informacji,
 * a zabiera miejsce i uwagę. W słowniku, gdzie poziomy się mieszają, plakietka
 * ma sens i zostaje.
 */
export function ItemRow({ item, showLevel = true }: { item: Item; showLevel?: boolean }) {
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-surface pr-2 transition hover:brightness-[1.02]">
      <Link to={`/slownik/${item.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5">
        <div className="min-w-0">
          <div className="pt truncate text-[17px] leading-tight">{item.display_pt}</div>
          <div className="truncate text-[13.5px] text-ink-2">{item.pl}</div>
        </div>
        {showLevel && (
          <div className="ml-auto flex-none">
            <Pill tone={item.cefr_level === "A1" ? "neutral" : "accent"}>{item.cefr_level}</Pill>
          </div>
        )}
      </Link>
      <SpeakButton text={item.display_pt} url={item.audio_url} size="sm" />
    </div>
  );
}

export function ItemDetailPage() {
  const { itemId } = useParams();
  const query = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => api.get<ItemDetail>(`/api/items/${itemId}`),
    enabled: Boolean(itemId),
  });

  if (query.isLoading) return <Spinner />;
  if (!query.data) return <EmptyState title="Nie ma takiej pozycji" action={{ label: "Wróć do słownika", to: "/slownik" }} />;

  const item = query.data;

  return (
    <div className="safe-top-lg px-5 lg:max-w-[760px]">
      <BackLink to="/slownik">Słownik</BackLink>

      <Card className="text-center">
        {countWords(item.display_pt) < 2 ? (
          <div className="pt text-3xl leading-tight">
            {item.article && <span className="text-[0.62em] text-ink-3">{item.article} </span>}
            {item.pt}
          </div>
        ) : (
          // Zwrot da się rozebrać na słowa. Pojedyncze słowo ma o sobie cały
          // ten ekran — rodzajnik, rodzaj, notatkę, wymowę — więc chmurka nie
          // miałaby czego dodać, a kosztowałaby wywołanie modelu.
          <TappableText
            itemId={item.id}
            text={item.display_pt}
            className="pt text-3xl leading-tight"
          />
        )}
        <div className="mt-1 text-base text-ink-2">{item.pl}</div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {item.part_of_speech && (
            <Pill>
              {posLabel(item.part_of_speech)}
              {item.gender ? ` · ${item.gender}` : ""}
            </Pill>
          )}
          <Pill tone="accent">{item.cefr_level}</Pill>
          {item.plural && <Pill>lm. {item.plural}</Pill>}
        </div>
        {item.ipa && <div className="mt-2 text-[12.5px] text-ink-3">{item.ipa}</div>}
        <div className="mt-3 flex justify-center">
          <SpeakButton text={item.display_pt} url={item.audio_url} size="lg" />
        </div>
      </Card>

      {item.reply_pt && (
        <Card className="mt-3">
          <Label className="mb-1.5">Usłyszysz w odpowiedzi</Label>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TappableText
                itemId={item.id}
                text={item.reply_pt}
                className="pt text-[16px] leading-relaxed"
              />
              <div className="mt-0.5 text-[13.5px] text-ink-2">{item.reply_pl}</div>
            </div>
            <SpeakButton text={item.reply_pt} url={item.reply_audio_url} size="sm" />
          </div>
        </Card>
      )}

      {(item.links?.length || item.opposites?.length) ? (
        <div className="mt-3">
          <WordLinks links={item.links} opposites={item.opposites} />
        </div>
      ) : null}

      {item.notes && (
        <Card className="mt-3 border-accent-line bg-accent-soft">
          <Label className="mb-1 text-accent">Kiedy tego użyć</Label>
          <p className="text-[13.5px]">{item.notes}</p>
        </Card>
      )}

      <div className="mt-4">
        <Label className="mb-2">Przykłady</Label>
        <div className="grid gap-2">
          {item.examples.map((example) => (
            <Card key={example.id}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <TappableText
                    itemId={item.id}
                    text={example.pt}
                    className="pt text-[16px] leading-relaxed"
                  />
                  <div className="mt-0.5 text-[13.5px] text-ink-2">{example.pl}</div>
                </div>
                <SpeakButton text={example.pt} url={example.audio_url} size="sm" />
              </div>
            </Card>
          ))}
          <MoreExamples item={item} onSaved={() => void query.refetch()} />
        </div>
      </div>

      <div className="mt-4">
        <Label className="mb-2">Twoje powtórki</Label>
        <Card>
          {item.cards.length === 0 ? (
            <p className="text-[13.5px] text-ink-2">Tego słowa jeszcze nie było w nauce.</p>
          ) : (
            <div className="grid gap-2.5">
              {item.cards.map((card) => (
                <div key={card.direction} className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] text-ink-2">
                    {card.direction === "recognition" ? "Rozpoznawanie PT→PL" : "Produkcja PL→PT"}
                  </span>
                  <Pill tone={new Date(card.due) <= new Date() ? "bad" : "good"}>
                    {formatDue(card.due)}
                  </Pill>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                <span className="text-[13.5px] text-ink-2">Powtórzeń · pomyłek</span>
                <span className="text-[13.5px] tnum">
                  {item.cards.reduce((sum, c) => sum + c.reps, 0)} ·{" "}
                  {item.cards.reduce((sum, c) => sum + c.lapses, 0)}
                </span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {item.decks.length > 0 && (
        <div className="mt-4">
          <Label className="mb-2">W taliach</Label>
          <div className="flex flex-wrap gap-2">
            {item.decks.map((name) => (
              <Pill key={name}>{name}</Pill>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function posLabel(pos: string) {
  return (
    {
      noun: "rzeczownik",
      verb: "czasownik",
      adj: "przymiotnik",
      adv: "przysłówek",
      prep: "przyimek",
      conj: "spójnik",
      num: "liczebnik",
      expr: "zwrot",
    }[pos] ?? pos
  );
}

function formatDue(due: string) {
  const date = new Date(due);
  const days = Math.round((date.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "dziś";
  if (days === 1) return "jutro";
  if (days < 31) return `za ${days} dni`;
  const months = Math.round(days / 30);
  return `za ${months} mies.`;
}

/**
 * Dogenerowanie zdań przykładowych dla pozycji, która ich nie ma.
 *
 * Propozycje pojawiają się na ekranie i tyle — dopisuje je do pozycji dopiero
 * kliknięcie „dodaj". Ta sama zasada, co przy zestawach: treść z modelu wchodzi
 * do bazy wyłącznie przez decyzję człowieka.
 */
function MoreExamples({ item, onSaved }: { item: ItemDetail; onSaved: () => void }) {
  const [found, setFound] = useState<{ pt: string; pl: string }[] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "off">("idle");
  const [note, setNote] = useState<string | null>(null);

  async function ask() {
    setState("loading");
    setNote(null);
    try {
      const result = await api.post<{ examples: { pt: string; pl: string }[] }>("/api/ai/examples", {
        item_id: item.id,
        count: 2,
      });
      setFound(result.examples);
      setState("idle");
    } catch (caught) {
      if (caught instanceof ApiError && ["AI_NOT_CONFIGURED", "AI_BUDGET"].includes(caught.code)) {
        setState("off");
        return;
      }
      setNote(caught instanceof Error ? caught.message : "Nie udało się teraz zapytać.");
      setState("idle");
    }
  }

  async function keep(example: { pt: string; pl: string }) {
    await api.post("/api/ai/examples/accept", { item_id: item.id, pt: example.pt, pl: example.pl });
    setFound((current) => (current ?? []).filter((entry) => entry.pt !== example.pt));
    onSaved();
  }

  if (state === "off") return null;

  return (
    <div className="grid gap-2">
      {(found ?? []).map((example) => (
        <Card key={example.pt} className="border-dashed">
          <div className="pt text-[16px]">{example.pt}</div>
          <div className="mt-0.5 text-[13.5px] text-ink-2">{example.pl}</div>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => void keep(example)}>
              Dodaj
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setFound((current) => (current ?? []).filter((e) => e.pt !== example.pt))}
            >
              Odrzuć
            </Button>
          </div>
        </Card>
      ))}
      {note && <p className="text-[13px] text-bad">{note}</p>}
      <Button variant="ghost" size="sm" onClick={() => void ask()} disabled={state === "loading"}>
        {state === "loading"
          ? "Układam zdania…"
          : item.examples.length === 0
            ? "Wymyśl zdanie przykładowe"
            : "Dołóż jeszcze jedno"}
      </Button>
    </div>
  );
}
