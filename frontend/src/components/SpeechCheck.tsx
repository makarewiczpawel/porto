/** Przycisk mikrofonu i wynik: które słowa zostały zrozumiane. */
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/api/client";
import { canRecord, useRecorder } from "@/api/recorder";
import { stop as stopAudio } from "@/api/speech";
import type { SpeechCheck } from "@/api/types";
import { cx } from "./ui";

export interface SpokenResult {
  /** `null`, gdy sprawdzenie się nie udało — nagranie i tak można odsłuchać. */
  check: SpeechCheck | null;
  recording: string;
}

/** Nagranie jednego zdania i sprawdzenie go na serwerze. */
export function useSpeechCheck(text: string) {
  const [result, setResult] = useState<SpokenResult | null>(null);
  const [checking, setChecking] = useState(false);
  const url = useRef<string | null>(null);
  const expected = useRef(text);
  expected.current = text;

  const clear = useCallback(() => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    setResult(null);
  }, []);

  const recorder = useRecorder((wav) => {
    clear();
    const asked = expected.current;
    const recording = URL.createObjectURL(wav);
    url.current = recording;
    setChecking(true);
    api
      .post<SpeechCheck>(`/api/speaking/check?text=${encodeURIComponent(asked)}`, wav)
      .catch(() => null)
      .then((check) => {
        // W międzyczasie mogło wejść następne zdanie.
        if (url.current !== recording || expected.current !== asked) return;
        setResult({ check, recording });
      })
      .finally(() => setChecking(false));
  });

  useEffect(() => clear, [text, clear]);

  return { ...recorder, supported: canRecord(), checking, result, clear };
}

export type SpeechCheckState = ReturnType<typeof useSpeechCheck>;

export function MicButton({ speech, size = 92 }: { speech: SpeechCheckState; size?: number }) {
  const recording = speech.state === "recording";
  const busy = speech.state === "processing" || speech.state === "starting" || speech.checking;
  return (
    <div className="grid justify-items-center gap-2.5">
      <span className="relative grid place-items-center" style={{ width: size * 1.36, height: size * 1.36 }}>
        {/* Pierścień rośnie z głosem — widać, że mikrofon słyszy. */}
        <span
          aria-hidden="true"
          className={cx("absolute inset-0 rounded-full bg-telha-soft transition-transform duration-100", !recording && "opacity-0")}
          style={{ transform: `scale(${0.76 + speech.level * 0.24})` }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => (recording ? speech.stop() : void speech.start())}
          aria-label={recording ? "Zakończ nagrywanie" : "Nagraj się"}
          className={cx(
            "relative grid place-items-center rounded-full bg-telha text-white transition active:scale-95 disabled:opacity-70",
            recording && "bg-telha-deep",
          )}
          style={{ width: size, height: size }}
        >
          {busy ? (
            <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-white/35 border-t-white" />
          ) : recording ? (
            <span className="h-7 w-7 rounded-md bg-white" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" fillOpacity=".3" />
              <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
            </svg>
          )}
        </button>
      </span>
      <span className="min-h-[1.5em] text-[15px] font-medium text-ink-2" role="status">
        {speech.checking
          ? "Sprawdzam…"
          : speech.state === "recording"
            ? "Słucham. Skończę, gdy zapadnie cisza."
            : speech.state === "processing" || speech.state === "starting"
              ? "Chwileczkę…"
              : speech.result
                ? "Jeszcze raz?"
                : "Dotknij i mów"}
      </span>
      {speech.error && <p className="max-w-[34ch] text-center text-[14px] text-bad">{speech.error}</p>}
    </div>
  );
}

/** Zdanie, w którym każde słowo mówi, czy dało się je zrozumieć. */
export function SpokenSentence({ text, check, className }: { text: string; check: SpeechCheck; className?: string }) {
  // Interpunkcja zostaje z oryginału; wynik niesie tylko słowa.
  let cursor = 0;
  const parts = check.words.map((word) => {
    const at = text.indexOf(word.text, cursor);
    const gap = at >= 0 ? text.slice(cursor, at) : " ";
    cursor = at >= 0 ? at + word.text.length : cursor;
    return { ...word, gap };
  });
  return (
    <span className={cx("pt", className)}>
      {parts.map((part, index) => (
        <span key={index}>
          {part.gap}
          <span
            className={cx(
              "underline decoration-[3px] underline-offset-[5px]",
              part.state === "ok" && "text-good decoration-good/40",
              part.state === "close" && "text-warm decoration-warm decoration-dashed",
              part.state === "missing" && "text-bad decoration-bad decoration-wavy decoration-2",
            )}
          >
            {part.text}
            {part.state !== "ok" && <span className="sr-only">{part.state === "close" ? " (prawie)" : " (niezrozumiane)"}</span>}
          </span>
        </span>
      ))}
      {text.slice(cursor)}
    </span>
  );
}

export function verdict(score: number): { title: string; grade: "good" | "almost" | "bad" } {
  if (score >= 95) return { title: "Perfeito!", grade: "good" };
  if (score >= 80) return { title: "Muito bem!", grade: "good" };
  if (score >= 50) return { title: "Prawie!", grade: "almost" };
  return { title: "Spróbuj jeszcze raz", grade: "bad" };
}

export function PlayOwn({ recording }: { recording: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  return (
    <button
      type="button"
      onClick={() => {
        stopAudio();
        audio.current?.pause();
        audio.current = new Audio(recording);
        void audio.current.play().catch(() => undefined);
      }}
      className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-2 text-[15px] font-medium"
    >
      <PlayIcon /> Twoje nagranie
    </button>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z" />
    </svg>
  );
}
