import { Link } from "react-router-dom";

import { RiderRow, RiverRace, daysLeft, place, ranked, sailors, useRace, verdict, winsText } from "@/components/race";
import { Card, ErrorNote, Label, Spinner } from "@/components/ui";

const dayMonth = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "long" });

/** Regaty: ten tydzień, suma od startu i zasady. */
export function RegattaPage() {
  const race = useRace();
  if (race.isLoading) return <Spinner />;
  if (!race.data) {
    return (
      <div className="p-4">
        <ErrorNote>Nie udało się pobrać regat. Sprawdź połączenie.</ErrorNote>
      </div>
    );
  }
  const list = sailors(race.data);
  const alone = list.length < 2;
  const leader = Math.max(...list.map((rider) => rider.total));
  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h1 className="display text-[36px] lg:text-[44px]">Regaty</h1>
        <span className="text-[15px] text-ink-2">{daysLeft(race.data.days_left)}</span>
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-14">
        <section className="min-w-0 overflow-hidden rounded-[28px] bg-surface" aria-label="Ten tydzień">
          <RiverRace list={list} />
          <div className="px-5 pb-5 pt-4">
            <h2 className="display text-[24px]">Ten tydzień</h2>
            <p className="mt-1 text-[16px] text-ink-2">{alone ? "Na rzece jest na razie jedna łódź." : verdict(list)}</p>
            <ol className="mt-2 divide-y divide-line">
              {ranked(list, "week").map((rider) => (
                <RiderRow key={rider.sail + rider.name} rider={rider} rank={place(list, rider, "week")} km={rider.week} note={winsText(rider.wins)} />
              ))}
            </ol>
            <p className="mt-2 text-[14px] text-ink-2">W poniedziałek wszyscy zaczynają od zera.</p>
          </div>
        </section>

        <div className="min-w-0">
          <Card className="mt-3 px-5 lg:mt-0">
            <Label>Od startu regat ({dayMonth(race.data.started)})</Label>
            <ol className="mt-1 divide-y divide-line">
              {ranked(list, "total").map((rider) => (
                <RiderRow
                  key={rider.sail + rider.name}
                  rider={rider}
                  rank={place(list, rider, "total")}
                  km={rider.total}
                  note={rider.total < leader ? `${leader - rider.total} km za prowadzącą łodzią` : undefined}
                />
              ))}
            </ol>
          </Card>

          <Card className="mt-3 px-5">
            <Label>Za co są kilometry</Label>
            <ul className="mt-2 grid gap-1.5 text-[15px] text-ink-2">
              <li><b className="text-ink">2 km</b> za słowo napisane z pamięci</li>
              <li><b className="text-ink">1 km</b> za dobry wybór: z odpowiedzi, w parach albo ze słuchu</li>
              <li><b className="text-ink">1 km</b> za fiszkę, także po „Znów”, więc oceniaj się szczerze</li>
              <li><b className="text-ink">1 km</b> za każde 5 trafień w grach, najwyżej 10 km dziennie. Pomyłka odejmuje jedno trafienie.</li>
            </ul>
            <p className="mt-3 text-[15px] text-ink-2">
              W nauce płynie tylko słowo, które wraca co najmniej pół dnia po poprzedniej odpowiedzi. Nowe słowa dadzą
              kilometry dopiero przy powtórce, a quizy nie dają ich wcale.
            </p>
          </Card>

          <Link to="/" className="mt-3 block rounded-2xl bg-rio px-5 py-3.5 text-center text-[16px] font-semibold text-white hover:brightness-110">
            Przejdź do powtórek
          </Link>
        </div>
      </div>
    </div>
  );
}
