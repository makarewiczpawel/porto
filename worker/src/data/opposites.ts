/**
 * Przeciwieństwa: słowo|znaczenie|słowo przeciwne|znaczenie. Każda para działa w obie strony.
 *
 * Znaczenie jest częścią opisu ze słownika — odróżnia homonimy i trafia na ekran.
 * W sesji przeciwieństwo widać dopiero, gdy jest już utrwalone (services/taskBuilder.ts):
 * dwa nowe, pokrewne słowa naraz częściej się mylą (Nakata i Suzuki, 2019).
 * Poprawności pilnuje test/opposites.test.ts.
 */
export const OPPOSITES_TEXT = `
sim|tak|não|nie
bem|dobrze|mal|źle
perto|blisko|longe|daleko
muito|dużo|pouco|mało
mais|więcej|menos|mniej
sempre|zawsze|nunca|nigdy
devagar|powoli|depressa|szybko
cedo|wcześnie|tarde|późno
antes|wcześniej|depois|potem
geralmente|zazwyczaj|raramente|rzadko
felizmente|na szczęście|infelizmente|niestety
cá|tutaj|lá|tam
juntos|razem|sozinho|sam
com|z (kimś)|sem|bez
desde|od|até|aż do
branco|biały|preto|czarny
grande|duży|pequeno|mały
novo|nowy|velho|stary
jovem|młody|velho|stary
bonito|ładny|feio|brzydki
alto|wysoki|baixo|niski
comprido|długi|curto|krótki
rápido|szybki|lento|wolny
fácil|łatwy|difícil|trudny
caro|drogi|barato|tani
aberto|otwarty|fechado|zamknięty
quente|gorący|fresco|chłodny
doce|słodki|amargo|gorzki
doce|słodki|salgado|słony
limpo|czysty|sujo|brudny
divertido|zabawny|aborrecido|nudny
calmo|spokojny|nervoso|zdenerwowany
trabalhador|pracowity|preguiçoso|leniwy
magro|szczupły|gordo|gruby
feliz|szczęśliwy|triste|smutny
saudável|zdrowy|doente|chory
comprar|kupować|vender|sprzedawać
abrir|otwierać|fechar|zamykać
ligar|włączyć|desligar|wyłączyć
rir|śmiać się|chorar|płakać
entrar|wchodzić|sair|wychodzić
ir|iść|vir|przychodzić
começar|zaczynać|acabar|kończyć
levar|zanosić|trazer|przynosić
pôr|kłaść|tirar|zdejmować
perder|gubić|encontrar|znajdować
subir|wchodzić (na górę)|descer|schodzić
sentar-se|siadać|levantar-se|wstawać
lembrar-se|pamiętać|esquecer|zapominać
perguntar|pytać|responder|odpowiadać
ensinar|uczyć (kogoś)|aprender|uczyć się
trabalhar|pracować|descansar|odpoczywać
verão|lato|inverno|zima
calor|upał|frio|zimno
sol|słońce|chuva|deszcz
chegada|przyjazd|partida|odjazd
cidade|miasto|campo|wieś
chão|podłoga|teto|sufit
`;

export interface Opposite {
  pt: string;
  pl: string;
}

const byWord = new Map<string, { meaning: string; opposite: Opposite }[]>();
const add = (pt: string, meaning: string, opposite: Opposite) => {
  const list = byWord.get(pt);
  if (list) list.push({ meaning, opposite });
  else byWord.set(pt, [{ meaning, opposite }]);
};
for (const line of OPPOSITES_TEXT.trim().split('\n')) {
  const [a, aPl, b, bPl] = line.split('|');
  add(a, aPl, { pt: b, pl: bPl });
  add(b, bPl, { pt: a, pl: aPl });
}

/** Przeciwieństwa pozycji słownika; pusta lista, gdy słowo ich nie ma. */
export function oppositesFor(item: { pt: string; pl: string; type: string }): Opposite[] {
  if (item.type !== 'word') return [];
  return (byWord.get(item.pt) ?? []).filter((e) => item.pl.includes(e.meaning)).map((e) => e.opposite);
}
