import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "@/api/client";
import type { StudySession } from "@/api/types";
import { Feedback, TaskRenderer } from "@/components/TaskRenderer";
import type { AnswerEvent } from "@/components/TaskRenderer";
import { Spinner, TopBar } from "@/components/ui";
import { useAuth } from "@/store/auth";
import { useSession } from "@/store/session";

const MODE_LABELS: Partial<Record<string, string>> = {
  matching: "Rozgrzewka",
  cloze: "W kontekście",
  word_bank: "Szyk zdania",
  typing: "Z pamięci",
  listening: "Ze słuchu",
  translate_ai: "Przetłumacz zdanie",
};

/** W rundzie utrwalającej nie ma terminu ani „liczy się jako trudne”. */
function retrySummary(feedback: { isCorrect: boolean; match?: string; diff?: string; correctAnswer: string }) {
  if (!feedback.isCorrect) return undefined;
  return feedback.match === "accent" || feedback.match === "typo"
    ? `Poprawnie: ${feedback.diff ?? feedback.correctAnswer}.`
    : "Przypomniane. Sprawdzimy znowu w kolejnych powtórkach.";
}

export function StudyPage() {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const {
    session,
    position,
    retry,
    feedback,
    error,
    online,
    begin,
    current,
    answer,
    next,
    flush,
    finish: closeSession,
  } = useSession();
  const [loading, setLoading] = useState(!session);
  const [finishing, setFinishing] = useState(false);

  // Deep link or refresh: pick the open session back up from the server.
  // Sesja zapisana lokalnie ma pierwszeństwo — jeśli jest, nie pytamy serwera
  // i ekran działa tak samo bez zasięgu.
  useEffect(() => {
    if (session) return;
    let cancelled = false;
    (async () => {
      try {
        const active = await api.get<StudySession | null>("/api/study/sessions/active");
        if (cancelled) return;
        if (active && active.tasks.length > 0) begin(active);
        else navigate("/", { replace: true });
      } catch {
        if (!cancelled) navigate("/", { replace: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, begin, navigate]);

  const task = current();

  // Po długiej karcie, którą trzeba było przewinąć, następne pytanie ma się
  // zaczynać od góry.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [position, retry.length]);

  async function finish() {
    if (!session || finishing) return;
    setFinishing(true);
    // Zamknięcie sesji dosyła kolejkę i pyta serwer o podsumowanie; bez
    // połączenia zwraca wynik policzony na miejscu, a resztę dosyła później.
    const summary = await closeSession();
    navigate("/podsumowanie", { replace: true, state: summary });
  }

  // Every question answered — wrap the session up.
  useEffect(() => {
    if (session && !task && !feedback && !loading) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, task, feedback, loading]);

  async function leave() {
    // W rundzie utrwalającej wszystko jest już odpowiedziane, więc wyjście
    // zamyka sesję. Otwarta blokowałaby rozpoczęcie następnej.
    if (task?.retry) return finish();
    await flush();
    navigate("/", { replace: true });
  }

  if (loading || !session) return <Spinner label="Przygotowuję sesję…" />;
  if (!task && !feedback) return <Spinner label="Podsumowuję…" />;

  const total = session.planned_count || session.tasks.length;
  const done = Math.min(position + (feedback ? 1 : 0), total);

  function onAnswer(event: AnswerEvent) {
    void answer(
      {
        index: 0,
        rating: event.rating,
        selected_index: event.selectedIndex,
        user_answer: event.userAnswer,
        pairs: event.pairs,
      },
      {
        isCorrect: event.isCorrect,
        correctAnswer: event.correctAnswer,
        match: event.match,
        diff: event.diff,
        summary: event.summary,
        heading: event.heading,
      },
    );
  }

  // Wymowa przy informacji zwrotnej. Przy ćwiczeniach z luką słucha się całego
  // zdania, nie wyrwanego słowa — dopiero w zdaniu słychać, jak ono brzmi.
  //
  // Nic tu nie odtwarza się samo. Wcześniej robiło to przy ćwiczeniach
  // produkcyjnych i wychodziło z tego podwójne odtworzenie tego samego słowa:
  // raz przy odsłonięciu karty, raz przy ocenie. Przycisk wystarczy — kto chce
  // usłyszeć, tapie.
  const speakOnFeedback =
    task && task.mode !== "matching"
      ? task.mode === "cloze" && task.example
        ? { text: task.example.pt, url: task.audio?.example }
        : { text: task.pt, url: task.audio?.pt, slowUrl: task.audio?.pt_slow }
      : undefined;

  // Rozbiera się to samo, co się odtwarza — czyli zawsze stronę portugalską.
  // Przy rozpoznawaniu poprawną odpowiedzią jest polskie tłumaczenie, a w nim
  // nie ma czego stukać; przy dopasowywaniu par nie ma jednego zwrotu.
  const breakdownOnFeedback =
    task && speakOnFeedback ? { itemId: task.item_id, text: speakOnFeedback.text } : undefined;

  // Przy fiszce skojarzenia są już na jej odwrocie; przy dobrej odpowiedzi na
  // znane słowo tylko by rozpraszały.
  const showLinks = !!task && task.mode !== "flashcard" && !!feedback && (!feedback.isCorrect || task.is_new);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="safe-top px-5">
        <TopBar
          area="nauka"
          value={total ? done / total : 0}
          right={task?.retry ? `jeszcze ${retry.length}` : `${Math.min(position + 1, total)}/${total}`}
          onClose={() => void leave()}
          closeLabel="Przerwij sesję"
        />
      </div>

      {(error || !online) && (
        <div className="mx-5 mb-2 flex items-center gap-2 rounded-xl bg-warm-soft px-3.5 py-2.5 text-[14px] text-ink">
          <span aria-hidden="true">✈</span>
          {error ?? "Brak połączenia — ucz się dalej, postęp zapisuje się na urządzeniu."}
        </div>
      )}

      <div className="flex flex-1 flex-col px-5 pb-4 lg:pb-8">
        {task && (
          <>
            <span className="mb-3 self-start rounded-full bg-rio-soft px-3 py-1 text-[13px] font-semibold text-rio-deep">
              {task.retry ? "Utrwalenie" : MODE_LABELS[task.mode] ??
                (task.is_new
                  ? "Nowe słowo"
                  : task.direction === "recognition"
                    ? "Rozpoznawanie"
                    : "Produkcja")}
            </span>
            {task.retry && !feedback && (
              <p className="mb-3 text-[15px] text-ink-2">
                Nowe słowa i pomyłki wracają, aż je sobie przypomnisz. Terminy powtórek się nie zmienią.
              </p>
            )}
            <TaskRenderer
              task={task}
              locked={feedback !== null}
              accentStrict={settings?.accent_strict}
              autoPlay={settings?.autoplay_audio}
              onAnswer={onAnswer}
            />
          </>
        )}

        {feedback && (
          <Feedback
            isCorrect={feedback.isCorrect}
            correctAnswer={feedback.correctAnswer}
            nextDueLabel={feedback.nextDueLabel}
            note={feedback.note}
            match={feedback.match}
            diff={feedback.diff}
            summary={task?.retry ? retrySummary(feedback) : feedback.summary}
            links={showLinks ? task?.links : undefined}
            opposites={showLinks ? task?.opposites : undefined}
            heading={feedback.heading}
            compact={task?.mode === "flashcard"}
            reply={feedback.reply}
            speak={speakOnFeedback}
            breakdown={breakdownOnFeedback}
            explain={
              feedback.userAnswer && feedback.itemId
                ? {
                    itemId: feedback.itemId,
                    userAnswer: feedback.userAnswer,
                    expected: feedback.correctAnswer,
                  }
                : undefined
            }
            onNext={next}
          />
        )}
      </div>
    </div>
  );
}
