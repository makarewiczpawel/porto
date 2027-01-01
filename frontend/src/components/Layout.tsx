import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { applyUpdate } from "@/api/update";
import { useSession } from "@/store/session";
import { useMotivation } from "./motivation";
import { AREAS, Bar, cx, type Area } from "./ui";

type Entry = { to: string; label: string; area: Area; icon: React.ReactNode };

/** Pięć miejsc na dole telefonu: dziś, trzy sposoby ćwiczenia i słowa. */
const TABS: Entry[] = [
  {
    to: "/",
    label: "Dziś",
    area: "nauka",
    icon: <path d="M3 10.5L12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    to: "/gry",
    label: "Gry",
    area: "gry",
    icon: (
      <>
        <rect x="3.5" y="7" width="10" height="13" rx="2" transform="rotate(-8 8.5 13.5)" />
        <path d="M13 4.3l5.3 1a2 2 0 0 1 1.6 2.3l-1.8 9.3a2 2 0 0 1-1.9 1.6" />
      </>
    ),
  },
  {
    to: "/mow",
    label: "Mów",
    area: "mow",
    icon: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
      </>
    ),
  },
  {
    to: "/czytaj",
    label: "Czytaj",
    area: "czytaj",
    icon: <path d="M12 6.5C9.5 4.5 6 4.5 3 5.3v13.2c3-.8 6.5-.8 9 1.2 2.5-2 6-2 9-1.2V5.3c-3-.8-6.5-.8-9 1.2zM12 6.5v13.2" />,
  },
  {
    to: "/slownik",
    label: "Słowa",
    area: "slowa",
    icon: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z" />
        <path d="M8 7h7M8 11h7" />
      </>
    ),
  },
];

const EXTRA: Entry[] = [
  { to: "/talie", label: "Talie", area: "slowa", icon: (
      <>
        <rect x="3" y="6" width="13" height="14" rx="2" />
        <path d="M8 3h11a2 2 0 0 1 2 2v11" />
      </>
    ) },
  { to: "/slownik/dodaj", label: "Dodaj słowa", area: "slowa", icon: <path d="M12 5v14M5 12h14" /> },
  {
    to: "/quizy",
    label: "Quizy",
    area: "gry",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7v.4" />
        <circle cx="12" cy="17.4" r="0.6" fill="currentColor" />
      </>
    ),
  },
  { to: "/regaty", label: "Regaty", area: "nauka", icon: <path d="M11 15V3M11 4.5l7.5 8H11M3 16h18l-3 4.5H6z" /> },
  { to: "/postep", label: "Postęp", area: "nauka", icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
];

const SETTINGS: Entry = {
  to: "/ustawienia",
  label: "Ustawienia",
  area: "nauka",
  icon: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.4-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
};

/** Talie nie mają własnego miejsca na dole telefonu — świecą się „Słowa”. */
function isTabActive(pathname: string, to: string) {
  if (to === "/slownik") return pathname.startsWith("/slownik") || pathname.startsWith("/talie");
  if (to === "/gry") return pathname.startsWith("/gry") || pathname.startsWith("/quizy");
  return isActive(pathname, to);
}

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
      strokeWidth={active ? 2.1 : 1.7}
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
  // Przejście między zakładkami to dobra chwila na nową wersję, jeśli czeka.
  useEffect(() => applyUpdate(location.pathname), [location.pathname]);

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
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-[560px] grid-cols-5 bg-surface px-1.5 pt-1.5 shadow-[0_-1px_0_var(--color-line)] lg:hidden"
        aria-label="Nawigacja główna"
      >
        {TABS.map((tab) => {
          const active = isTabActive(location.pathname, tab.to);
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              aria-current={active ? "page" : undefined}
              className={cx("grid min-w-0 justify-items-center gap-1 py-1 text-[12.5px]", active ? "font-semibold text-ink" : "font-medium text-ink-2")}
            >
              <span className={cx("grid h-8 w-14 place-items-center rounded-full transition-colors", active && AREAS[tab.area].solid)}>
                <Icon active={active}>{tab.icon}</Icon>
              </span>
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

  const item = (entry: Entry) => {
    const active = isActive(pathname, entry.to);
    return (
      <NavLink
        key={entry.to}
        to={entry.to}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] transition-colors",
          active ? cx("font-semibold", AREAS[entry.area].solid) : "font-medium text-ink-2 hover:bg-surface-2 hover:text-ink",
        )}
      >
        <span className={active ? "" : AREAS[entry.area].text}>
          <Icon active={active} size={21}>
            {entry.icon}
          </Icon>
        </span>
        {entry.label}
      </NavLink>
    );
  };

  return (
    <aside
      className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col overflow-y-auto bg-surface px-4 py-6 lg:flex"
      aria-label="Nawigacja główna"
    >
      <NavLink to="/" className="flex items-center gap-3 px-3">
        <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-[11px]" />
        <span className="display text-[28px]">Porto</span>
      </NavLink>

      <nav className="mt-7 grid gap-1">{TABS.map(item)}</nav>
      <nav className="mt-4 grid gap-1 border-t border-line pt-4">{EXTRA.map(item)}</nav>

      <div className="mt-auto grid gap-2 pt-6">
        {xp && (
          <NavLink to="/postep" className="block rounded-xl px-3 py-2 hover:bg-surface-2">
            <div className="display text-[20px]">{xp.title}</div>
            <div className="mb-2 mt-0.5 flex items-baseline justify-between gap-2 text-[13.5px] text-ink-2 tnum">
              <span>Poziom {xp.level}</span>
              <span>{xp.total} XP</span>
            </div>
            <Bar value={xp.progress} label={`Postęp do poziomu ${xp.level + 1}`} className="h-2" />
          </NavLink>
        )}
        <nav className="grid gap-1">{item(SETTINGS)}</nav>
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
