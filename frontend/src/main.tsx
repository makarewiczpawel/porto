import { Component, StrictMode, Suspense, lazy, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AppLayout, FullScreenLayout } from "@/components/Layout";
import { Spinner } from "@/components/ui";
import { LoginPage } from "@/pages/Login";
import { TodayPage } from "@/pages/Today";

/**
 * Ekrany doczytywane na żądanie.
 *
 * Logowanie i „Dziś" idą w głównej paczce, bo od nich zaczyna się każde
 * uruchomienie. Reszta — słownik, talie, quizy, wykresy postępu, generowanie
 * z AI — to kod, którego pierwszy ekran nie potrzebuje, a przy starcie
 * kosztował ponad połowę pobranego JavaScriptu.
 */
const AddItemPage = lazy(() => import("@/pages/AddItem").then((m) => ({ default: m.AddItemPage })));
const DecksPage = lazy(() => import("@/pages/Decks").then((m) => ({ default: m.DecksPage })));
const DeckDetailPage = lazy(() =>
  import("@/pages/Decks").then((m) => ({ default: m.DeckDetailPage })),
);
const DictionaryPage = lazy(() =>
  import("@/pages/Dictionary").then((m) => ({ default: m.DictionaryPage })),
);
const ItemDetailPage = lazy(() =>
  import("@/pages/Dictionary").then((m) => ({ default: m.ItemDetailPage })),
);
const ProgressPage = lazy(() =>
  import("@/pages/Progress").then((m) => ({ default: m.ProgressPage })),
);
const RegattaPage = lazy(() => import("@/pages/Regatta").then((m) => ({ default: m.RegattaPage })));
const NewPasswordPage = lazy(() => import("@/pages/NewPassword").then((m) => ({ default: m.NewPasswordPage })));
const QuizzesPage = lazy(() => import("@/pages/Quiz").then((m) => ({ default: m.QuizzesPage })));
const QuizAttemptPage = lazy(() =>
  import("@/pages/Quiz").then((m) => ({ default: m.QuizAttemptPage })),
);
const QuizResultPage = lazy(() =>
  import("@/pages/Quiz").then((m) => ({ default: m.QuizResultPage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/Settings").then((m) => ({ default: m.SettingsPage })),
);
const StudyPage = lazy(() => import("@/pages/Study").then((m) => ({ default: m.StudyPage })));
const SummaryPage = lazy(() => import("@/pages/Summary").then((m) => ({ default: m.SummaryPage })));
const SpeakPage = lazy(() => import("@/pages/Speak").then((m) => ({ default: m.SpeakPage })));
const SpeakHubPage = lazy(() => import("@/pages/SpeakHub").then((m) => ({ default: m.SpeakHubPage })));
const RepeatPage = lazy(() => import("@/pages/Repeat").then((m) => ({ default: m.RepeatPage })));
const ReadingListPage = lazy(() => import("@/pages/Reading").then((m) => ({ default: m.ReadingListPage })));
const ReaderPage = lazy(() => import("@/pages/Reading").then((m) => ({ default: m.ReaderPage })));
const GamesPage = lazy(() => import("@/pages/games/Hub").then((m) => ({ default: m.GamesPage })));
const PairsPage = lazy(() => import("@/pages/games/Pairs").then((m) => ({ default: m.PairsPage })));
const BoatsPage = lazy(() => import("@/pages/games/Boats").then((m) => ({ default: m.BoatsPage })));
const TilesPage = lazy(() => import("@/pages/games/Tiles").then((m) => ({ default: m.TilesPage })));
const QuickPage = lazy(() => import("@/pages/games/Quick").then((m) => ({ default: m.QuickPage })));
const SentencesPage = lazy(() => import("@/pages/games/Sentences").then((m) => ({ default: m.SentencesPage })));
import { AuthProvider, useAuth } from "@/store/auth";
import { watchForUpdates } from "@/api/update";
import { watchConnection } from "@/store/session";
import "./index.css";

/**
 * Samonaprawa po wdrożeniu, które zostawiło aplikację bez stylów.
 *
 * Tak wyglądało wydanie z 29.11: telefon pokazał nowy kod, ale zamiast arkusza
 * stylów dostał stronę HTML — wszystko gołe, z wielką ikoną zębatki na pół
 * ekranu. Service worker zapisuje pliki z wdrożenia na stałe (adres zawiera
 * skrót treści, więc nigdy ich nie odświeża), więc jedna zła odpowiedź w chwili
 * instalacji psuła wygląd aż do kolejnego wydania.
 *
 * Arkusz ustawia znacznik `--porto-css`. Gdy go nie ma, czyścimy pliki aplikacji
 * (bez nagrań wymowy, które są w porządku), wyrejestrowujemy service workera
 * i przeładowujemy raz — z sieci. Flaga w sessionStorage pilnuje, żeby przy
 * naprawdę zepsutym serwerze nie wpaść w pętlę przeładowań.
 */
function healMissingStyles() {
  const marker = getComputedStyle(document.documentElement).getPropertyValue("--porto-css").trim();
  if (marker) return;
  let tried = false;
  try {
    tried = sessionStorage.getItem("porto-css-heal") === "1";
    sessionStorage.setItem("porto-css-heal", "1");
  } catch {
    // Bez sessionStorage nie da się zabezpieczyć przed pętlą — nie próbujemy.
    return;
  }
  if (tried) return;
  void (async () => {
    try {
      if (typeof caches !== "undefined") {
        const names = await caches.keys();
        await Promise.all(names.filter((name) => !name.startsWith("porto-audio")).map((name) => caches.delete(name)));
      }
      const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(registrations.map((registration) => registration.unregister()));
    } finally {
      window.location.reload();
    }
  })();
}

if (document.readyState === "complete") healMissingStyles();
else window.addEventListener("load", healMissingStyles, { once: true });

/**
 * Zakładka z poprzedniej wersji po wdrożeniu nowej.
 *
 * Kod każdej zakładki doczytuje się dopiero przy pierwszym wejściu. Aplikacja
 * otwarta przed wdrożeniem prosi o plik ze starym skrótem w nazwie, a serwer
 * ma już tylko nowe — import pada i bez tej obsługi cały ekran gasł do
 * czarnego, aż do ubicia aplikacji. Jedno przeładowanie wczytuje nową wersję,
 * w której pliki się zgadzają. Znacznik czasu w sessionStorage pilnuje, żeby
 * przy naprawdę brakującym pliku nie kręcić się w kółko — wtedy przejmuje
 * `CrashScreen` z przyciskiem.
 */
const RELOAD_KEY = "porto-stale-reload";

function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 15_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

window.addEventListener("vite:preloadError", (event) => {
  if (reloadOnce()) event.preventDefault();
});

/** Twarde odświeżenie: bez plików aplikacji w pamięci i bez service workera. */
async function hardReload() {
  try {
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !name.startsWith("porto-audio")).map((name) => caches.delete(name)));
    }
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((registration) => registration.unregister()));
  } finally {
    window.location.reload();
  }
}

