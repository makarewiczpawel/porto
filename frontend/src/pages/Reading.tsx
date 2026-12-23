/** Czytanki: półka z tekstami i czytnik zdanie po zdaniu. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import { playToEnd, say, stop, unlockAudio } from "@/api/speech";
import type { Reading, ReadingCard } from "@/api/types";
import { Cover } from "@/components/scene/Cover";
import { MicButton, PlayIcon, PlayOwn, SpokenSentence, useSpeechCheck, verdict } from "@/components/SpeechCheck";
import { TappableText } from "@/components/WordBubble";
import { points } from "@/components/motivation";
import { Button, EmptyState, ErrorNote, Label, Spinner, TopBar, cx, plural } from "@/components/ui";

export function ReadingListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("A1");
  const query = useQuery({ queryKey: ["readings"], queryFn: () => api.get<{ readings: ReadingCard[] }>("/api/reading") });

  const create = useMutation({
    mutationFn: () => api.post<{ id: string }>("/api/reading/generate", { topic, level }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: ["readings"] });
      navigate(`/czytaj/${id}`);
    },
  });

  if (query.isLoading) return <Spinner />;
  const readings = query.data?.readings ?? [];
  const next = readings.find((r) => !r.done);

  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <h1 className="display text-[36px] lg:text-[44px]">Czytaj</h1>
      <p className="mt-1.5 max-w-[46ch] text-[16px] text-ink-2">
        Krótkie historie po portugalsku. Każde zdanie można usłyszeć, przetłumaczyć i przeczytać na głos.
      </p>
      {query.isError && (
        <div className="mt-5">
          <ErrorNote>Nie udało się pobrać czytanek. Sprawdź połączenie.</ErrorNote>
        </div>
      )}

      {next && (
        <Link to={`/czytaj/${next.id}`} className="mt-6 block overflow-hidden rounded-3xl bg-vinho text-white transition hover:brightness-110 lg:flex">
          <Cover scene={next.scene} className="h-[190px] w-full lg:h-[240px] lg:w-[46%]" />
          <span className="block p-5 lg:self-center lg:p-9">
            <span className="display block text-[27px] lg:text-[34px]">{next.title_pt}</span>
            <span className="mt-1 block text-[16px] text-white/90">{next.title_pl}</span>
            <span className="mt-4 inline-block rounded-2xl bg-white px-5 py-2.5 text-[16px] font-semibold text-vinho">Czytaj teraz</span>
          </span>
        </Link>
      )}

      <Label className="mt-8">Wszystkie teksty</Label>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
        {readings.filter((r) => r.id !== next?.id).map((reading) => (
          <li key={reading.id}>
            <Link to={`/czytaj/${reading.id}`} className="group block">
              <span className="relative block overflow-hidden rounded-2xl">
                <Cover scene={reading.scene} className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.04]" />
                {reading.done && (
                  <span className="absolute right-2 top-2 rounded-lg bg-good px-2 py-0.5 text-[13px] font-semibold text-white">Przeczytane</span>
                )}
              </span>
              <span className="mt-2 block text-[16.5px] font-semibold leading-tight">{reading.title_pt}</span>
              <span className="mt-0.5 block text-[14.5px] leading-snug text-ink-2">{reading.title_pl}</span>
              <span className="mt-0.5 block text-[14px] text-ink-3 tnum">
                {reading.level}, {reading.words} {plural(reading.words, "słowo", "słowa", "słów")}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-10 rounded-3xl bg-vinho-soft p-5 lg:max-w-[640px] lg:p-7">
        <h2 className="display text-[23px]">Nowa historia z Twoich słów</h2>
        <p className="mt-1 text-[15px] text-ink-2">Sztuczna inteligencja napisze tekst z użyciem słów, których się uczysz.</p>
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <label className="grid gap-1.5">
            <span className="text-[14px] font-semibold text-ink-2">O czym? Można zostawić puste</span>
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              maxLength={200}
              placeholder="np. pies na plaży"
              className="w-full rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-3 text-[16px] outline-none focus:border-vinho"
            />
          </label>
          <div className="flex gap-2" role="group" aria-label="Poziom">
            {[
              ["A1", "prosto"],
              ["A2", "trochę trudniej"],
              ["B1", "trudno"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={level === value}
                onClick={() => setLevel(value)}
                className={cx("flex-1 rounded-xl px-2 py-2.5 text-[15px] font-semibold", level === value ? "bg-vinho text-white" : "bg-surface")}
              >
                {label}
              </button>
            ))}
          </div>
          {create.isError && (
            <ErrorNote>{create.error instanceof ApiError ? create.error.message : "Nie udało się napisać tekstu. Spróbuj za chwilę."}</ErrorNote>
          )}
          <Button type="submit" area="czytaj" disabled={create.isPending}>
            {create.isPending ? "Piszę, to potrwa do minuty…" : "Napisz historię"}
          </Button>
        </form>
      </section>
    </div>
  );
}

// ── czytnik ──────────────────────────────────────────────────────────────
export function ReaderPage() {
  const { readingId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["reading", readingId],
    queryFn: () => api.get<Reading>(`/api/reading/${readingId}`),
    staleTime: Infinity,
  });
  const [phase, setPhase] = useState<"text" | "questions">("text");
  const remove = useMutation({
    mutationFn: () => api.del(`/api/reading/${readingId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["readings"] });
      navigate("/czytaj");
    },
  });

  useEffect(() => () => stop(), []);

  if (query.isLoading) return <Spinner label="Otwieram czytankę…" />;
  if (!query.data) {
    return <EmptyState title="Nie ma takiej czytanki" action={{ label: "Wróć do czytanek", to: "/czytaj" }} />;
  }
  const reading = query.data;
  if (phase === "questions") return <Questions reading={reading} />;
  const mine = /^[0-9a-f-]{36}$/.test(reading.id);
  return (
    <Text
      reading={reading}
      onDone={() => setPhase("questions")}
      onRemove={mine ? () => window.confirm("Usunąć tę historię?") && remove.mutate() : undefined}
    />
  );
}

function Text({ reading, onDone, onRemove }: { reading: Reading; onDone: () => void; onRemove?: () => void }) {
  const [active, setActive] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [translated, setTranslated] = useState(false);
  const run = useRef(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const canPlay = reading.sentences.every((s) => s.audio);

  useEffect(() => () => void (run.current += 1), []);

  function halt() {
    run.current += 1;
    stop();
    setPlaying(false);
  }

  /** Cały tekst po kolei; podświetla się zdanie, które właśnie słychać. */
  async function playAll() {
    unlockAudio();
    const id = ++run.current;
    setPlaying(true);
    for (let i = active ?? 0; i < reading.sentences.length; i++) {
      setActive(i);
      refs.current[i]?.scrollIntoView({ block: "center", behavior: "smooth" });
      const finished = await playToEnd(reading.sentences[i].audio!);
      if (!finished || run.current !== id) break;
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      if (run.current !== id) return;
    }
    if (run.current === id) setPlaying(false);
  }

  const sentence = active === null ? null : reading.sentences[active];
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="relative">
        <Cover scene={reading.scene} className="h-[210px] w-full lg:mt-6 lg:h-[260px] lg:rounded-3xl" />
        <Link
          to="/czytaj"
          aria-label="Wróć do czytanek"
          className="absolute left-4 top-[max(env(safe-area-inset-top),1rem)] grid h-11 w-11 place-items-center rounded-full bg-surface lg:top-10"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m14.5 6-6 6 6 6" />
          </svg>
        </Link>
      </div>

      <article className="flex-1 px-5 pb-6 pt-6">
        <h1 className="display text-[32px]">{reading.title_pt}</h1>
        <p className="mt-1 text-[16px] text-ink-2">{reading.title_pl}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {canPlay && (
            <button
              type="button"
              onClick={() => (playing ? halt() : void playAll())}
              className="inline-flex items-center gap-2 rounded-xl bg-vinho px-4 py-2.5 text-[16px] font-semibold text-white"
            >
              {playing ? <span className="h-3.5 w-3.5 rounded-[3px] bg-white" /> : <PlayIcon />}
              {playing ? "Zatrzymaj" : "Słuchaj całości"}
            </button>
          )}
          <button
            type="button"
            aria-pressed={translated}
            onClick={() => setTranslated((v) => !v)}
            className={cx("rounded-xl px-4 py-2.5 text-[16px] font-semibold", translated ? "bg-ink text-white" : "bg-surface")}
          >
            {translated ? "Ukryj polski" : "Pokaż polski"}
          </button>
        </div>
        <p className="mt-4 text-[15px] text-ink-2">Dotknij zdania, żeby je usłyszeć, zrozumieć i powtórzyć.</p>

        <div className="mt-3">
          {reading.sentences.map((s, i) => (
            <button
              key={i}
              ref={(node) => {
                refs.current[i] = node;
              }}
              type="button"
              aria-pressed={active === i}
              onClick={() => {
                halt();
                setActive(active === i ? null : i);
                if (active !== i) void say(s.pt, { url: s.audio });
              }}
              className={cx(
                "-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1.5 text-left transition-colors",
                active === i ? "bg-vinho-soft" : "hover:bg-surface-2",
              )}
            >
              <span className="pt block text-[20px] font-medium leading-[1.55]">{s.pt}</span>
              {translated && <span className="block pb-1 text-[15.5px] text-ink-2">{s.pl}</span>}
            </button>
          ))}
        </div>

        <div className="mt-8">
          <Button area="czytaj" onClick={() => (halt(), onDone())}>
            Przeczytane, sprawdź mnie
          </Button>
          {onRemove && (
            <Button variant="quiet" className="mt-1" onClick={onRemove}>
              Usuń tę historię
            </Button>
          )}
        </div>
      </article>

      {sentence && !playing && (
        <SentencePanel key={active} reading={reading} sentence={sentence} onClose={() => (halt(), setActive(null))} />
      )}
    </div>
  );
}

