/** Kształty odpowiedzi — te same pola co modele Pydantic w app/schemas. */
import type { CurrentUser, SettingsRow, UserRow } from './env';
import { linksFor } from './data/links';
import { oppositesFor } from './data/opposites';
import { bool, json } from './db';
import { type Deck, type Item, displayPt } from './services/catalog';

export const userOut = (u: UserRow) => ({ id: u.id, email: u.email, display_name: u.display_name, timezone: u.timezone });

export const settingsOut = (s: SettingsRow) => ({
  daily_goal: s.daily_goal,
  new_per_day: s.new_per_day,
  review_limit: s.review_limit,
  desired_retention: Number(s.desired_retention),
  enabled_modes: json<string[]>(s.enabled_modes, []),
  tts_voice: s.tts_voice,
  tts_speed: Number(s.tts_speed),
  autoplay_audio: bool(s.autoplay_audio),
  accent_strict: bool(s.accent_strict),
});

export const meOut = (u: CurrentUser) => ({ user: userOut(u), settings: settingsOut(u.settings) });

export const itemOut = (item: Item, audio: Record<string, string> = {}) => ({
  id: item.id,
  type: item.type,
  pt: item.pt,
  display_pt: displayPt(item),
  pl: item.pl,
  variant: item.variant,
  part_of_speech: item.part_of_speech,
  gender: item.gender,
  article: item.article,
  plural: item.plural,
  ipa: item.ipa,
  cefr_level: item.cefr_level,
  notes: item.notes,
  links: linksFor(item),
  opposites: oppositesFor(item),
  reply_pt: item.reply_pt,
  reply_pl: item.reply_pl,
  source: item.source,
  verified: item.verified,
  audio_url: audio.pt ?? null,
  reply_audio_url: null as string | null,
});

export const deckOut = (deck: Deck, counts?: { total?: number; due?: number; learned?: number; untouched?: number }) => {
  const total = counts?.total ?? 0;
  return {
    id: deck.id,
    slug: deck.slug,
    name: deck.name,
    description: deck.description,
    cefr_level: deck.cefr_level,
    icon: deck.icon,
    position: deck.position,
    total,
    due: counts?.due ?? 0,
    learned: counts?.learned ?? 0,
    untouched: counts?.untouched ?? total,
  };
};
