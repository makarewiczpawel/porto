/**
 * Dni kalendarzowe w strefie użytkownika — seria i dzienny cel liczą się po
 * jego północy, nie po północy UTC. Daty jako napisy 'YYYY-MM-DD'.
 */
const fmtCache = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let fmt = fmtCache.get(zone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(zone, fmt);
  }
  return fmt;
}

export function safeZone(zone: string | null | undefined): string {
  const candidate = zone || 'Europe/Warsaw';
  try {
    formatter(candidate);
    return candidate;
  } catch {
    return 'Europe/Warsaw';
  }
}

function parts(ms: number, zone: string) {
  const out: Record<string, number> = {};
  for (const p of formatter(zone).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Dzień kalendarzowy w danej strefie. */
export function localDay(ms: number, zone: string): string {
  const p = parts(ms, safeZone(zone));
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Przesunięcie strefy względem UTC w danej chwili, w ms. */
function offsetAt(ms: number, zone: string): number {
  const p = parts(ms, zone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Północ danego dnia w strefie, jako chwila UTC (ms). */
export function localMidnight(day: string, zone: string): number {
  const z = safeZone(zone);
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  // Dwa przybliżenia wystarczą, także w dniu zmiany czasu.
  let instant = guess - offsetAt(guess, z);
  instant = guess - offsetAt(instant, z);
  return instant;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Różnica w dniach między datami (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Początek bieżącego miesiąca w UTC (jak `now.replace(day=1, …)` w Pythonie). */
export function monthStartIso(ms: number = Date.now()): string {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}