/** Wszystko o jednym zdaniu: znaczenie, słowa, wymowa i własne nagranie. */
function SentencePanel({ reading, sentence, onClose }: { reading: Reading; sentence: Reading["sentences"][number]; onClose: () => void }) {
  const speech = useSpeechCheck(sentence.pt);
  const [speaking, setSpeaking] = useState(false);
  const check = speech.result?.check ?? null;
  return (
    <section
      aria-label="Wybrane zdanie"
      className="safe-bottom sticky bottom-0 z-10 rounded-t-3xl bg-surface px-5 pb-4 pt-4 shadow-[0_-10px_40px_-16px_rgb(19_36_60/0.45)] lg:bottom-4 lg:rounded-3xl lg:pb-5"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {check ? (
            <SpokenSentence text={sentence.pt} check={check} className="block text-[20px] leading-relaxed" />
          ) : (
            <TappableText text={sentence.pt} path={`/api/reading/${reading.id}/breakdown`} className="pt text-[20px] leading-relaxed" />
          )}
          <p className="mt-0.5 text-[16px] text-ink-2">{sentence.pl}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Zamknij" className="-mr-2 -mt-1 grid h-10 w-10 flex-none place-items-center rounded-full text-ink-2 hover:bg-surface-2">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      {check && <p className="display mt-3 text-[20px]">{verdict(check.score).title}</p>}
      {speech.result && !check && <p className="mt-3 text-[15px] text-ink-2">Nie udało się sprawdzić nagrania. Posłuchaj siebie.</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void say(sentence.pt, { url: sentence.audio })} className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-line-strong px-3.5 py-2 text-[15px] font-medium">
          <PlayIcon /> Lektor
        </button>
        {speech.result && <PlayOwn recording={speech.result.recording} />}
        {speech.supported && !speaking && (
          <button type="button" onClick={() => setSpeaking(true)} className="rounded-xl bg-telha px-3.5 py-2 text-[15px] font-semibold text-white">
            Przeczytaj na głos
          </button>
        )}
      </div>
      {speaking && (
        <div className="mt-1">
          <MicButton speech={speech} size={68} />
        </div>
      )}
      {!check && !speaking && <p className="mt-2.5 text-[14px] text-ink-3">Dotknij słowa w tym zdaniu, żeby poznać jego znaczenie.</p>}
    </section>
  );
}

