/**
 * Nagrywanie głosu do sprawdzenia wymowy.
 *
 * Każdy telefon nagrywa w innym formacie (Safari w AAC, Chrome w Opusie), więc
 * przed wysłaniem nagranie jest przerabiane na zwykły WAV 16 kHz mono — tyle
 * wystarcza rozpoznawaniu mowy i zawsze da się to odczytać. Mikrofon włącza się
 * tylko na czas jednego zdania i sam się wyłącza, gdy zapada cisza.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { stop as stopAudio, unlockAudio } from "./speech";

export type RecorderState = "idle" | "starting" | "recording" | "processing";

const MAX_MS = 15_000;
/** Cisza po ostatnim słowie, po której nagranie kończy się samo. */
const SILENCE_MS = 1_300;
const SPEECH_LEVEL = 0.045;

export const canRecord = () =>
  typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";

interface Session {
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext;
  frame: number;
  cancelled: boolean;
}

export function useRecorder(onDone: (wav: Blob) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  const alive = useRef(true);
  const done = useRef(onDone);
  done.current = onDone;

  const stop = useCallback(() => {
    const active = session.current;
    if (active && active.recorder.state !== "inactive") active.recorder.stop();
  }, []);

  const cancel = useCallback(() => {
    if (session.current) session.current.cancelled = true;
    stop();
  }, [stop]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancel();
    };
  }, [cancel]);

  const start = useCallback(async () => {
    if (session.current) return;
    unlockAudio();
    stopAudio();
    setError(null);
    setState("starting");
    // Kontekst dźwięku musi powstać jeszcze w obsłudze dotknięcia — iPhone
    // inaczej zostawia go uśpionego.
    const context = new AudioContext();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (caught) {
      void context.close();
      if (!alive.current) return;
      setState("idle");
      const name = caught instanceof DOMException ? caught.name : "";
      setError(
        name === "NotAllowedError"
          ? "Mikrofon jest zablokowany. Zezwól na niego w ustawieniach przeglądarki dla tej strony."
          : name === "NotFoundError"
            ? "Nie widać mikrofonu na tym urządzeniu."
            : "Nie udało się włączyć mikrofonu.",
      );
      return;
    }
    if (!alive.current) {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      return;
    }
    void context.resume();
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const active: Session = { recorder, stream, context, frame: 0, cancelled: false };
    session.current = active;

    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const startedAt = performance.now();
    let spokeAt = 0;
    const watch = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const value of samples) sum += value * value;
      const loud = Math.sqrt(sum / samples.length);
      const now = performance.now();
      setLevel(Math.min(loud * 6, 1));
      if (loud > SPEECH_LEVEL) spokeAt = now;
      if ((spokeAt && now - spokeAt > SILENCE_MS) || now - startedAt > MAX_MS) {
        stop();
        return;
      }
      active.frame = requestAnimationFrame(watch);
    };

    recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
    recorder.onstop = () => {
      cancelAnimationFrame(active.frame);
      stream.getTracks().forEach((track) => track.stop());
      session.current = null;
      if (active.cancelled || !alive.current) {
        void context.close();
        if (alive.current) setState("idle");
        return;
      }
      setLevel(0);
      setState("processing");
      new Blob(chunks, { type: recorder.mimeType })
        .arrayBuffer()
        .then((bytes) => context.decodeAudioData(bytes))
        .then(toWav)
        .then((wav) => alive.current && done.current(wav))
        .catch(() => alive.current && setError("Nagranie się nie udało. Spróbuj jeszcze raz."))
        .finally(() => {
          void context.close();
          if (alive.current) setState("idle");
        });
    };
    recorder.start();
    setState("recording");
    active.frame = requestAnimationFrame(watch);
  }, [stop]);

  return { state, level, error, start, stop, cancel };
}

const RATE = 16_000;

async function toWav(buffer: AudioBuffer): Promise<Blob> {
  const length = Math.max(1, Math.ceil(buffer.duration * RATE));
  const offline = new OfflineAudioContext(1, length, RATE);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const mono = (await offline.startRendering()).getChannelData(0);

  const view = new DataView(new ArrayBuffer(44 + mono.length * 2));
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + mono.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, mono.length * 2, true);
  for (let i = 0; i < mono.length; i++) {
    const value = Math.max(-1, Math.min(1, mono[i]));
    view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}
