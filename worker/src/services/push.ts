/**
 * Powiadomienia web push bez bibliotek: szyfrowanie treści (RFC 8291,
 * aes128gcm) i podpis VAPID (RFC 8292) na WebCrypto.
 *
 * Treść szyfruje się kluczem urządzenia, więc serwer Apple czy Google
 * przekazuje wiadomość, ale nie może jej przeczytać.
 */
import type { Env } from '../env';

const enc = new TextEncoder();
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const RECORD_SIZE = 4096;

export interface Subscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function toB64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64url(text: string): Uint8Array {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Klucz prywatny P-256 zapisany jako samo `d` — resztę niesie klucz publiczny. */
function privateJwk(publicKey: string, d: string): JsonWebKey {
  const raw = fromB64url(publicKey);
  return { kty: 'EC', crv: 'P-256', x: toB64url(raw.slice(1, 33)), y: toB64url(raw.slice(33, 65)), d, ext: true };
}

/** `fixed` istnieje tylko dla testu z wektorem z RFC — poza nim klucz i sól są losowe. */
export async function encryptPayload(
  payload: string,
  target: Pick<Subscription, 'p256dh' | 'auth'>,
  fixed?: { salt: Uint8Array; publicKey: string; privateKey: string },
): Promise<Uint8Array> {
  let privateKey: CryptoKey;
  let ownPublic: Uint8Array;
  if (fixed) {
    privateKey = await crypto.subtle.importKey('jwk', privateJwk(fixed.publicKey, fixed.privateKey), EC, false, ['deriveBits']);
    ownPublic = fromB64url(fixed.publicKey);
  } else {
    const pair = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
    privateKey = pair.privateKey;
    ownPublic = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  }
  const theirPublic = fromB64url(target.p256dh);
  const theirKey = await crypto.subtle.importKey('raw', theirPublic, EC, false, []);
  // Typy Workers nazywają to pole `$public`; standard i środowisko — `public`.
  const algorithm = { name: 'ECDH', public: theirKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(algorithm, privateKey, 256));

  const secret = await hkdf(fromB64url(target.auth), shared, concat(enc.encode('WebPush: info\0'), theirPublic, ownPublic), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const contentKey = await hkdf(salt, secret, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, enc.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // Bajt 2 zamyka ostatni (tu: jedyny) rekord.
  const plain = concat(enc.encode(payload), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD_SIZE);
  return concat(salt, size, new Uint8Array([ownPublic.length]), ownPublic, cipher);
}

export async function vapidHeader(endpoint: string, publicKey: string, privateKey: string, subject: string, now = Date.now()): Promise<string> {
  const part = (value: unknown) => toB64url(enc.encode(JSON.stringify(value)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const key = await crypto.subtle.importKey('jwk', privateJwk(publicKey, privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${toB64url(new Uint8Array(signature))}, k=${publicKey}`;
}

/** Tylko prawdziwe usługi powiadomień — adres przychodzi z przeglądarki. */
const SERVICES = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*notify\.windows\.com$/];
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.port === '' && SERVICES.some((s) => s.test(url.hostname));
  } catch {
    return false;
  }
}

export interface Notice {
  title: string;
  body: string;
  url: string;
}

/** `gone` — urządzenie wycofało zgodę i nie ma po co do niego wracać. */
export async function send(env: Env, target: Subscription, notice: Notice): Promise<'sent' | 'gone' | 'failed'> {
  const response = await fetch(target.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidHeader(target.endpoint, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      // Przypomnienie sprzed kilku godzin nikomu nie jest potrzebne.
      ttl: '7200',
      urgency: 'normal',
    },
    body: await encryptPayload(JSON.stringify(notice), target),
  });
  // Treść odpowiedzi jest zbędna, ale nieodebrana trzymałaby połączenie.
  await response.body?.cancel();
  if (response.status === 404 || response.status === 410) return 'gone';
  return response.ok ? 'sent' : 'failed';
}
