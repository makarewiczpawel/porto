export type Direction = "recognition" | "production";
export type Mode =
  | "flashcard"
  | "mcq_pt_pl"
  | "mcq_pl_pt"
  | "typing"
  | "cloze"
  | "matching"
  | "word_bank"
  | "listening"
  | "translate_ai";

export interface User {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
}

export interface Settings {
  daily_goal: number;
  new_per_day: number;
  review_limit: number;
  desired_retention: number;
  enabled_modes: Mode[];
  tts_voice: string;
  tts_speed: number;
  autoplay_audio: boolean;
  accent_strict: boolean;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Example {
  id: string;
  pt: string;
  pl: string;
  audio_url: string | null;
}

/** Adresy nagrań, jakie serwer ma gotowe dla tego zadania. */
export interface TaskAudio {
  /** portugalska strona hasła */
  pt?: string;
  /** to samo, wolniej — pod przytrzymanie głośnika */
  pt_slow?: string;
  /** zdanie przykładowe */
  example?: string;
}

export interface Item {
  id: string;
  type: string;
  pt: string;
  display_pt: string;
  pl: string;
  variant: string;
  part_of_speech: string | null;
  gender: string | null;
  article: string | null;
  plural: string | null;
  ipa: string | null;
  /** Co usłyszysz w odpowiedzi. Puste przy pojedynczych słowach. */
  reply_pt: string | null;
  reply_pl: string | null;
  cefr_level: string;
  notes: string | null;
  links?: WordLink[];
  opposites?: Opposite[];
  source: string;
  verified: boolean;
  audio_url: string | null;
  /** Nagranie odpowiedzi rozmówcy — jej rozpoznanie ze słuchu jest trudniejsze
   *  niż wypowiedzenie własnego zwrotu. */
  reply_audio_url?: string | null;
}

/** Słowo o przeciwnym znaczeniu. */
export interface Opposite {
  pt: string;
  pl: string;
}

/** Skojarzenie portugalskiego słowa z polskim albo angielskim. */
export interface WordLink {
  kind: "similar" | "keyword" | "parts" | "trap";
  lang: "pl" | "en" | "pt";
  word: string;
  note: string | null;
}

export interface CardState {
  direction: Direction;
  state: string;
  due: string;
  reps: number;
  lapses: number;
  suspended: boolean;
}

export interface ItemDetail extends Item {
  examples: Example[];
  cards: CardState[];
  decks: string[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
}

export interface Deck {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  cefr_level: string | null;
  icon: string | null;
  position: number;
  total: number;
  due: number;
  learned: number;
  untouched: number;
}

export interface DeckDetail extends Deck {
  items: Item[];
}

export interface CatchUp {
  /** Ile zaległych powtórek zostało. */
  backlog: number;
  /** Ile ich było, gdy plan ruszał — od tego liczy się przebyta droga. */
  started_from: number;
  done: number;
  /** Porcja na dzisiejszą sesję. */
  today: number;
  days_left: number;
  /** Dzień, na który ma być czysto (ISO). */
  until: string;
  last_day: boolean;
  /** Nawis właśnie zszedł poniżej progu — ostatnie pokazanie kafelka. */
  finished: boolean;
}

export interface QueueSummary {
  due: number;
  new_available: number;
  done_today: number;
  goal: number;
  streak: number;
  goal_met: boolean;
  next_due_at: string | null;
  /** Plan nadrabiania — ustawiony dopiero, gdy zaległości urosły ponad próg. */
  catch_up?: CatchUp | null;
}

export interface Task {
  index: number;
  item_id: string;
  direction: Direction;
  mode: Mode;
  is_new: boolean;
  pt: string;
  pl: string;
  type: string;
  cefr_level: string;
  part_of_speech: string | null;
  notes: string | null;
  /** Brak w sesjach rozpoczętych przed dodaniem skojarzeń. */
  links?: WordLink[];
  opposites?: Opposite[];
  /** Pytanie z rundy „Utrwalenie” — ocenia się je, ale nie wysyła. */
  retry?: boolean;
  example: { pt: string; pl: string } | null;
  /** Spodziewana odpowiedź rozmówcy — tylko przy zwrotach. */
  reply?: { pt: string; pl: string } | null;
  /** multiple choice */
  question?: string;
  options?: string[];
  /** flashcard */
  front?: string;
  back?: string;
  intervals?: Record<string, string>;
  /** typing / cloze / word_bank — needed to grade locally and offline */
  expected?: string;
  alternatives?: string[];
  cloze?: { before: string; answer: string; after: string };
  tokens?: string[];
  extra?: string[];
  /** matching — one question covering several cards */
  pairs?: { item_id: string; pt: string; pl: string; audio?: string | null }[];
  /** wymowa — puste, dopóki nagranie nie powstanie */
  audio?: TaskAudio;
}

export interface StudySession {
  id: string;
  started_at: string;
  planned_count: number;
  completed_count: number;
  tasks: Task[];
}

export interface MatchPair {
  item_id: string;
  is_correct: boolean;
}

export interface AnswerPayload {
  index: number;
  rating?: number;
  selected_index?: number;
  user_answer?: string;
  pairs?: MatchPair[];
  elapsed_ms: number;
}

export interface AnswerResult {
  index: number;
  is_correct: boolean;
  rating: number;
  correct_answer: string;
  next_due: string;
  next_due_label: string;
  match?: "exact" | "accent" | "typo" | "wrong" | null;
  diff?: string | null;
  duplicate: boolean;
}

export interface Mistake {
  item_id: string;
  pt: string;
  pl: string;
  user_answer: string | null;
  mode: Mode;
}

export interface SessionSummary {
  session_id: string;
  completed_count: number;
  correct_count: number;
  accuracy: number;
  new_count: number;
  seconds: number;
  streak: number;
  goal_met: boolean;
  done_today: number;
  goal: number;
  next_due_count: number;
  /** Punkty za tę sesję; brak przy podsumowaniu policzonym bez sieci. */
  xp_gained?: number;
  mistakes: Mistake[];
  /** Policzone lokalnie, bo serwer był nieosiągalny — część pól jest nieznana. */
  offline?: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details: Record<string, unknown> };
}

// ── quizy ─────────────────────────────────────────────────────────────────
export interface Quiz {
  id: string;
  name: string;
  config: {
    deck_ids?: string[];
    cefr_level?: string | null;
    count?: number;
    modes?: Mode[];
    time_limit_s?: number | null;
  };
  created_at: string;
  last_score: number | null;
}

export interface QuizAttempt {
  id: string;
  name: string;
  started_at: string;
  time_limit_s: number | null;
  questions: Task[];
}

export interface QuizMistake {
  item_id: string;
  pt: string;
  pl: string;
  user_answer: string | null;
  mode: Mode;
  skipped: boolean;
}

export interface QuizResult {
  attempt_id: string;
  name: string;
  score: number;
  total: number;
  correct: number;
  seconds: number;
  previous_score: number | null;
  mistakes: QuizMistake[];
  /** Ustawione tylko dla testu poziomującego. */
  placement?: PlacementResult;
}

export interface QuizHistoryEntry {
  attempt_id: string;
  quiz_id: string | null;
  name: string;
  score: number;
  finished_at: string | null;
  total: number;
}

export interface Voice {
  name: string;
  gender: string | null;
  quality: string;
}

export interface AudioUsage {
  configured: boolean;
  chars_this_month: number;
  monthly_limit: number;
  remaining: number;
  clips_stored: number;
  bytes_stored: number;
}

/** Ile nagrań dla wybranego głosu już istnieje. */
export interface AudioCoverage {
  voice: string;
  planned: number;
  present: number;
  missing: number;
  complete: boolean;
}

export interface SynthesizeBatch {
  done: number;
  failed: number;
  remaining: number;
  error: string | null;
}

export interface ImportRow {
  line: number;
  pt: string;
  pl: string;
  type: string;
  cefr_level: string;
  notes: string | null;
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped_duplicates: number;
  deck_id: string | null;
  preview: ImportRow[];
  errors: { line: number; reason: string; raw: string }[];
}

// ── AI ─────────────────────────────────────────────────────────────────────
export interface AiUsage {
  configured: boolean;
  model: string;
  spent_usd: number;
  budget_usd: number;
  remaining_usd: number;
  calls_this_month: number;
  over_budget: boolean;
}

/** Propozycja z modelu — dopóki nie zatwierdzona, nie jest pozycją do nauki. */
export interface AiProposal {
  pt: string;
  pl: string;
  type: string;
  part_of_speech: string | null;
  article: string | null;
  gender: string | null;
  plural: string | null;
  cefr_level: string;
  notes: string | null;
  example_pt: string | null;
  example_pl: string | null;
}

export interface AiGeneration {
  job_id: string;
  deck_name: string;
  proposals: AiProposal[];
  skipped_duplicates: number;
  cost_usd: number;
}

export interface AiAccepted {
  deck_id: string;
  deck_name: string;
  created: number;
  skipped_duplicates: number;
  audio_queued: number;
}

export interface AiExplanation {
  verdict: string;
  explanation: string;
  cached: boolean;
}

export interface AiGrade {
  score: number;
  corrected: string;
  feedback: string;
  cached: boolean;
}

// ── statystyki (faza 5) ────────────────────────────────────────────────────
export interface Overview {
  streak: number;
  cards_by_state: Record<string, number>;
  items_total: number;
  reviews_total: number;
  accuracy: number;
  /** Skuteczność z ostatnich 30 dni, bez pierwszego kontaktu z nowym słowem.
   *  `null` znaczy „za mało danych", nie „zero". */
  retention_30d: number | null;
  seconds_total: number;
}

export interface HeatmapDay {
  date: string;
  reviews: number;
  new: number;
  correct: number;
  seconds: number;
  goal_met: boolean;
}

export interface Heatmap {
  days: HeatmapDay[];
  total_reviews: number;
  active_days: number;
}

export interface ForecastDay {
  date: string;
  due: number;
}

export interface Forecast {
  days: ForecastDay[];
  total: number;
}

/** Ile zostaje w głowie po przerwie danej długości. */
export interface DelayedRecall {
  delays: {
    delay: "day" | "week" | "month";
    recall: { total: number; percent: number | null };
    choice: { total: number; percent: number | null };
  }[];
}

/** Regaty: kilometry wszystkich kont, w kolejności ich zakładania. */
export interface Rider {
  name: string;
  me: boolean;
  week: number;
  total: number;
  /** Ile skończonych tygodni ta osoba wygrała. */
  wins: number;
}

export interface Race {
  started: string;
  week_start: string;
  days_left: number;
  riders: Rider[];
}

export interface HardItem {
  item_id: string;
  pt: string;
  pl: string;
  attempts: number;
  misses: number;
  accuracy: number;
  lapses: number;
  leech: boolean;
  suspended: boolean;
  last_seen: string | null;
}

/** Wynik testu poziomującego — co aplikacja zrobiła z odpowiedziami. */
export interface PlacementResult {
  known_marked: number;
  suggested_level: string;
  by_level: Record<string, number>;
  score: number;
}

// ── motywacja ────────────────────────────────────────────────────────────
export interface Badge {
  id: "words" | "streak" | "mastered" | "answers" | "decks" | "perfect" | "speaking" | "games" | "reading";
  name: string;
  unit: string;
  value: number;
  tiers: number[];
  /** Ile stopni już zdobytych (0 = żaden). */
  tier: number;
  tier_count: number;
  /** Nazwa ostatniego zdobytego stopnia. */
  title: string | null;
  next: number | null;
  next_title: string | null;
  /** Postęp od ostatniego stopnia do następnego, 0–1. */
  progress: number;
}

export interface Motivation {
  xp: {
    total: number;
    today: number;
    level: number;
    title: string;
    subtitle: string;
    level_start: number;
    next_level_at: number;
    progress: number;
  };
  streak: number;
  best_streak: number;
  words: { known: number; mastered: number; total: number };
  badges: Badge[];
  next_goal: {
    badge: Badge["id"];
    title: string;
    missing: number;
    unit: string;
    target: number;
  } | null;
  week: { date: string; reviews: number; xp: number; goal_met: boolean }[];
}

// ── „Mów na głos” (prototyp) ─────────────────────────────────────────────
export interface SpeakingDrill {
  id: string;
  pattern: "isto" | "presente" | "verbo" | "ter" | "onde" | "horas" | "contas";
  /** Co stoi na ekranie przed pytaniem: „To jest” + „stół”, „Odpowiedz” + „tak”. */
  cue_label: string;
  cue: string;
  question_pt: string;
  question_pl: string;
  answer_pt: string;
  answer_pl: string;
  item_id: string | null;
  question_audio: string | null;
  answer_audio: string | null;
}

export interface SpeakingSet {
  drills: SpeakingDrill[];
  known_words: number;
}

export interface RepeatSet {
  sentences: { pt: string; pl: string; audio: string | null }[];
}

/** Co usłyszał rozpoznawacz mowy, słowo po słowie względem oczekiwanego zdania. */
export interface SpeechCheck {
  heard: string;
  score: number;
  words: { text: string; state: "ok" | "close" | "missing" }[];
}

// ── gry ──────────────────────────────────────────────────────────────────
export type GameId = "pary" | "lodzie" | "kafelki" | "szybko" | "zdania";

export interface GameWord {
  id: string;
  pt: string;
  display_pt: string;
  pl: string;
  article: string | null;
  gender: string | null;
  audio: string | null;
  example: { pt: string; pl: string; audio: string | null } | null;
}

export interface GameWords {
  known: number;
  words: GameWord[];
}

export interface GameSummary {
  games: Partial<Record<GameId, { best: number; played: number }>>;
}

export interface GameRoundResult {
  xp_gained: number;
  best: number;
  record: boolean;
  /** Kilometry w regatach: z tej rundy, z gier dzisiaj i dzienny sufit. */
  km?: { gained: number; today: number; max: number };
  /** Cel dnia po tej rundzie: karty i trafienia w grach razem. */
  done_today?: number;
  goal?: number;
  goal_met?: boolean;
}

// ── czytanki ─────────────────────────────────────────────────────────────
export type Scene =
  | "cafe" | "eletrico" | "mercado" | "praia" | "chuva" | "ponte"
  | "comboio" | "cozinha" | "casa" | "festa" | "noite" | "cidade";

export interface ReadingCard {
  id: string;
  title_pt: string;
  title_pl: string;
  level: string;
  scene: Scene;
  words: number;
  mine: boolean;
  done: boolean;
  correct: number | null;
  questions: number;
}

export interface Reading {
  id: string;
  title_pt: string;
  title_pl: string;
  level: string;
  scene: Scene;
  words: number;
  sentences: { pt: string; pl: string; audio: string | null }[];
  questions: { pt: string; pl: string; options: string[]; answer: number }[];
}
