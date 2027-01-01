import type { AnswerPayload, MatchPair, Task } from "@/api/types";

/**
 * Runda „Utrwalenie” na koniec sesji.
 *
 * Nowe słowa i pomyłki wracają, aż raz zostaną przypomniane poprawnie. Jedno
 * trafienie wystarcza: przy późniejszych powtórkach dodatkowe trafienia
 * z pierwszego dnia przestają mieć znaczenie (Vaughn, Dunlosky i Rawson 2016,
 * doi:10.3758/s13421-016-0606-y).
 *
 * Runda żyje tylko na urządzeniu i nie rusza harmonogramu: przypomnienie po
 * kilku minutach nie mówi, czy słowo zostanie do jutra.
 */
export interface RetryEntry {
  task: Task;
  attempts: number;
}

/** Po tylu próbach słowo odpuszczamy — i tak wróci w następnej sesji. */
export const MAX_ATTEMPTS = 3;
/** Numery pytań rundy nie mogą zderzyć się z numerami z serwera. */
const RETRY_INDEX = 100_000;
const EASY = 4;

const key = (task: Pick<Task, "item_id" | "direction">) => `${task.item_id}|${task.direction}`;

function recallTask(task: Task): Task {
  // Luka i układanie zdania już są przypominaniem — pytamy tak samo.
  if (["typing", "cloze", "word_bank"].includes(task.mode)) return { ...task, retry: true };
  if (task.direction === "production")
    return { ...task, mode: "typing", question: task.pl, expected: task.pt, alternatives: [], retry: true };
  return { ...task, mode: "flashcard", front: task.pt, back: task.pl, intervals: undefined, retry: true };
}

function pairTasks(task: Task, answers: MatchPair[] = []): Task[] {
  const missed = new Set(answers.filter((pair) => !pair.is_correct).map((pair) => pair.item_id));
  return (task.pairs ?? [])
    .filter((pair) => missed.has(pair.item_id))
    .map((pair) =>
      recallTask({
        ...task,
        item_id: pair.item_id,
        pt: pair.pt,
        pl: pair.pl,
        pairs: undefined,
        audio: pair.audio ? { pt: pair.audio } : undefined,
      }),
    );
}

/** Kolejka rundy po jednej odpowiedzi z właściwej sesji. */
export function queueRetry(
  queue: RetryEntry[],
  task: Task,
  payload: Pick<AnswerPayload, "rating" | "pairs">,
  isCorrect: boolean,
): RetryEntry[] {
  let wanted: Task[] = [];
  if (task.mode === "matching") wanted = pairTasks(task, payload.pairs);
  // „Łatwe” przy nowym słowie znaczy, że było znane wcześniej.
  else if (!isCorrect || (task.is_new && payload.rating !== EASY)) wanted = [recallTask(task)];
  const out = [...queue];
  for (const entry of wanted) {
    if (out.some((known) => key(known.task) === key(entry))) continue;
    out.push({ task: { ...entry, index: RETRY_INDEX + entry.index * 100 + out.length }, attempts: 0 });
  }
  return out;
}

/** Kolejka po odpowiedzi na jej pierwsze pytanie: trafione wypada, chybione idzie na koniec. */
export function advanceRetry(queue: RetryEntry[], isCorrect: boolean): RetryEntry[] {
  const [head, ...rest] = queue;
  if (!head) return queue;
  const attempts = head.attempts + 1;
  if (isCorrect || attempts >= MAX_ATTEMPTS) return rest;
  // Nowy numer, bo po nim ekran poznaje, że to świeże pytanie — także wtedy,
  // gdy w kolejce zostało tylko to jedno.
  return [...rest, { task: { ...head.task, index: head.task.index + 1_000_000 }, attempts }];
}
