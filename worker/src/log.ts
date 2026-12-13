/** Logi w JSON-ie — w panelu Workers Logs da się po nich filtrować i szukać. */
export function logError(message: string, error: unknown, extra: Record<string, unknown> = {}) {
  console.error(
    JSON.stringify({
      message,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      ...extra,
    }),
  );
}

/** Porównanie sekretów w stałym czasie — skrót SHA-256 wyrównuje długości. */
export async function secretEquals(provided: string | null | undefined, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided ?? '')),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b) && provided !== null && provided !== undefined;
}
