import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useSession } from "@/store/session";
import { useMotivation } from "./motivation";
import { cx } from "./ui";

const TABS = [
  {
    to: "/",
    label: "Dziś",
    icon: <path d="M3 10.5L12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    to: "/talie",
    label: "Talie",
    icon: (
      <>
        <rect x="3" y="6" width="13" height="14" rx="2" />
        <path d="M8 3h11a2 2 0 0 1 2 2v11" />
      </>
    ),
  },
  {
    to: "/slownik",
    label: "Słownik",
    icon: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z" />
        <path d="M8 7h7M8 11h7" />
      </>
    ),
  },
  {
    to: "/quizy",
    label: "Quizy",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7v.4" />
        <circle cx="12" cy="17.4" r="0.6" fill="currentColor" />
      </>
    ),
  },
  {
    to: "/postep",
    label: "Postęp",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  },
];

const EXTRA = [
  {
    to: "/mow",
    label: "Mów na głos",
    icon: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
      </>
    ),
  },
  {
    to: "/slownik/dodaj",
    label: "Dodaj słowa",
    icon: <path d="M12 5v14M5 12h14" />,
  },
];

const SETTINGS = {
  to: "/ustawienia",
  label: "Ustawienia",
  icon: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
};

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  if (to === "/slownik") return pathname.startsWith("/slownik") && !pathname.startsWith("/slownik/dodaj");
  return pathname.startsWith(to);
}

function Icon({ children, active, size = 22 }: { children: React.ReactNode; active: boolean; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{ width: size, height: size }}
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 1.9 : 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function AppLayout() {
  const location = useLocation();
  // Brak zasięgu widać wszędzie, nie tylko w trakcie sesji. Bez tego ekran
  // talii po prostu nie doczytywał się w nieskończoność i wyglądał na
  // zepsuty, zamiast powiedzieć, o co chodzi.
  const online = useSession((state) => state.online);

  return (
    <div className="min-h-dvh bg-ground">
      <Sidebar pathname={location.pathname} />
      {/* Na telefonie jedna kolumna jak dotąd; na komputerze treść obok
          bocznego paska, szersza, żeby ekrany mogły rozłożyć się na dwie
          kolumny zamiast wąskiego paska telefonu na środku monitora. */}
      <div className="lg:pl-64">
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col lg:max-w-[1120px] lg:px-8">
        {!online && (
          <div role="status" className="safe-top bg-warm-soft px-4 pb-2 text-center text-[13px] text-ink-2 lg:mt-4 lg:rounded-xl lg:pt-2">
            Brak połączenia — postęp zapisuje się na urządzeniu i doleci później.
          </div>
        )}
        <main className="flex-1 pb-28 lg:pb-16 lg:pt-4">
          <Outlet />
        </main>
      </div>
      </div>
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-[560px] grid-cols-5 border-t border-line bg-ground/90 px-2 pt-1 backdrop-blur-md lg:hidden"
        aria-label="Nawigacja główna"
      >
        {TABS.map((tab) => {
          const active = isActive(location.pathname, tab.to);
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              aria-current={active ? "page" : undefined}
              className={cx(
                "grid min-w-0 justify-items-center gap-1 py-1.5 text-[12px]",
                active ? "font-semibold text-ink" : "font-medium text-ink-3",
              )}
            >
              <Icon active={active}>{tab.icon}</Icon>
              {tab.label}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

/**
 * Boczny pasek na komputerze: wszystko, co aplikacja potrafi, w jednym
 * miejscu — także to, co na telefonie siedzi pod przyciskiem na „Dziś”
 * („Mów na głos”, ustawienia, dodawanie słów). Na dole poziom, żeby punkty
 * były widać z każdego ekranu.
 */
function Sidebar({ pathname }: { pathname: string }) {
  const motivation = useMotivation();
  const xp = motivation.data?.xp;

  const item = (entry: { to: string; label: string; icon: React.ReactNode }) => {
    const active = isActive(pathname, entry.to);
    return (
      <NavLink
        key={entry.to}
        to={entry.to}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors",
          active ? "bg-surface-3/70 font-semibold text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
        )}
      >
        <Icon active={active} size={20}>
          {entry.icon}
        </Icon>
        {entry.label}
      </NavLink>
    );
  };

  return (
    <aside
      className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-line bg-ground px-4 py-7 lg:flex"
      aria-label="Nawigacja główna"
    >
      <NavLink to="/" className="flex items-center gap-3 px-3">
        <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-[10px]" />
        <span className="display text-[30px]">Porto</span>
      </NavLink>

      <nav className="mt-9 grid gap-0.5">{TABS.map(item)}</nav>

      <div className="mt-8 px-3 text-[12px] font-medium uppercase tracking-[0.08em] text-ink-3">Więcej</div>
      <nav className="mt-2 grid gap-0.5">{EXTRA.map(item)}</nav>

      <div className="mt-auto grid gap-4">
        {xp && (
          <NavLink to="/postep" className="block rounded-xl px-3 py-2 hover:bg-surface-2">
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="text-ink-3">Poziom {xp.level}</span>
              <span className="text-ink-3 tnum">{xp.total} XP</span>
            </div>
            <div className="display mt-0.5 text-[22px]">{xp.title}</div>
            <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(xp.progress * 100, 1)}%` }} />
            </div>
          </NavLink>
        )}
        <nav className="grid gap-0.5 border-t border-line pt-3">{item(SETTINGS)}</nav>
      </div>
    </aside>
  );
}

/** Study and summary run without the tab bar — nothing should compete with the
 *  question on screen. */
export function FullScreenLayout() {
  return (
    // Na komputerze ciut szerzej. Oddech od krawędzi okna dają same klasy
    // safe-top/safe-bottom (w index.css są większe na dużym ekranie) — pionowy
    // padding tutaj dokładałby się do min-h-dvh ekranów w środku i spychał
    // przyciski pod dolną krawędź.
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col bg-ground lg:max-w-[680px]">
      <Outlet />
    </div>
  );
}