// ── pytania ──────────────────────────────────────────────────────────────
function Questions({ reading }: { reading: Reading }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [result, setResult] = useState<{ xp_gained: number; counted: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const sent = useRef(false);
  // Klamry są potrzebne: w nowszych przeglądarkach scrollTo zwraca obietnicę,
  // a React wziąłby ją za funkcję sprzątającą.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const question = reading.questions[index];
  const truth = question ? question.options[question.answer] : "";
  const options = useMemo(() => (question ? [...question.options].sort((a, b) => hash(a) - hash(b)) : []), [question]);
  const finished = index >= reading.questions.length;

  useEffect(() => {
    if (!finished || sent.current) return;
    sent.current = true;
    api
      .post<{ xp_gained: number; counted: boolean }>(`/api/reading/${reading.id}/done`, { correct })
      .then((response) => {
        setResult(response);
        void queryClient.invalidateQueries({ queryKey: ["motivation"] });
        void queryClient.invalidateQueries({ queryKey: ["readings"] });
      })
      .catch(() => setFailed(true));
  }, [finished, correct, queryClient, reading.id]);

  if (finished) {
    return (
      <div className="safe-top-lg safe-bottom flex min-h-dvh flex-col px-5">
        <div className="overflow-hidden rounded-[28px] bg-vinho text-center text-white">
          <Cover scene={reading.scene} className="h-[180px] w-full" />
          <div className="px-6 py-7">
            <h1 className="display text-[32px]">{correct === reading.questions.length ? "Wszystko jasne!" : "Przeczytane!"}</h1>
            <p className="mt-2 text-[17px]">
              {correct} z {reading.questions.length} odpowiedzi dobrze
            </p>
          </div>
        </div>
        {result && (
          <p className="mt-4 text-center text-[16px] font-semibold text-good">
            {result.counted ? `+${result.xp_gained} ${points(result.xp_gained)}` : "Ta czytanka dała już dziś punkty"}
          </p>
        )}
        {failed && <p className="mt-4 text-center text-[15px] text-ink-2">Brak połączenia, więc wynik się nie zapisał.</p>}
        <div className="mt-auto grid gap-2 pb-4 pt-8">
          <Button area="czytaj" onClick={() => navigate("/czytaj")}>
            Wybierz następną
          </Button>
          <Button variant="quiet" onClick={() => navigate("/")}>
            Wróć do „Dziś”
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <TopBar area="czytaj" value={index / reading.questions.length} right={`${index + 1}/${reading.questions.length}`} onClose={() => navigate("/czytaj")} />
      <div className="flex flex-1 flex-col justify-center py-6">
        <h1 className="pt text-[27px] leading-snug">{question.pt}</h1>
        {picked && <p className="mt-1.5 text-[16px] text-ink-2">{question.pl}</p>}
        <div className="mt-7 grid gap-2.5">
          {options.map((option) => {
            const right = picked !== null && option === truth;
            const wrong = picked === option && option !== truth;
            return (
              <button
                key={option}
                type="button"
                disabled={picked !== null}
                onClick={() => {
                  setPicked(option);
                  if (option === truth) setCorrect((n) => n + 1);
                }}
                className={cx(
                  "pt rounded-2xl px-5 py-4 text-left text-[18px] transition-colors",
                  right ? "bg-good text-white" : wrong ? "bg-bad text-white" : "bg-surface",
                  picked !== null && !right && !wrong && "opacity-55",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>
      <div className="min-h-[76px] pb-4">
        {picked !== null && (
          <Button
            area="czytaj"
            autoFocus
            onClick={() => {
              setPicked(null);
              setIndex(index + 1);
            }}
          >
            Dalej
          </Button>
        )}
      </div>
    </div>
  );
}

/** Stała, ale nieoczywista kolejność odpowiedzi — bez skakania przy odświeżeniu. */
function hash(text: string): number {
  let value = 7;
  for (const char of text) value = (value * 31 + char.codePointAt(0)!) % 9973;
  return value;
}
