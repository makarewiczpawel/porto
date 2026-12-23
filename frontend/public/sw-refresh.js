/**
 * Dokładka do service workera (workbox.importScripts w vite.config.ts).
 *
 * Gdy nowa wersja przejmuje stery, otwarta karta pokazuje jeszcze starą. Karty
 * z nowszym kodem (src/api/update.ts) same wybierają chwilę na odświeżenie i
 * odpowiadają na pytanie poniżej. Karta, która milczy, pamięta wersję sprzed tej
 * poprawki i sama się nie odświeży — tę przeładowujemy stąd.
 */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: "window" });
      await Promise.all(
        pages.map(async (page) => {
          // Bez `await` na nawigacji: ona sama czeka na koniec tej aktywacji.
          if (!(await answers(page))) page.navigate(page.url).catch(() => undefined);
        }),
      );
    })(),
  );
});

function answers(page) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), 1500);
    page.postMessage("porto-new-version", [channel.port2]);
  });
}