/**
 * Zamiast pustego ekranu: co się stało i jeden przycisk, który to naprawia.
 * Postęp nauki jest na serwerze i w kolejce na urządzeniu — odświeżenie
 * niczego nie kasuje.
 */
class CrashScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    // Nieudany import zakładki — spróbuj raz po cichu, zanim pokażesz ekran.
    if (/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(message)) {
      reloadOnce();
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="safe-top-lg grid min-h-dvh content-center gap-4 bg-ground px-6 text-ink">
        <h1 className="display text-[36px]">Coś się nie wczytało</h1>
        <p className="text-[15px] text-ink-2">
          Najpewniej aplikacja dostała właśnie nową wersję. Odśwież ją — postęp nauki jest zapisany
          i nic nie zginie.
        </p>
        <button
          type="button"
          onClick={() => void hardReload()}
          className="mt-2 w-full rounded-2xl bg-accent px-5 py-[15px] text-[16px] font-medium text-accent-ink"
        >
          Odśwież aplikację
        </button>
      </div>
    );
  }
}

watchForUpdates();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 },
  },
});

/**
 * Sprząta pamięć podręczną nagrań z poprzedniej wersji.
 *
 * Tamta zdążyła zapisać odpowiedzi nieprzezroczyste o zerowej długości —
 * telefon uznawał je za gotowe nagrania i odtwarzał ciszę. Nowa nazwa sprawia,
 * że nikt już do nich nie zagląda, ale bez tego zostałyby na urządzeniu
 * na rok. Usunięcie jest bezpieczne: nagrania pobiorą się ponownie przy
 * pierwszym odtworzeniu.
 */
function dropPoisonedAudioCache() {
  if (typeof caches === "undefined") return;
  void caches.delete("porto-audio");
  // Lekcje odeszły z aplikacji — ich zapas na urządzeniu nie ma już kto czytać.
  void caches.delete("porto-lessons-v1");
}

function Shell() {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();

  // Dosyłanie zaległych odpowiedzi żyje poza ekranem sesji: użytkownik może
  // zamknąć aplikację w metrze i otworzyć ją następnego dnia w domu.
  useEffect(() => watchConnection(), []);
  useEffect(dropPoisonedAudioCache, []);

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-content-center">
        <Spinner label="Wczytuję…" />
      </div>
    );
  }

  // Link do nowego hasła działa bez logowania, także gdy zalogowany jest ktoś inny.
  if (pathname === "/haslo") {
    return (
      <Suspense fallback={<Spinner />}>
        <NewPasswordPage />
      </Suspense>
    );
  }
  if (!user) return <LoginPage />;

  return (
    <CrashScreen>
      <Suspense fallback={<Spinner />}>
        <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/slownik" element={<DictionaryPage />} />
          <Route path="/slownik/dodaj" element={<AddItemPage />} />
          <Route path="/slownik/:itemId" element={<ItemDetailPage />} />
          <Route path="/talie" element={<DecksPage />} />
          <Route path="/talie/:deckId" element={<DeckDetailPage />} />
          <Route path="/gry" element={<GamesPage />} />
          <Route path="/mow" element={<SpeakHubPage />} />
          <Route path="/czytaj" element={<ReadingListPage />} />
          <Route path="/quizy" element={<QuizzesPage />} />
          <Route path="/postep" element={<ProgressPage />} />
          <Route path="/regaty" element={<RegattaPage />} />
          <Route path="/ustawienia" element={<SettingsPage />} />
        </Route>
        <Route element={<FullScreenLayout />}>
          <Route path="/nauka" element={<StudyPage />} />
          <Route path="/podsumowanie" element={<SummaryPage />} />
          <Route path="/mow/pytania" element={<SpeakPage />} />
          <Route path="/mow/powtarzaj" element={<RepeatPage />} />
          <Route path="/czytaj/:readingId" element={<ReaderPage />} />
          <Route path="/gry/pary" element={<PairsPage />} />
          <Route path="/gry/lodzie" element={<BoatsPage />} />
          <Route path="/gry/kafelki" element={<TilesPage />} />
          <Route path="/gry/szybko" element={<QuickPage />} />
          <Route path="/gry/zdania" element={<SentencesPage />} />
          <Route path="/quizy/:attemptId" element={<QuizAttemptPage />} />
          <Route path="/quizy/:attemptId/wynik" element={<QuizResultPage />} />
        </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </CrashScreen>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
