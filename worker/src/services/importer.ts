/** Wczytywanie słówek z CSV — jak app/services/importer.py. */
export const MAX_ROWS = 2000;
const LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
const TYPES = new Set(['word', 'phrase', 'sentence']);
const GENDERS = new Set(['m', 'f', 'mf']);
const ARTICLES = ['a', 'o', 'as', 'os', 'um', 'uma'];
const ALIASES: Record<string, Set<string>> = {
  pt: new Set(['pt', 'portugalski', 'portuguese', 'słowo', 'slowo', 'wyrażenie', 'wyrazenie']),
  pl: new Set(['pl', 'polski', 'polish', 'tłumaczenie', 'tlumaczenie', 'znaczenie']),
  type: new Set(['type', 'typ']),
  level: new Set(['level', 'poziom', 'cefr', 'cefr_level']),
  pos: new Set(['pos', 'część mowy', 'czesc mowy', 'part_of_speech', 'odmiana']),
  article: new Set(['article', 'rodzajnik']),
  gender: new Set(['gender', 'rodzaj']),
  notes: new Set(['notes', 'notatka', 'uwagi', 'uwaga']),
  example_pt: new Set(['example_pt', 'przyklad_pt', 'przykład_pt', 'zdanie_pt']),
  example_pl: new Set(['example_pl', 'przyklad_pl', 'przykład_pl', 'zdanie_pl']),
};

export interface Row {
  line: number;
  pt: string;
  pl: string;
  type: string;
  cefr_level: string;
  part_of_speech: string | null;
  article: string | null;
  gender: string | null;
  notes: string | null;
  example_pt: string | null;
  example_pl: string | null;
}
export interface Problem {
  line: number;
  reason: string;
  raw: string;
}

function sniffDelimiter(text: string): string {
  const head = text.slice(0, 4000);
  let best = ';';
  let bestCount = -1;
  for (const sep of [';', '\t', ',']) {
    const n = head.split(sep).length - 1;
    if (n > bestCount) {
      best = sep;
      bestCount = n;
    }
  }
  return bestCount > 0 ? best : ',';
}

/** Czytnik CSV w stylu modułu csv z Pythona (cudzysłowy, podwojone cudzysłowy, nowe linie w polach). */
export function readCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atStart = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
      atStart = true;
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atStart = true;
    } else {
      cell += ch;
      atStart = false;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function headerMap(cells: string[]): Record<string, number> | null {
  const lowered = cells.map((c) => c.trim().toLowerCase().replace(/^"+|"+$/g, ''));
  const mapping: Record<string, number> = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const index = lowered.findIndex((c) => names.has(c));
    if (index >= 0) mapping[key] = index;
  }
  return 'pt' in mapping && 'pl' in mapping ? mapping : null;
}

function guessType(pt: string): string {
  let words = pt.split(/\s+/).filter(Boolean);
  if (words.length && ARTICLES.includes(words[0].toLowerCase())) words = words.slice(1);
  if (words.length >= 3 && '.?!'.includes(pt[pt.length - 1])) return 'sentence';
  return words.length > 1 ? 'phrase' : 'word';
}

const clean = (v: string | undefined | null) => {
  if (v === undefined || v === null) return null;
  const t = v.trim();
  return t || null;
};

export function parse(text: string): { rows: Row[]; problems: Problem[] } {
  const result = { rows: [] as Row[], problems: [] as Problem[] };
  if (!text.trim()) return result;
  const delimiter = sniffDelimiter(text);
  let numbered = readCsv(text, delimiter)
    .map((row, i) => [i + 1, row] as [number, string[]])
    .filter(([, row]) => row.some((c) => c.trim()));
  if (!numbered.length) return result;
  let mapping = headerMap(numbered[0][1]);
  const headerless = mapping === null;
  if (!headerless) numbered = numbered.slice(1);
  else mapping = { pt: 0, pl: 1 };
  const cell = (row: string[], key: string) => {
    const index = mapping![key];
    if (index === undefined || index >= row.length) return null;
    return clean(row[index]);
  };
  for (const [line, row] of numbered) {
    const raw = row.join(delimiter).slice(0, 200);
    if (result.rows.length >= MAX_ROWS) {
      result.problems.push({ line, reason: `Import obejmuje najwyżej ${MAX_ROWS} wierszy.`, raw });
      break;
    }
    const pt = cell(row, 'pt');
    const pl = cell(row, 'pl');
    if (!pt || !pl) {
      result.problems.push({ line, reason: 'Brakuje portugalskiego albo polskiego.', raw });
      continue;
    }
    if (pt.length > 200 || pl.length > 200) {
      result.problems.push({ line, reason: 'Tekst dłuższy niż 200 znaków.', raw });
      continue;
    }
    let level: string;
    let declaredType: string;
    let note: string | null;
    if (headerless) {
      const extras = row.slice(2).map(clean).filter((v): v is string => Boolean(v));
      level = extras.find((v) => LEVELS.has(v.toUpperCase()))?.toUpperCase() ?? 'A1';
      declaredType = extras.find((v) => TYPES.has(v.toLowerCase()))?.toLowerCase() ?? '';
      const leftovers = extras.filter((v) => !LEVELS.has(v.toUpperCase()) && !TYPES.has(v.toLowerCase()));
      note = leftovers[0] ?? null;
    } else {
      level = (cell(row, 'level') ?? 'A1').toUpperCase();
      declaredType = (cell(row, 'type') ?? '').toLowerCase();
      note = cell(row, 'notes');
    }
    if (!LEVELS.has(level)) {
      result.problems.push({ line, reason: `Nieznany poziom ${level}; dozwolone: A1–C1.`, raw });
      continue;
    }
    let kind = declaredType;
    if (!TYPES.has(kind)) kind = guessType(pt) === 'sentence' ? 'sentence' : 'word';
    if (kind !== 'word') {
      result.problems.push({ line, reason: 'Porto uczy pojedynczych słów — zwroty i zdania pomijamy.', raw });
      continue;
    }
    let gender = (cell(row, 'gender') ?? '').toLowerCase() || null;
    if (gender !== null && !GENDERS.has(gender)) gender = null;
    result.rows.push({
      line,
      pt,
      pl,
      type: kind,
      cefr_level: level,
      part_of_speech: cell(row, 'pos'),
      article: cell(row, 'article'),
      gender,
      notes: note,
      example_pt: cell(row, 'example_pt'),
      example_pl: cell(row, 'example_pl'),
    });
  }
  return result;
}
