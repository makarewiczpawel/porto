/**
 * Podmiana aplikacji na nową wersję bez zamykania kart.
 *
 * Service worker trzyma całą aplikację w pamięci, żeby działała bez zasięgu —
 * więc sam z siebie pokazuje to, co ma. Wcześniej nowa wersja czekała, aż
 * znikną wszystkie karty z Porto; na komputerze, gdzie karta wisi otwarta
 * tygodniami, znaczyło to „nigdy”. Teraz nowa wersja przejmuje stery od razu,
 * a karta odświeża się w najbliższej chwili, w której niczego to nie przerwie.
 */
const CHECK_EVERY_MS = 10 * 60_000;
/** Tuż po otwarciu nikt jeszcze nic nie zaczął — można odświeżyć od ręki. */
const FRESH_MS = 15_000;

/** W tych miejscach odświeżenie zabrałoby rundę, nagranie albo wpisany tekst. */
const BUSY = /^\/(nauka|podsumowanie|slownik\/dodaj|(gry|mow|czytaj|quizy)\/.+)/;

let ready = false;

export function applyUpdate(path = window.location.pathname) {
  if (ready && !BUSY.test(path)) window.location.reload();
}

export function watchForUpdates() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  // Pierwsza wizyta: ster przejmuje pierwszy service worker, nie nowa wersja.
  let controlled = Boolean(workers.controller);

  workers.addEventListener("message", (event) => {
    if (event.data === "porto-new-version") event.ports[0]?.postMessage("ok");
  });
  workers.addEventListener("controllerchange", () => {
    if (!controlled) {
      controlled = true;
      return;
    }
    ready = true;
    if (performance.now() < FRESH_MS || document.visibilityState === "hidden") applyUpdate();
  });

  const register = async () => {
    const registration = await workers.register("/sw.js", { updateViaCache: "none" });
    let checkedAt = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible") return;
      applyUpdate();
      if (Date.now() - checkedAt < CHECK_EVERY_MS) return;
      checkedAt = Date.now();
      // Bez zasięgu sprawdzenie po prostu się nie uda; następne za chwilę.
      registration.update().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", check);
    window.setInterval(check, CHECK_EVERY_MS);
  };
  // Po wczytaniu strony, żeby nie zabierać jej łącza na starcie.
  const start = () => void register().catch(() => undefined);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}
