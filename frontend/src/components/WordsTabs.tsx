/** Słownik i talie to dwa widoki tych samych słów — przełącznik nad obydwoma. */
import { NavLink } from "react-router-dom";

import { cx } from "./ui";

export function WordsTabs() {
  return (
    <nav className="mb-5 flex gap-1 rounded-2xl bg-surface-2 p-1 lg:hidden" aria-label="Słowa">
      {[
        ["/slownik", "Słownik"],
        ["/talie", "Talie"],
      ].map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => cx("flex-1 rounded-xl py-2.5 text-center text-[16px] font-semibold", isActive ? "bg-verde text-white" : "text-ink-2")}
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
