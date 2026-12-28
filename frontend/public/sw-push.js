/** Powiadomienia w service workerze: pokazanie i otwarcie aplikacji po dotknięciu. */
self.addEventListener("push", (event) => {
  let notice = {};
  try {
    notice = event.data ? event.data.json() : {};
  } catch {
    // Nieczytelna treść: przeglądarka i tak wymaga pokazania powiadomienia.
  }
  event.waitUntil(
    self.registration.showNotification(notice.title || "Kilka minut portugalskiego?", {
      body: notice.body || "Dotknij, żeby otworzyć Porto.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      lang: "pl",
      // Nowe przypomnienie zastępuje poprzednie zamiast układać się w stos.
      tag: "porto-reminder",
      data: { url: notice.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Otwarte Porto wystarczy pokazać — nie wolno przerwać trwającej nauki.
      if (pages.length > 0) return pages[0].focus();
      return self.clients.openWindow(target);
    })(),
  );
});
