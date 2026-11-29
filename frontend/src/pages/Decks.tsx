import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import type { Deck, DeckDetail, StudySession } from "@/api/types";
import { ItemRow } from "./Dictionary";
import { Button, Card, EmptyState, ErrorNote, Label, Pill, Spinner, plural } from "@/components/ui";
import { useSession } from "@/store/session";

export function DecksPage() {
  const query = useQuery({ queryKey: ["decks"], queryFn: () => api.get<Deck[]>("/api/decks") });

  if (query.isLoading) return <Spinner />;
  if (!query.data || query.data.length === 0) {
    return <EmptyState title="Brak talii" hint="Baza startowa nie została jeszcze załadowana." />;
  }

  const decks = query.data;
  const words = decks.reduce((sum, deck) => sum + deck.total, 0);
  const finished = decks.filter((deck) => deck.total > 0 && deck.learned >= deck.total).length;

  return (
    <div className="px-4 pt-4">
      <h1 className="pt text-[28px] font-medium">Talie</h1>
      <p className="mb-4 text-[13px] text-ink-3 tnum">
        {decks.length} {plural(decks.length, "talia", "talie", "talii")} · {words}{" "}
        {plural(words, "słowo", "słowa", "słów")}
        {finished > 0 && ` · ukończone: ${finished}`}
      </p>
      <div className="grid gap-2">
        {decks.map((deck) => {
          const done = deck.total > 0 && deck.learned >= deck.total;
          const pct = deck.total ? Math.round((deck.learned / deck.total) * 100) : 0;
          return (
            <Link
              key={deck.id}
              to={`/talie/${deck.id}`}
              className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 shadow-card transition active:scale-[0.99] hover:border-accent-line"
            >
              <span
                className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-surface-2 text-[22px]"
                aria-hidden="true"
              >
                {deck.icon ?? "·"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{deck.name}</span>
                <span className="mt-1 block">
                  <DeckBar deck={deck} />
                </span>
                <span className="mt-1 block text-[12px] text-ink-3 tnum">
                  {deck.learned} z {deck.total} {plural(deck.total, "słowa", "słów", "słów")}
                  {deck.due > 0 && (
                    <>
                      {" · "}
                      <span className="font-semibold text-accent">{deck.due} na dziś</span>
                    </>
                  )}
                </span>
              </span>
              {done ? (
                <span
                  className="grid h-8 w-8 flex-none place-items-center rounded-full bg-gold text-white"
                  aria-label="Talia ukończona"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5.5 12.5 4 4 9-9.5" />
                  </svg>
                </span>
              ) : (
                <span className="w-9 flex-none text-right text-[12.5px] font-bold text-ink-2 tnum">{pct}%</span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function DeckBar({ deck }: { deck: Deck }) {
  const learned = deck.total ? (deck.learned / deck.total) * 100 : 0;
  const due = deck.total ? (deck.due / deck.total) * 100 : 0;
  return (
    <div className="flex h-[6px] overflow-hidden rounded-full bg-surface-3">
      <span className="block h-full bg-good" style={{ width: `${learned}%` }} />
      <span className="block h-full bg-accent" style={{ width: `${due}%` }} />
    </div>
  );
}

export function DeckDetailPage() {
  const { deckId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const begin = useSession((s) => s.begin);

  const query = useQuery({
    queryKey: ["deck", deckId],
    queryFn: () => api.get<DeckDetail>(`/api/decks/${deckId}`),
    enabled: Boolean(deckId),
  });

  const start = useMutation({
    mutationFn: async () => {
      const existing = await api.get<StudySession | null>("/api/study/sessions/active");
      if (existing) await api.post(`/api/study/sessions/${existing.id}/abandon`);
      return api.post<StudySession>("/api/study/sessions", { deck_ids: [deckId] });
    },
    onSuccess: (session) => {
      begin(session);
      queryClient.invalidateQueries({ queryKey: ["active-session"] });
      navigate("/nauka");
    },
  });

  if (query.isLoading) return <Spinner />;
  if (!query.data) return <EmptyState title="Nie ma takiej talii" action={{ label: "Wróć do talii", to: "/talie" }} />;

  const deck = query.data;
  // Talia „A1" złożona z samych pozycji A1 nie potrzebuje dwudziestu plakietek
  // z napisem A1.
  const mixedLevels = new Set(deck.items.map((item) => item.cefr_level)).size > 1;
  const error =
    start.error instanceof ApiError
      ? start.error.code === "NOTHING_TO_STUDY"
        ? "W tej talii nie ma teraz nic do powtórzenia."
        : start.error.message
      : null;

  return (
    <div className="px-4 pt-4">
      <Link to="/talie" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2">
        <span aria-hidden="true">←</span> Talie
      </Link>
      <h1 className="pt mb-3 text-[28px] font-medium leading-tight">
        {deck.icon && <span className="mr-1.5">{deck.icon}</span>}
        {deck.name}
      </h1>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[13.5px] text-ink-2">Postęp talii</div>
            <div className="mt-0.5 text-2xl font-bold tnum">
              {deck.learned} / {deck.total}
            </div>
          </div>
          {deck.cefr_level && <Pill tone="accent">{deck.cefr_level}</Pill>}
        </div>
        {deck.description && (
          // Opis wisiał osobno między kartą a przyciskiem — jedno zdanie bez
          // przynależności. Należy do nagłówka talii, więc siedzi w tej karcie.
          <p className="mt-2.5 border-t border-line pt-2.5 text-[13px] text-ink-2">
            {deck.description}
          </p>
        )}
        <div className="mt-3">
          <DeckBar deck={deck} />
        </div>
        <div className="mt-2 text-[11px] text-ink-3 tnum">
          {deck.learned} znanych · {deck.due} na dziś · {deck.untouched} jeszcze nieruszonych
        </div>
      </Card>



      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      <div className="mt-3">
        <Button onClick={() => start.mutate()} disabled={start.isPending}>
          {start.isPending ? "Przygotowuję…" : "Ucz się z tej talii"}
        </Button>
      </div>

      <Label className="mb-2 mt-5">Słowa</Label>
      <div className="grid gap-2">
        {deck.items.map((item) => (
          <ItemRow key={item.id} item={item} showLevel={mixedLevels} />
        ))}
      </div>
    </div>
  );
}
