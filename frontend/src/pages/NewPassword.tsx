import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { ApiError, api } from "@/api/client";
import { Ribeira, skyFor } from "@/components/scene/Ribeira";
import { Button, ErrorNote, Spinner } from "@/components/ui";
import { useAuth } from "@/store/auth";

const FAILED = "Coś poszło nie tak. Sprawdź połączenie i spróbuj ponownie.";

/** Nowe hasło z jednorazowego linku. Kod stoi w adresie po „#”. */
export function NewPasswordPage() {
  const { setPasswordFromLink } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [token] = useState(() => window.location.hash.slice(1));
  const [owner, setOwner] = useState<{ email: string; display_name: string } | null>(null);
  const [dead, setDead] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .post<{ email: string; display_name: string }>("/api/auth/link", { token })
      .then(setOwner)
      .catch((err) => setDead(err instanceof ApiError ? err.message : FAILED));
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await setPasswordFromLink(token, password);
      // Liczby poprzednio zalogowanej osoby nie mogą mignąć na nowym koncie.
      queryClient.clear();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : FAILED);
      setBusy(false);
    }
  }

  const sky = skyFor(new Date().getHours());
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] bg-ground">
      <div className="overflow-hidden" style={{ background: `linear-gradient(${sky.from}, ${sky.to} 60%)` }}>
        <Ribeira ratio={0.6} level={12} width={390} />
      </div>
      <div className="grid gap-5 px-5 py-8">
        {dead ? (
          <>
            <h1 className="display text-[36px]">Ten link już nie działa</h1>
            <ErrorNote>{dead}</ErrorNote>
            <Button onClick={() => navigate("/", { replace: true })}>Przejdź do logowania</Button>
          </>
        ) : !owner ? (
          <Spinner />
        ) : (
          <>
            <header>
              <h1 className="display text-[36px]">Olá, {owner.display_name}!</h1>
              <p className="mt-2 text-[16px] text-ink-2">Ustaw nowe hasło do Porto. Twoje słowa i postępy czekają bez zmian.</p>
            </header>
            <form onSubmit={submit} className="grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-[14px] font-semibold text-ink-2">E-mail do logowania</span>
                <input className="w-full rounded-xl bg-surface-2 px-3.5 py-3 text-[16px] text-ink-2 outline-none" type="email" value={owner.email} readOnly autoComplete="username" />
              </label>
              <label className="grid gap-1.5">
                <span className="text-[14px] font-semibold text-ink-2">Nowe hasło, co najmniej 8 znaków</span>
                <input
                  className="w-full rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 py-3 text-[16px] text-ink outline-none focus:border-accent"
                  type={visible ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                />
              </label>
              <label className="flex items-center gap-2.5 py-1 text-[15px] text-ink-2">
                <input type="checkbox" className="h-5 w-5 accent-rio" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
                Pokaż hasło
              </label>
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button type="submit" disabled={busy}>
                {busy ? "Chwileczkę…" : "Zapisz hasło i zacznij"}
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
