import type { Opposite, WordLink } from "@/api/types";
import { cx } from "./ui";

const LANG: Record<WordLink["lang"], string> = { pl: "po polsku", en: "po angielsku", pt: "po portugalsku" };

const TITLE: Record<WordLink["kind"], (link: WordLink) => string> = {
  similar: (link) => `Podobne ${LANG[link.lang]}`,
  keyword: () => "Skojarzenie, wyobraź to sobie",
  parts: () => "Z czego się składa",
  trap: (link) => (link.lang === "pt" ? "Nie pomyl ze słowem" : `Fałszywy przyjaciel ${LANG[link.lang]}`),
};

/**
 * Most między portugalskim słowem a polskim albo angielskim.
 *
 * Pokazuje się dopiero po odpowiedzi: przed nią byłby podpowiedzią i zabrał
 * to, co uczy najmocniej, czyli samo przypominanie.
 */
export function WordLinks({
  links = [],
  opposites = [],
  className,
}: {
  links?: WordLink[];
  opposites?: Opposite[];
  className?: string;
}) {
  if (!links.length && !opposites.length) return null;
  return (
    <ul className={cx("grid gap-2 text-left", className)}>
      {links.map((link) => (
        <li
          key={`${link.kind}-${link.word}`}
          className={cx("rounded-xl px-3.5 py-2.5 text-ink", link.kind === "trap" ? "bg-warm-soft" : "bg-surface")}
        >
          <div className="text-[14px] font-medium text-ink-2">{TITLE[link.kind](link)}</div>
          <div className="text-[16px] leading-snug">
            <b className="font-semibold">{link.word}</b>
            {link.note && <span className="text-ink-2">: {link.note}</span>}
          </div>
        </li>
      ))}
      {opposites.length > 0 && (
        <li className="rounded-xl bg-surface px-3.5 py-2.5 text-ink">
          <div className="text-[14px] font-medium text-ink-2">
            {opposites.length > 1 ? "Przeciwieństwa" : "Przeciwieństwo"}
          </div>
          {opposites.map((opposite) => (
            <div key={opposite.pt} className="text-[16px] leading-snug">
              <b className="pt font-semibold">{opposite.pt}</b>
              <span className="text-ink-2">: {opposite.pl}</span>
            </div>
          ))}
        </li>
      )}
    </ul>
  );
}
