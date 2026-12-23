/**
 * Czytanki wbudowane: krótkie teksty po portugalsku europejskim z życia w
 * Porto, od A1 do A2. Zdania są krótkie, bo każde ma swoje nagranie i da się
 * je powtórzyć na głos.
 */
export interface ReadingSentence {
  pt: string;
  pl: string;
}
export interface ReadingQuestion {
  pt: string;
  pl: string;
  options: string[];
  /** Numer poprawnej odpowiedzi w `options`. */
  answer: number;
}
export interface Reading {
  id: string;
  title_pt: string;
  title_pl: string;
  level: 'A1' | 'A2' | 'B1';
  /** Obrazek okładki we froncie. */
  scene: Scene;
  sentences: ReadingSentence[];
  questions: ReadingQuestion[];
}
export const SCENES = ['cafe', 'eletrico', 'mercado', 'praia', 'chuva', 'ponte', 'comboio', 'cozinha', 'casa', 'festa', 'noite', 'cidade'] as const;
export type Scene = (typeof SCENES)[number];

const s = (pt: string, pl: string): ReadingSentence => ({ pt, pl });
const q = (pt: string, pl: string, options: string[], answer: number): ReadingQuestion => ({ pt, pl, options, answer });

export const READINGS: Reading[] = [
  {
    id: 'um-cafe-por-favor', title_pt: 'Um café, por favor', title_pl: 'Kawę poproszę', level: 'A1', scene: 'cafe',
    sentences: [
      s('São nove horas da manhã.', 'Jest dziewiąta rano.'),
      s('A Ana entra num café perto de casa.', 'Ana wchodzi do kawiarni blisko domu.'),
      s('O café é pequeno e bonito.', 'Kawiarnia jest mała i ładna.'),
      s('«Bom dia! Um café e um pastel de nata, por favor.»', '„Dzień dobry! Poproszę kawę i pastel de nata”.'),
      s('O empregado sorri e pergunta: «Mais alguma coisa?»', 'Kelner uśmiecha się i pyta: „Coś jeszcze?”'),
      s('«Não, obrigada. Quanto é?»', '„Nie, dziękuję. Ile płacę?”'),
      s('«São dois euros e vinte.»', '„Dwa euro dwadzieścia”.'),
      s('A Ana bebe o café e olha para a rua.', 'Ana pije kawę i patrzy na ulicę.'),
    ],
    questions: [
      q('O que é que a Ana come?', 'Co je Ana?', ['Um pastel de nata', 'Uma sopa', 'Um peixe'], 0),
      q('Quanto custa tudo?', 'Ile to wszystko kosztuje?', ['Nove euros', 'Dois euros e vinte', 'Vinte euros'], 1),
      q('Como é o café?', 'Jaka jest kawiarnia?', ['Grande e feio', 'Pequeno e bonito', 'Longe de casa'], 1),
    ],
  },
  {
    id: 'a-minha-casa', title_pt: 'A minha casa nova', title_pl: 'Mój nowy dom', level: 'A1', scene: 'casa',
    sentences: [
      s('O Miguel tem uma casa nova no Porto.', 'Miguel ma nowe mieszkanie w Porto.'),
      s('A casa tem uma cozinha, uma sala e dois quartos.', 'Mieszkanie ma kuchnię, salon i dwie sypialnie.'),
      s('A cozinha é amarela e tem uma janela grande.', 'Kuchnia jest żółta i ma duże okno.'),
      s('Na sala há um sofá azul e uma mesa.', 'W salonie jest niebieska kanapa i stół.'),
      s('O gato dorme sempre em cima do sofá.', 'Kot zawsze śpi na kanapie.'),
      s('A casa de banho é pequena, mas tem uma banheira.', 'Łazienka jest mała, ale ma wannę.'),
      s('Da janela, o Miguel vê o rio.', 'Z okna Miguel widzi rzekę.'),
      s('Ele gosta muito da casa nova.', 'Bardzo lubi swoje nowe mieszkanie.'),
    ],
    questions: [
      q('De que cor é a cozinha?', 'Jakiego koloru jest kuchnia?', ['Azul', 'Amarela', 'Verde'], 1),
      q('Onde dorme o gato?', 'Gdzie śpi kot?', ['Em cima do sofá', 'Debaixo da mesa', 'Na cozinha'], 0),
      q('O que é que o Miguel vê da janela?', 'Co Miguel widzi z okna?', ['O mar', 'A praia', 'O rio'], 2),
    ],
  },
  {
    id: 'no-mercado', title_pt: 'No mercado', title_pl: 'Na targu', level: 'A1', scene: 'mercado',
    sentences: [
      s('Ao sábado, a Rita vai ao mercado.', 'W soboty Rita chodzi na targ.'),
      s('Ela compra fruta, legumes e peixe.', 'Kupuje owoce, warzywa i ryby.'),
      s('«Quanto custam as laranjas?»', '„Ile kosztują pomarańcze?”'),
      s('«Um euro e meio o quilo.»', '„Półtora euro za kilogram”.'),
      s('«Queria dois quilos, por favor.»', '„Poproszę dwa kilogramy”.'),
      s('Depois, a Rita compra pão e queijo.', 'Potem Rita kupuje chleb i ser.'),
      s('O saco está cheio e muito pesado.', 'Torba jest pełna i bardzo ciężka.'),
      s('Hoje o almoço é peixe com batatas.', 'Dzisiaj na obiad jest ryba z ziemniakami.'),
    ],
    questions: [
      q('Quando é que a Rita vai ao mercado?', 'Kiedy Rita chodzi na targ?', ['Ao domingo', 'Ao sábado', 'À noite'], 1),
      q('Quantos quilos de laranjas compra?', 'Ile kilogramów pomarańczy kupuje?', ['Dois', 'Um', 'Cinco'], 0),
      q('O que é o almoço?', 'Co jest na obiad?', ['Carne com arroz', 'Pão com queijo', 'Peixe com batatas'], 2),
    ],
  },
  {
    id: 'esta-a-chover', title_pt: 'Está a chover', title_pl: 'Pada deszcz', level: 'A1', scene: 'chuva',
    sentences: [
      s('Hoje está a chover no Porto.', 'Dzisiaj w Porto pada deszcz.'),
      s('O Pedro não tem guarda-chuva.', 'Pedro nie ma parasola.'),
      s('Está frio e a rua está vazia.', 'Jest zimno, a ulica jest pusta.'),
      s('O autocarro está atrasado.', 'Autobus jest spóźniony.'),
      s('Uma senhora diz: «Venha para aqui!»', 'Pewna pani mówi: „Niech pan tu podejdzie!”'),
      s('Ela tem um guarda-chuva vermelho muito grande.', 'Ma bardzo duży czerwony parasol.'),
      s('«Muito obrigado!», diz o Pedro.', '„Bardzo dziękuję!”, mówi Pedro.'),
      s('Dez minutos depois, chega o autocarro.', 'Dziesięć minut później przyjeżdża autobus.'),
    ],
    questions: [
      q('O que é que o Pedro não tem?', 'Czego Pedro nie ma?', ['Um bilhete', 'Um guarda-chuva', 'Um telemóvel'], 1),
      q('De que cor é o guarda-chuva da senhora?', 'Jakiego koloru jest parasol tej pani?', ['Vermelho', 'Preto', 'Azul'], 0),
      q('Quando chega o autocarro?', 'Kiedy przyjeżdża autobus?', ['Uma hora depois', 'Não chega', 'Dez minutos depois'], 2),
    ],
  },
  {
    id: 'domingo-na-praia', title_pt: 'Domingo na praia', title_pl: 'Niedziela na plaży', level: 'A1', scene: 'praia',
    sentences: [
      s('É domingo e está sol.', 'Jest niedziela i świeci słońce.'),
      s('A família Silva vai à praia de manhã.', 'Rodzina Silva jedzie rano na plażę.'),
      s('A água está fria, mas as crianças gostam.', 'Woda jest zimna, ale dzieci to lubią.'),
      s('O pai lê um livro e a mãe dorme.', 'Tata czyta książkę, a mama śpi.'),
      s('Ao meio-dia, comem sandes de queijo e melancia.', 'W południe jedzą kanapki z serem i arbuza.'),
      s('À tarde, o vento está muito forte.', 'Po południu wieje bardzo silny wiatr.'),
      s('O chapéu do pai voa para o mar!', 'Kapelusz taty odlatuje do morza!'),
      s('Todos riem e voltam para casa.', 'Wszyscy się śmieją i wracają do domu.'),
    ],
    questions: [
      q('Como está a água?', 'Jaka jest woda?', ['Quente', 'Fria', 'Suja'], 1),
      q('O que faz o pai?', 'Co robi tata?', ['Lê um livro', 'Dorme', 'Nada no mar'], 0),
      q('O que voa para o mar?', 'Co odlatuje do morza?', ['A toalha', 'O livro', 'O chapéu'], 2),
    ],
  },
  {
    id: 'o-dia-da-marta', title_pt: 'O dia da Marta', title_pl: 'Dzień Marty', level: 'A1', scene: 'cidade',
    sentences: [
      s('A Marta acorda às sete horas.', 'Marta budzi się o siódmej.'),
      s('Toma o pequeno-almoço: leite, pão e fruta.', 'Je śniadanie: mleko, chleb i owoce.'),
      s('Às oito e meia, vai a pé para o trabalho.', 'O wpół do dziewiątej idzie pieszo do pracy.'),
      s('Ela trabalha numa farmácia no centro.', 'Pracuje w aptece w centrum.'),
      s('À uma hora, almoça com uma colega.', 'O pierwszej je obiad z koleżanką.'),
      s('Depois do trabalho, vai ao ginásio.', 'Po pracy idzie na siłownię.'),
      s('À noite, fala com a mãe ao telefone.', 'Wieczorem rozmawia z mamą przez telefon.'),
      s('Às onze horas já está a dormir.', 'O jedenastej już śpi.'),
    ],
    questions: [
      q('Onde trabalha a Marta?', 'Gdzie pracuje Marta?', ['Numa farmácia', 'Num restaurante', 'Numa escola'], 0),
      q('Como vai para o trabalho?', 'Jak jedzie do pracy?', ['De carro', 'De metro', 'A pé'], 2),
      q('Com quem fala à noite?', 'Z kim rozmawia wieczorem?', ['Com uma colega', 'Com a mãe', 'Com o médico'], 1),
    ],
  },
  {
    id: 'o-eletrico', title_pt: 'O elétrico número um', title_pl: 'Tramwaj numer jeden', level: 'A2', scene: 'eletrico',
    sentences: [
      s('O elétrico número um passa ao lado do rio.', 'Tramwaj numer jeden jeździ wzdłuż rzeki.'),
      s('É antigo, amarelo e faz muito barulho.', 'Jest stary, żółty i robi dużo hałasu.'),
      s('Os turistas tiram fotografias pela janela.', 'Turyści robią zdjęcia przez okno.'),
      s('O senhor António conduz o elétrico há trinta anos.', 'Pan António prowadzi ten tramwaj od trzydziestu lat.'),
      s('Conhece todas as ruas e quase todos os vizinhos.', 'Zna wszystkie ulice i prawie wszystkich sąsiadów.'),
      s('Uma menina pergunta: «Porque é que anda tão devagar?»', 'Dziewczynka pyta: „Dlaczego to jedzie tak wolno?”'),
      s('Ele responde: «Para tu veres melhor a cidade.»', 'Odpowiada: „Żebyś lepiej widziała miasto”.'),
      s('A menina olha para o rio e sorri.', 'Dziewczynka patrzy na rzekę i się uśmiecha.'),
      s('A viagem acaba perto do mar.', 'Podróż kończy się blisko morza.'),
    ],
    questions: [
      q('Há quanto tempo o senhor António conduz o elétrico?', 'Od jak dawna pan António prowadzi tramwaj?', ['Há três anos', 'Há trinta anos', 'Desde ontem'], 1),
      q('Porque é que o elétrico anda devagar?', 'Dlaczego według niego tramwaj jedzie wolno?', ['Para se ver melhor a cidade', 'Porque está avariado', 'Porque chove'], 0),
      q('Onde acaba a viagem?', 'Gdzie kończy się podróż?', ['Na estação', 'No mercado', 'Perto do mar'], 2),
    ],
  },
  {
    id: 'comboio-para-lisboa', title_pt: 'O comboio para Lisboa', title_pl: 'Pociąg do Lizbony', level: 'A2', scene: 'comboio',
    sentences: [
      s('A Sofia está na estação de Campanhã.', 'Sofia jest na dworcu Campanhã.'),
      s('O comboio para Lisboa parte às dez e quarenta.', 'Pociąg do Lizbony odjeżdża o dziesiątej czterdzieści.'),
      s('Ela já tem o bilhete no telemóvel.', 'Ma już bilet w telefonie.'),
      s('De repente, ouve: «O comboio vai partir da linha cinco.»', 'Nagle słyszy: „Pociąg odjedzie z toru piątego”.'),
      s('A Sofia está na linha dois!', 'Sofia jest na torze drugim!'),
      s('Pega na mala e corre pelas escadas.', 'Łapie walizkę i biegnie po schodach.'),
      s('Entra na carruagem um minuto antes da partida.', 'Wsiada do wagonu minutę przed odjazdem.'),
      s('O lugar dela é à janela.', 'Jej miejsce jest przy oknie.'),
      s('Agora pode descansar durante três horas.', 'Teraz może odpoczywać przez trzy godziny.'),
    ],
    questions: [
      q('Onde está o bilhete da Sofia?', 'Gdzie jest bilet Sofii?', ['Na mala', 'No telemóvel', 'Em casa'], 1),
      q('De que linha parte o comboio?', 'Z którego toru odjeżdża pociąg?', ['Da linha cinco', 'Da linha dois', 'Da linha dez'], 0),
      q('Quanto tempo dura a viagem?', 'Ile trwa podróż?', ['Uma hora', 'Dez horas', 'Três horas'], 2),
    ],
  },
  {
    id: 'a-receita-da-avo', title_pt: 'A receita da avó', title_pl: 'Przepis babci', level: 'A2', scene: 'cozinha',
    sentences: [
      s('O Tiago quer fazer o caldo verde da avó.', 'Tiago chce ugotować caldo verde swojej babci.'),
      s('Telefona-lhe e pergunta o que precisa.', 'Dzwoni do niej i pyta, czego potrzebuje.'),
      s('«Batatas, couve, uma cebola, alho e chouriço.»', '„Ziemniaki, kapusta, cebula, czosnek i chouriço”.'),
      s('Primeiro, coze as batatas com a cebola e o alho.', 'Najpierw gotuje ziemniaki z cebulą i czosnkiem.'),
      s('Depois, corta a couve muito fininha.', 'Potem bardzo cienko kroi kapustę.'),
      s('No fim, junta azeite e um pouco de sal.', 'Na koniec dodaje oliwę i trochę soli.'),
      s('A sopa cheira muito bem.', 'Zupa pachnie bardzo dobrze.'),
      s('O Tiago prova e diz: «Falta alguma coisa…»', 'Tiago próbuje i mówi: „Czegoś brakuje…”'),
      s('A avó ri: «Falta a avó! Vou já para aí.»', 'Babcia się śmieje: „Brakuje babci! Już do ciebie idę”.'),
    ],
    questions: [
      q('O que é que o Tiago quer fazer?', 'Co Tiago chce zrobić?', ['Um bolo', 'Uma sopa', 'Uma salada'], 1),
      q('Como corta a couve?', 'Jak kroi kapustę?', ['Muito fininha', 'Em pedaços grandes', 'Não a corta'], 0),
      q('O que falta à sopa?', 'Czego według babci brakuje zupie?', ['Sal', 'Azeite', 'A avó'], 2),
    ],
  },
  {
    id: 'a-ponte', title_pt: 'Do outro lado da ponte', title_pl: 'Po drugiej stronie mostu', level: 'A2', scene: 'ponte',
    sentences: [
      s('A ponte liga o Porto a Vila Nova de Gaia.', 'Most łączy Porto z Vila Nova de Gaia.'),
      s('Em cima passa o metro, em baixo passam os carros.', 'Górą jeździ metro, dołem jeżdżą samochody.'),
      s('A Inês mora no Porto e trabalha em Gaia.', 'Inês mieszka w Porto, a pracuje w Gai.'),
      s('Todos os dias atravessa a ponte a pé.', 'Codziennie przechodzi przez most pieszo.'),
      s('De manhã, há nevoeiro e quase não se vê o rio.', 'Rano jest mgła i prawie nie widać rzeki.'),
      s('Ao fim da tarde, as casas ficam cor de laranja.', 'Późnym popołudniem domy robią się pomarańczowe.'),
      s('Ela para sempre no meio da ponte.', 'Zawsze zatrzymuje się na środku mostu.'),
      s('«É a melhor parte do meu dia», diz ela.', '„To najlepsza część mojego dnia”, mówi.'),
    ],
    questions: [
      q('Onde trabalha a Inês?', 'Gdzie pracuje Inês?', ['No Porto', 'Em Gaia', 'Em Lisboa'], 1),
      q('Como está o tempo de manhã?', 'Jaka jest pogoda rano?', ['Há nevoeiro', 'Há sol', 'Está a nevar'], 0),
      q('O que é que passa em cima da ponte?', 'Co jeździ górą mostu?', ['Os carros', 'Os barcos', 'O metro'], 2),
    ],
  },
  {
    id: 'noite-de-sao-joao', title_pt: 'A noite de São João', title_pl: 'Noc świętojańska', level: 'A2', scene: 'festa',
    sentences: [
      s('Na noite de 23 de junho, ninguém dorme no Porto.', 'W nocy 23 czerwca nikt w Porto nie śpi.'),
      s('É a festa de São João.', 'To święto São João.'),
      s('As ruas cheiram a sardinhas assadas.', 'Ulice pachną pieczonymi sardynkami.'),
      s('As pessoas batem na cabeça umas das outras com martelos de plástico.', 'Ludzie uderzają się nawzajem po głowach plastikowymi młotkami.'),
      s('Parece estranho, mas é muito divertido.', 'Wydaje się to dziwne, ale jest bardzo zabawne.'),
      s('Os balões de papel sobem devagar no céu.', 'Papierowe lampiony powoli wznoszą się w niebo.'),
      s('À meia-noite, há fogo de artifício sobre o rio.', 'O północy nad rzeką są fajerwerki.'),
      s('Quando o sol nasce, muita gente está na praia.', 'Gdy wschodzi słońce, wiele osób jest na plaży.'),
    ],
    questions: [
      q('A que cheiram as ruas?', 'Czym pachną ulice?', ['A flores', 'A sardinhas assadas', 'A café'], 1),
      q('Quando há fogo de artifício?', 'Kiedy są fajerwerki?', ['À meia-noite', 'Ao meio-dia', 'De manhã'], 0),
      q('Onde está muita gente ao nascer do sol?', 'Gdzie jest wiele osób o wschodzie słońca?', ['No mercado', 'Em casa', 'Na praia'], 2),
    ],
  },
  {
    id: 'as-chaves', title_pt: 'Onde estão as chaves?', title_pl: 'Gdzie są klucze?', level: 'A2', scene: 'noite',
    sentences: [
      s('São onze da noite e o Rui chega a casa cansado.', 'Jest jedenasta w nocy i Rui wraca do domu zmęczony.'),
      s('Procura as chaves no bolso, mas não as encontra.', 'Szuka kluczy w kieszeni, ale ich nie znajduje.'),
      s('Procura também na mochila. Nada.', 'Szuka też w plecaku. Nic.'),
      s('Telefona ao irmão, mas ele não atende.', 'Dzwoni do brata, ale on nie odbiera.'),
      s('A vizinha do segundo andar abre a janela.', 'Sąsiadka z drugiego piętra otwiera okno.'),
      s('«Rui, as tuas chaves estão na porta!»', '„Rui, twoje klucze są w drzwiach!”'),
      s('Ele olha: estão lá desde a manhã.', 'Patrzy: są tam od rana.'),
      s('«Que sorte ter uma vizinha assim», pensa o Rui.', '„Co za szczęście mieć taką sąsiadkę”, myśli Rui.'),
    ],
    questions: [
      q('Onde estão as chaves?', 'Gdzie są klucze?', ['Na mochila', 'Na porta', 'No bolso'], 1),
      q('Quem ajuda o Rui?', 'Kto pomaga Ruiowi?', ['A vizinha', 'O irmão', 'A polícia'], 0),
      q('Desde quando estão lá as chaves?', 'Od kiedy są tam klucze?', ['Desde ontem', 'Há uma hora', 'Desde a manhã'], 2),
    ],
  },
];
