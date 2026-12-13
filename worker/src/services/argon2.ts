/**
 * Sprawdzanie haseł argon2id z dawnego backendu (argon2-cffi:
 * `$argon2id$v=19$m=65536,t=3,p=4$<sól>$<skrót>`).
 *
 * Wymaga płatnego planu Workers: jedno sprawdzenie to ~64 MB pamięci i
 * kilkadziesiąt-kilkaset ms CPU. Dzieje się raz na konto — po udanym
 * logowaniu hasło zapisuje się od razu w formacie PBKDF2 (auth.ts).
 *
 * Moduły WebAssembly są importowane przy budowaniu, bo Workers nie
 * kompilują WebAssembly z bajtów w trakcie działania.
 */
import setupWasm from 'argon2id/lib/setup.js';
import simd from 'argon2id/dist/simd.wasm';
import noSimd from 'argon2id/dist/no-simd.wasm';

const instantiate = (module: WebAssembly.Module) => async (importObject: WebAssembly.Imports) => ({
  instance: await WebAssembly.instantiate(module, importObject),
  module,
});

function b64decode(text: string): Uint8Array {
  const padded = text + '==='.slice((text.length + 3) % 4);
  return Uint8Array.from(atob(padded.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

export async function verifyArgon2id(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  // ['', 'argon2id', 'v=19', 'm=65536,t=3,p=4', salt, hash]
  if (parts.length !== 6 || parts[1] !== 'argon2id' || parts[2] !== 'v=19') return false;
  const params = Object.fromEntries(parts[3].split(',').map((kv) => kv.split('=') as [string, string]));
  const memorySize = Number(params.m);
  const passes = Number(params.t);
  const parallelism = Number(params.p);
  if (!memorySize || !passes || !parallelism || memorySize > 262_144) return false;
  const salt = b64decode(parts[4]);
  const expected = b64decode(parts[5]);
  // Nowa instancja na każde sprawdzenie: pamięć WebAssembly nie wraca do
  // systemu, więc nie trzymamy 64 MB w izolacie dłużej, niż trzeba.
  const argon2id = await setupWasm(instantiate(simd), instantiate(noSimd));
  const got = argon2id({
    password: new TextEncoder().encode(password),
    salt,
    parallelism,
    passes,
    memorySize,
    tagLength: expected.length,
  });
  if (got.length !== expected.length) return false;
  return crypto.subtle.timingSafeEqual(got, expected);
}
