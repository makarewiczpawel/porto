/** Przypomnienie o nauce: ustawienie i jednorazowa propozycja na „Dziś”. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { disableReminder, enableReminder, pushObstacle, subscribedHere, type ReminderStatus } from "@/api/push";
import { Button, Card, ErrorNote } from "./ui";

const DEFAULT_TIME = "19:00";
const TIMES = Array.from({ length: 34 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

function useReminder() {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["reminder"], queryFn: () => api.get<ReminderStatus>("/api/reminders") });
  const here = useQuery({ queryKey: ["reminder-here"], queryFn: subscribedHere });
  const done = (next: ReminderStatus) => {
    queryClient.setQueryData(["reminder"], next);
    void queryClient.invalidateQueries({ queryKey: ["reminder-here"] });
  };
  const enable = useMutation({ mutationFn: (time: string) => enableReminder(status.data!.public_key, time), onSuccess: done });
  const move = useMutation({ mutationFn: (time: string) => api.put<ReminderStatus>("/api/reminders", { time }), onSuccess: done });
  const disable = useMutation({ mutationFn: disableReminder, onSuccess: done });
  return { status, here, enable, move, disable };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Nie udało się. Spróbuj za chwilę.");

function TimePicker({ value, onChange, label }: { value: string; onChange: (time: string) => void; label: string }) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      className="rounded-xl border-[1.5px] border-line-strong bg-surface px-3 py-2 text-[17px] font-semibold tnum"
    >
      {(TIMES.includes(value) ? TIMES : [value, ...TIMES]).map((time) => (
        <option key={time}>{time}</option>
      ))}
    </select>
  );
}

export function ReminderSettings() {
  const { status, here, enable, move, disable } = useReminder();
  const [time, setTime] = useState(DEFAULT_TIME);
  const [tested, setTested] = useState<string | null>(null);
  const obstacle = pushObstacle();
  if (!status.data) return null;
  const on = status.data.time !== null;
  const active = on && here.data === true;
  const error = enable.error ?? move.error ?? disable.error;

  return (
    <Card className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-[16px] font-medium">Codzienne przypomnienie</div>
          <div className="text-[15px] text-ink-2">Przychodzi tylko wtedy, gdy cel dnia nie jest jeszcze zrobiony.</div>
        </div>
        <TimePicker
          label="Pora przypomnienia"
          value={status.data.time ?? time}
          onChange={(value) => (on ? move.mutate(value) : setTime(value))}
        />
      </div>
      {obstacle && !active ? (
        <p className="text-[15px] text-ink-2">{obstacle}</p>
      ) : active ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void api
                .post<{ sent: number }>("/api/reminders/test")
                .then(({ sent }) => setTested(sent > 0 ? "Wysłane. Powinno zaraz przyjść." : "Nie udało się wysłać. Wyłącz przypomnienie i włącz je ponownie."))
                .catch((caught) => setTested(messageOf(caught)))
            }
          >
            Wyślij próbne
          </Button>
          <Button size="sm" variant="quiet" disabled={disable.isPending} onClick={() => disable.mutate()}>
            Wyłącz
          </Button>
        </div>
      ) : (
        <Button disabled={enable.isPending} onClick={() => enable.mutate(status.data!.time ?? time)}>
          {enable.isPending ? "Włączam…" : on ? "Włącz też na tym urządzeniu" : "Włącz przypomnienie"}
        </Button>
      )}
      {tested && <p className="text-[15px] text-ink-2" role="status">{tested}</p>}
      {error && <ErrorNote>{messageOf(error)}</ErrorNote>}
    </Card>
  );
}

const DISMISSED_KEY = "porto-reminder-offer";

/** Pyta raz. „Nie teraz” chowa propozycję na tym urządzeniu; zostaje w ustawieniach. */
export function ReminderOffer() {
  const { status, enable } = useReminder();
  const [time, setTime] = useState(DEFAULT_TIME);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      return true;
    }
  });
  if (enable.isSuccess) {
    return (
      <Card>
        <p className="text-[16px] font-medium text-good">Gotowe. Porto odezwie się o {enable.data.time}, jeśli cel dnia będzie czekał.</p>
      </Card>
    );
  }
  if (hidden || !status.data || status.data.time !== null || pushObstacle() !== null) return null;
  return (
    <Card className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold">Przypomnieć o nauce?</h2>
          <p className="text-[15px] text-ink-2">Raz dziennie, tylko gdy cel nie jest zrobiony.</p>
        </div>
        <TimePicker label="Pora przypomnienia" value={time} onChange={setTime} />
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={enable.isPending} onClick={() => enable.mutate(time)}>
          {enable.isPending ? "Włączam…" : "Włącz"}
        </Button>
        <Button
          size="sm"
          variant="quiet"
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem(DISMISSED_KEY, "1");
            } catch {
              // Bez pamięci propozycja wróci przy następnym otwarciu.
            }
          }}
        >
          Nie teraz
        </Button>
      </div>
      {enable.error && <ErrorNote>{messageOf(enable.error)}</ErrorNote>}
    </Card>
  );
}
