/** „Mów” — wybór ćwiczenia na głos. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { api } from "@/api/client";
import type { Motivation } from "@/api/types";
import { cx, plural } from "@/components/ui";

export function SpeakHubPage() {
  const motivation = useQuery({ queryKey: ["motivation"], queryFn: () => api.get<Motivation>("/api/stats/motivation") });
  const spoken = motivation.data?.badges.find((badge) => badge.id === "speaking");

  return (
    <div className="safe-top-lg px-5 lg:px-0">
      <h1 className="display text-[36px] lg:text-[44px]">Mów</h1>
      <p className="mt-1.5 max-w-[46ch] text-[16px] text-ink-2">
        Nagraj się, a aplikacja pokaże, które słowa dało się zrozumieć.
        {spoken && spoken.value > 0 && (
          <>
            {" "}
            Masz już <b className="text-ink tnum">{spoken.value}</b>{" "}
            {plural(spoken.value, "zdanie", "zdania", "zdań")} na głos.
          </>
        )}
      </p>

      <div className="mt-6 grid gap-3 lg:grid-cols-2 lg:gap-4">
        <Mode
          to="/mow/powtarzaj"
          tone="bg-telha text-white"
          title="Powtarzaj"
          hint="Lektor mówi zdanie, Ty je powtarzasz. Osiem krótkich zdań."
          lines={["Queria um café, por favor.", "Queria um café, por favor."]}
        />
        <Mode
          to="/mow/pytania"
          tone="bg-rio text-white"
          title="Pytania lektora"
          hint="Szybkie pytania i odpowiedzi pełnym zdaniem."
          lines={["Tens um carro?", "Não, não tenho carro."]}
        />
      </div>

      <Link to="/czytaj" className="mt-4 block rounded-2xl bg-surface px-5 py-4 hover:brightness-[1.02]">
        <span className="block text-[17px] font-semibold">Czytaj na głos</span>
        <span className="block text-[15px] text-ink-2">W każdej czytance można nagrać się zdanie po zdaniu</span>
      </Link>

      <p className="mt-6 max-w-[62ch] text-[14px] text-ink-3">
        Nagranie służy tylko do sprawdzenia i nigdzie nie jest zapisywane. Rozpoznawanie działa na serwerach Cloudflare,
        na których stoi ta aplikacja.
      </p>
    </div>
  );
}

function Mode({ to, tone, title, hint, lines }: { to: string; tone: string; title: string; hint: string; lines: [string, string] }) {
  return (
    <Link to={to} className={cx("block rounded-3xl p-5 transition hover:brightness-105 active:scale-[.99]", tone)}>
      <span className="display block text-[27px]">{title}</span>
      <span className="mt-1 block text-[16px]">{hint}</span>
      <span className="mt-5 grid gap-2" aria-hidden="true">
        <span className="pt justify-self-start rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[16px] text-ink">{lines[0]}</span>
        <span className="pt justify-self-end rounded-2xl rounded-br-md bg-ocre px-3.5 py-2 text-[16px] text-ink">{lines[1]}</span>
      </span>
    </Link>
  );
}
