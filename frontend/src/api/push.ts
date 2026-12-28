/** Zgoda na powiadomienia i zapis tego urządzenia na serwerze. */
import { api } from "./client";

export interface ReminderStatus {
  public_key: string;
  /** „19:00” albo `null`, gdy przypomnienia są wyłączone. */
  time: string | null;
  devices: number;
}

/**
 * Czemu nie da się włączyć przypomnień — albo `null`, gdy się da.
 *
 * iPhone wysyła powiadomienia tylko do aplikacji dodanej do ekranu
 * początkowego; w zwykłej karcie Safari w ogóle nie ma na to funkcji.
 */
export function pushObstacle(): string | null {
  if (typeof Notification === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return /iPhone|iPad/.test(navigator.userAgent)
      ? "Na iPhonie działa to tylko w Porto otwartym z ikony na ekranie początkowym."
      : "Ta przeglądarka nie obsługuje powiadomień.";
  }
  if (Notification.permission === "denied") {
    return "Powiadomienia są zablokowane. Można je odblokować w ustawieniach telefonu albo przeglądarki, przy Porto.";
  }
  return null;
}

/** Czy to urządzenie samo dostaje powiadomienia (inne mogą mieć zgodę osobno). */
export async function subscribedHere(): Promise<boolean> {
  if (pushObstacle() !== null || Notification.permission !== "granted") return false;
  const registration = await navigator.serviceWorker.getRegistration();
  return Boolean(await registration?.pushManager.getSubscription());
}

const bytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

/** Trzeba wołać z dotknięcia przycisku — inaczej telefon nie zapyta o zgodę. */
export async function enableReminder(publicKey: string, time: string): Promise<ReminderStatus> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Bez zgody na powiadomienia przypomnienie nie ma jak dotrzeć.");
  const registration = await withTimeout(navigator.serviceWorker.ready);
  const options = { userVisibleOnly: true, applicationServerKey: bytes(publicKey) };
  let subscription: PushSubscription;
  try {
    subscription = await registration.pushManager.subscribe(options);
  } catch (caught) {
    // Zgoda wydana innym kluczem blokuje nową — trzeba ją najpierw oddać.
    const old = await registration.pushManager.getSubscription();
    if (!old) throw caught;
    await old.unsubscribe();
    subscription = await registration.pushManager.subscribe(options);
  }
  const { endpoint, keys } = subscription.toJSON();
  return api.put<ReminderStatus>("/api/reminders", {
    time,
    subscription: { endpoint, p256dh: keys?.p256dh, auth: keys?.auth },
  });
}

export async function disableReminder(): Promise<ReminderStatus> {
  const registration = await navigator.serviceWorker?.getRegistration();
  await (await registration?.pushManager?.getSubscription())?.unsubscribe();
  return api.del<ReminderStatus>("/api/reminders");
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      window.setTimeout(() => reject(new Error("Aplikacja jeszcze się nie przygotowała. Odśwież Porto i spróbuj ponownie.")), 8000),
    ),
  ]);
}
