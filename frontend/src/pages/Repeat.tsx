/**
 * „Powtarzaj” — zdanie od lektora, a potem własnym głosem.
 *
 * Najpierw słychać, dopiero na życzenie widać: powtarzanie z kartki to
 * czytanie, a tu chodzi o ucho. Wynik wpisuje się do tej samej puli co
 * „Pytania lektora”, więc rośnie jedna odznaka „Na głos”.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { api } from "@/api/client";
import { say, stop } from "@/api/speech";
import type { RepeatSet } from "@/api/types";
import { MicButton, PlayOwn, SpokenSentence, useSpeechCheck, verdict } from "@/components/SpeechCheck";
import { Button, EmptyState, Spinner, TopBar, newId } from "@/components/ui";
import { SpokenSummary, saveSpoken } from "./Speak";

export function RepeatPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [round, setRound] = useState(0);
  const query = useQuery({
    queryKey: ["repeat", round],
    queryFn: () => api.get<RepeatSet>("/api/speaking/repeat?count=8"),
    staleTime: Infinity,
    gcTime: 0,
  });
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [counts, setCounts] = useState({ good: 0, almost: 0, bad: 0 });
  const [gained, setGained] = useState<number | null>(null);
  const roundId = useRef(newId());
  // Najlepsza próba tego zdania — powtarzanie ma się opłacać, nie karać.
  const best = useRef<number | null>(null);

  const sentences = query.data?.sentences ?? [];
  const sentence = sentences[index];
  const speech = useSpeechCheck(sentence?.pt ?? "");
  const check = speech.result?.check ?? null;

  const listen = useCallback(
    (rate = 1) => sentence && void say(sentence.pt, { url: sentence.audio, rate }),
    [sentence],
  );

  useEffect(() => () => stop(), []);
  useEffect(() => {
    if (!sentence) return;
    best.current = null;
    // Bez nagrania zdanie trzeba od razu pokazać — nie ma czego powtórzyć.
    setShown(!sentence.audio);
    const timer = window.setTimeout(() => listen(), 300);
    return () => window.clearTimeout(timer);
  }, [sentence, listen]);
  useEffect(() => {
    if (check) best.current = Math.max(best.current ?? 0, check.score);
  }, [check]);

  const done = sentences.length > 0 && index >= sentences.length;
  useEffect(() => {
    if (!done || gained !== null) return;
    if (counts.good + counts.almost + counts.bad === 0) return;
    void saveSpoken(roundId.current, counts).then((xp) => {
      setGained(xp);
      void queryClient.invalidateQueries({ queryKey: ["motivation"] });
    });
  }, [done, gained, counts, queryClient]);

  if (query.isLoading) return <Spinner label="Przygotowuję zdania i nagrania…" />;
  if (sentences.length === 0) {
    return (
      <div className="safe-top-lg px-5">
        <EmptyState
          title={query.isError ? "Brak połączenia" : "Nie ma jeszcze zdań"}
          hint={query.isError ? "Ćwiczenia na głos potrzebują internetu." : "Poznaj kilka słów w zwykłej nauce i wróć tutaj."}
          action={{ label: "Wróć", to: "/mow" }}
        />
      </div>
    );
  }

  function next(grade?: "good" | "almost" | "bad") {
    stop();
    const result = grade ?? (best.current === null ? null : verdict(best.current).grade);
    if (result) setCounts((c) => ({ ...c, [result]: c[result] + 1 }));
    setIndex((n) => n + 1);
  }

  /** Przerwanie w połowie zapisuje to, co już zostało powiedziane. */
  function leave() {
    stop();
    const last = best.current === null ? null : verdict(best.current).grade;
    const total = last ? { ...counts, [last]: counts[last] + 1 } : counts;
    if (total.good + total.almost + total.bad > 0) {
      void saveSpoken(roundId.current, total).then(() => queryClient.invalidateQueries({ queryKey: ["motivation"] }));
    }
    navigate("/mow");
  }

  if (!sentence) {
    const nothing = counts.good + counts.almost + counts.bad === 0;
    return (
      <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-5">
        {nothing ? (
          <h1 className="display mt-6 text-[34px]">Tym razem bez nagrań</h1>
        ) : (
          <SpokenSummary {...counts} gained={gained} />
        )}
        <div className="mt-auto grid gap-2 pb-4 pt-8">
          <Button
            area="mow"
            onClick={() => {
              roundId.current = newId();
              setCounts({ good: 0, almost: 0, bad: 0 });
              setGained(null);
              setIndex(0);
              setRound((n) => n + 1);
            }}
          >
            Następne zdania
          </Button>
          <Button variant="quiet" onClick={() => navigate("/mow")}>
            Gotowe
          </Button>
        </div>
      </div>
    );
  }

  const revealed = shown || speech.result !== null;
  return (
    <div className="safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <TopBar area="mow" value={index / sentences.length} right={`${index + 1}/${sentences.length}`} onClose={leave} />

      <div className="flex flex-1 flex-col justify-center py-4 text-center">
        <div className="rounded-[28px] bg-telha-soft px-5 py-8">
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => listen()}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-telha px-5 py-3 text-[17px] font-semibold text-white active:scale-[.98]"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
              </svg>
              Posłuchaj
            </button>
          </div>
          <div className="mt-6 grid min-h-[104px] content-center">
            {check ? (
              <SpokenSentence text={sentence.pt} check={check} className="text-[26px] leading-relaxed" />
            ) : revealed ? (
              <div className="pt text-[26px] leading-snug">{sentence.pt}</div>
            ) : (
              <button type="button" onClick={() => setShown(true)} className="mx-auto rounded-xl bg-surface px-4 py-2.5 text-[16px] font-medium">
                Pokaż zdanie
              </button>
            )}
            {revealed && <div className="mt-1.5 text-[16px] text-ink-2">{sentence.pl}</div>}
          </div>
        </div>

        <div className="mt-5 min-h-[84px]" aria-live="polite">
          {check ? (
            <>
              <div className="display text-[26px]">{verdict(check.score).title}</div>
              {check.score < 95 && (
                <p className="mt-1 text-[15px] text-ink-2">
                  {check.heard ? (
                    <>
                      Zrozumiano: <span className="pt font-medium text-ink">„{check.heard}”</span>
                    </>
                  ) : (
                    "Nic nie było słychać. Powiedz to głośniej, bliżej telefonu."
                  )}
                </p>
              )}
            </>
          ) : speech.result ? (
            <p className="text-[15px] text-ink-2">Nie udało się sprawdzić nagrania. Posłuchaj siebie i oceń na słuch.</p>
          ) : null}
          {speech.result && (
            <div className="mt-3">
              <PlayOwn recording={speech.result.recording} />
            </div>
          )}
        </div>
      </div>

      <div className="pb-4">
        {speech.supported ? <MicButton speech={speech} /> : <p className="mb-3 text-center text-[15px] text-ink-2">Ta przeglądarka nie nagrywa. Powtórz na głos i oceń się na słuch.</p>}
        {speech.supported && !(speech.result && !check) ? (
          <Button variant={check ? "primary" : "quiet"} area="mow" className="mt-2" onClick={() => next()} disabled={speech.checking || speech.state !== "idle"}>
            {check ? "Dalej" : "Pomiń to zdanie"}
          </Button>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => next("almost")}>
              Prawie
            </Button>
            <Button area="mow" onClick={() => next("good")}>
              Dobrze
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
