import { describe, expect, it } from 'vitest';
import { encryptPayload, fromB64url, isPushEndpoint, toB64url, vapidHeader } from '../src/services/push';
import { compose, isDue } from '../src/services/reminders';

describe('web push', () => {
  it('szyfruje dokładnie jak przykład z RFC 8291', async () => {
    const body = await encryptPayload(
      'When I grow up, I want to be a watermelon',
      {
        p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      {
        salt: fromB64url('DGv6ra1nlYgDCS1FRnbzlw'),
        publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
        privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
      },
    );
    expect(toB64url(body)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });
  it('podpis VAPID da się sprawdzić kluczem publicznym', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
    const pub = toB64url(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer));
    const header = await vapidHeader('https://web.push.apple.com/abc', pub, jwk.d!, 'https://porto.example', 0);
    const token = header.match(/t=([^,]+)/)![1];
    const [head, claims, signature] = token.split('.');
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromB64url(signature), new TextEncoder().encode(`${head}.${claims}`));
    expect(ok).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(fromB64url(claims)))).toEqual({ aud: 'https://web.push.apple.com', exp: 43200, sub: 'https://porto.example' });
  });
  it('przyjmuje tylko adresy usług powiadomień', () => {
    expect(isPushEndpoint('https://web.push.apple.com/QK')).toBe(true);
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    for (const bad of ['http://web.push.apple.com/x', 'https://push.apple.com.evil.pl/x', 'https://localhost/x', 'https://fcm.googleapis.com:8443/x', 'x']) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });
});

describe('pora przypomnienia', () => {
  const at = (iso: string) => Date.parse(iso);
  it('liczy się po czasie użytkownika, także latem', () => {
    expect(isDue('19:00', 'Europe/Warsaw', null, at('2026-12-28T18:00:00Z'))).toBe(true);
    expect(isDue('19:00', 'Europe/Warsaw', null, at('2026-12-28T17:45:00Z'))).toBe(false);
    expect(isDue('19:00', 'Europe/Warsaw', null, at('2026-07-01T17:00:00Z'))).toBe(true);
  });
  it('raz dziennie i nie w środku nocy po awarii', () => {
    expect(isDue('19:00', 'Europe/Warsaw', '2026-12-28', at('2026-12-28T18:15:00Z'))).toBe(false);
    expect(isDue('19:00', 'Europe/Warsaw', '2026-12-27', at('2026-12-28T18:15:00Z'))).toBe(true);
    expect(isDue('19:00', 'Europe/Warsaw', null, at('2026-12-28T20:30:00Z'))).toBe(false);
  });
  it('treść po polsku ma dobrą odmianę', () => {
    expect(compose({ left: 1, streak: 0, word: null })).toMatchObject({ title: 'Kilka minut portugalskiego?', body: 'Do celu brakuje 1 karty.' });
    expect(compose({ left: 12, streak: 5, word: { pt: 'o ombro', pl: 'bark' } }).body).toBe('Pamiętasz, co znaczy „o ombro”? Do celu brakuje 12 kart.');
  });
});
