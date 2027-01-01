/**
 * Skojarzenia słówek z polskim albo angielskim — to, które jest bliżej.
 *
 * Wiersz: słowo|rodzaj|język|słowo podobne|dopowiedzenie
 *   =  słowo podobne i brzmieniem, i znaczeniem (dopowiedzenie, gdy znaczy trochę co innego)
 *   ~  słowo-klucz: podobne tylko brzmieniem, dopowiedzenie to obraz do wyobrażenia
 *   +  z czego słowo jest złożone (po portugalsku)
 *   !  fałszywy przyjaciel: wygląda znajomo, znaczy co innego (dopowiedzenie mówi co)
 * Homonimy: słowo#początek polskiego znaczenia. Jedno słowo może mieć skojarzenie i ostrzeżenie.
 *
 * Nie każde słowo ma tu wiersz — naciągane skojarzenie jest gorsze niż żadne.
 * Poprawności pilnuje test/links.test.ts.
 */
export const LINKS_TEXT = `
talvez|+|pt|tal + vez|„tal” taki, „vez” raz: taki raz, być może
não|=|en|no|
um|=|pl|unikat|jedyny egzemplarz
dois|=|pl|dwa|
três|=|pl|trzy|
quatro|=|pl|kwadrat|ma cztery boki
cinco|~|pl|cynk|Pięć palców dłoni pokrytych cynkiem.
seis|=|en|six|
sete|=|en|seven|
oito|=|pl|oktawa|osiem dźwięków
nove|!|pl|nowy|„nove” to dziewięć; nowy to „novo”
nove|=|en|nine|
dez|=|pl|decymetr|dziesiąta część metra
vinte|~|pl|winda|Winda zatrzymuje się na dwudziestym piętrze.
cem|=|pl|centymetr|setna część metra
mil|=|pl|milimetr|tysięczna część metra
hora|=|en|hour|
hora|!|pl|chora|„hora” to godzina, a „h” jest nieme
dia|=|pl|dieta|dieta w delegacji liczy się za dzień
semana|=|pl|siedem|siedem dni
mês|=|pl|miesiąc|
ano|=|en|annual|coroczny
ano|!|pl|ano|„ano” to rok, a nie potwierdzenie
hoje|~|pl|orze|Dziś rolnik orze pole. („h” nieme, czyta się „oże”)
amanhã|~|pl|a mania|A mania odkładania wszystkiego na jutro?
ontem|~|pl|on tam|On tam był wczoraj.
agora|~|pl|agora|Na greckiej agorze wszyscy krzyczą: teraz!
segunda-feira|=|pl|sekunda|drugi dzień tygodnia, drugi podział godziny
terça-feira|=|pl|tercja|trzecia część, tu trzeci dzień
quarta-feira|=|pl|kwarta|czwarta część, tu czwarty dzień
quinta-feira|=|pl|kwinta|piąty dźwięk, tu piąty dzień
sexta-feira|=|pl|seksta|szósty dźwięk, tu szósty dzień
sábado|=|pl|sobota|
domingo|~|pl|domino|W niedzielę cała rodzina gra w domino.
fim de semana|=|pl|finał|finał tygodnia
família|=|pl|familia|
pai|~|pl|paj|Ojciec przynosi do domu wielki paj z jagodami.
mãe|=|pl|mama|
pais|=|en|parents|
filho|=|pl|filia|oddział „córka” dużej firmy
filha|=|pl|filia|oddział „córka” dużej firmy
irmão|~|pl|Irma|Mój brat ożenił się z Irmą.
irmã|~|pl|Irma|Moja siostra ma na imię Irma.
marido|=|pl|mariaż|małżeństwo
esposa|=|en|spouse|małżonek
namorado|=|pl|amory|
namorada|=|pl|amory|
amigo|=|pl|amikalny|przyjacielski
amiga|=|pl|amikalny|przyjacielski
criança|=|pl|kreacja|ktoś świeżo stworzony
homem|=|en|human|człowiek
mulher|~|pl|muł|Kobieta nakłada muł na twarz w spa.
rapaz|~|en|rap|Chłopak rapuje na rogu ulicy.
rapariga|~|en|rap|Dziewczyna rapuje jeszcze lepiej niż chłopak.
senhor|=|pl|senior|starszy, szanowany
senhora|=|pl|seniorka|starsza, szanowana
vizinho|=|en|vicinity|okolica, sąsiedztwo
ementa|~|pl|emeryt|Emeryt długo czyta menu przez lupę.
conta|=|pl|konto|
conta|!|pl|konto|w restauracji „a conta” to rachunek do zapłaty
pequeno-almoço|+|pt|pequeno + almoço|mały obiad
almoço|~|pl|al + moc|Obiad daje moc na resztę dnia.
jantar|~|pl|jantar|Przy kolacji na stole świeci bursztyn, czyli jantar.
água|=|pl|akwarium|
vinho|=|pl|wino|
cerveja|~|pl|serwus|Serwus! Stawiam piwo.
pão|~|pl|pan|Pan Jan kroi chleb.
queijo|~|en|cage|Ser zamknięty w klatce przed myszą.
presunto|=|en|prosciutto|włoska szynka surowa
bacalhau|~|pl|bakalie|Dorsz obsypany bakaliami. Nie próbuj tego w domu.
arroz|=|pl|ryż|
batata|=|pl|batat|słodki ziemniak
carne|=|pl|karnawał|ostatnie dni z mięsem przed postem
peixe|~|pl|pejzaż|Pejzaż z wielką rybą na niebie.
sobremesa|+|pt|sobre + mesa|„sobre” na, „mesa” stół
talher|!|pl|talerz|„talher” to sztuciec, a talerz to „prato”
garfo|=|pl|graffiti|od rylca, którym się drapie
faca|~|pl|facet|Facet kroi chleb wielkim nożem.
colher|~|pl|kolia|Kolia zrobiona z łyżek.
prato|=|en|plate|
copo|=|en|cup|
empregado de mesa|=|en|employee|pracownik od stołu („mesa”)
comer|~|pl|komar|Komar też chce jeść.
beber|=|en|beverage|napój
loja|=|pl|loża|ten sam daleki przodek: małe pomieszczenie
supermercado|=|pl|supermarket|
mercado|=|pl|market|
dinheiro|=|pl|denar|dawna moneta
preço|=|en|price|
caro|!|en|car|„caro” to drogi, a samochód to „carro”
pagar|=|en|pay|
cartão|=|pl|karta|
cartão|!|pl|karton|„cartão” to najczęściej karta płatnicza
multibanco|+|pt|multi + banco|wiele banków w jednej maszynie
talão|=|pl|talon|
saco|=|pl|sakwa|
caixa|=|pl|kasa|
troco|~|pl|trochę|Zostało trochę drobnych, czyli reszta.
montra|=|en|demonstrate|pokazywać, tak jak witryna
comprar|~|pl|kompres|Kupuję kompres w aptece.
comprar|!|en|compare|„comprar” to kupować, porównywać to „comparar”
vender|=|en|vendor|sprzedawca
farmácia|=|en|pharmacy|
quiosque|=|pl|kiosk|
centro comercial|=|pl|centrum komercyjne|
aberto|=|pl|apertura|otwór, np. w obiektywie
casa|~|pl|kasa|Dom kosztuje dużo kasy.
apartamento|=|pl|apartament|ale to zwykłe mieszkanie
casa de banho|+|pt|casa + banho|dom kąpieli; „banho” jak angielskie „bath”
cozinha|=|en|cuisine|
quarto|=|pl|kwatera|miejsce do spania
sala|=|pl|sala|
porta|=|pl|portal|ozdobne wejście
janela|=|pl|Janus|rzymski bóg przejść, patrzy w obie strony
mesa|!|pl|msza|„mesa” to stół, msza to „missa”
mesa|~|pl|mesa|W mesie na statku stoi jeden długi stół.
cadeira|=|pl|katedra|dawniej krzesło biskupa albo profesora
cama|~|pl|kama|Kama śpi w wielkim łóżku.
chave|=|pl|klawisz|oba od łacińskiego „clavis”, klucz
luz|=|pl|iluminacja|
luz|!|pl|luz|„luz” to światło, a nie swoboda
frigorífico|=|en|refrigerator|
fogão|+|pt|fogo|„fogo” to ogień
máquina de lavar|=|pl|maszyna|maszyna do mycia
sofá|=|pl|sofa|
rés-do-chão|+|pt|rés + chão|równo z podłogą („chão”)
elevador|=|en|elevator|
varanda|=|pl|weranda|
arrendar|=|pl|arenda|dawna dzierżawa
comboio|=|pl|konwój|wagony jadą jeden za drugim
autocarro|+|pt|auto + carro|auto, tylko większe
elétrico|=|pl|elektryczny|pojazd na prąd
metro|=|pl|metro|
carro|=|en|car|
bicicleta|=|en|bicycle|
avião|=|pl|awiacja|lotnictwo
barco|=|pl|barka|
estação|=|pl|stacja|
paragem|+|pt|parar|„parar” to zatrzymywać się
bilhete|=|pl|bilet|
bilheteira|+|pt|bilhete|„bilhete” to bilet
aeroporto|=|en|airport|
longe|=|en|long|długa droga
rua|~|pl|rura|Na środku ulicy pękła rura.
praça|=|pl|plac|
praça|!|pl|praca|„praça” to plac, praca to „trabalho”
ponte|=|pl|ponton|most pontonowy
passeio|=|pl|pasaż|miejsce do przechodzenia
portagem|=|pl|portal|opłata przy bramie
trabalho|=|en|travel|dawniej podróż była ciężkim trudem
emprego|=|en|employ|
escritório|=|en|script|miejsce pisania
empresa|=|pl|impreza|dawniej „przedsięwzięcie”
empresa|!|pl|impreza|„empresa” to firma, impreza to „festa”
chefe|=|pl|szef|
colega|=|pl|kolega|
reunião|=|en|reunion|
horário|+|pt|hora|lista godzin
médico|=|pl|medyk|
professor|=|pl|profesor|
professor|!|pl|profesor|w Portugalii to każdy nauczyciel
enfermeiro|=|en|infirmary|izba chorych
engenheiro|=|en|engineer|
advogado|=|pl|adwokat|
cozinheiro|+|pt|cozinha|„cozinha” to kuchnia
motorista|=|pl|motor|
reforma|=|pl|reforma|ta sama pisownia
reforma|!|pl|reforma|na co dzień „reforma” to emerytura
ordenado|=|pl|ordynacja|porządek: stała, uporządkowana wypłata
entrevista|=|en|interview|
estágio|=|pl|staż|
estágio|!|en|stage|to staż, a nie scena
branco|=|pl|blankiet|biała, pusta kartka
preto|~|pl|pręt|Czarny, osmolony pręt z ogniska.
vermelho|=|en|vermilion|cynober, czerwony barwnik
azul|=|pl|lazur|
verde|=|en|verdant|soczyście zielony
amarelo|~|en|marigold|Żółty kwiat nagietka.
cinzento|=|en|incinerate|obrócić w popiół, czyli w coś szarego
castanho|=|pl|kasztan|
cor-de-rosa|=|pl|kolor róży|
grande|=|en|grand|
pequeno|~|pl|pekińczyk|Pekińczyk to mały pies.
novo|=|pl|nowy|
velho|=|pl|weteran|ktoś stary stażem
bonito|=|pl|bonus|coś dobrego
feio|~|pl|fe!|Fe, jakie brzydkie!
alto|=|pl|altana|stała kiedyś wysoko
alto|!|pl|alt|„alto” to wysoki, choć alt to niski głos kobiecy
baixo|=|pl|bas|niski głos
comprido|~|pl|kompres|Długi, długi bandaż na kompres.
curto|=|pl|kurtka|krótkie okrycie
rápido|=|en|rapid|
lento|=|pl|lento|w muzyce: wolno
fácil|=|en|facilitate|ułatwiać
difícil|=|en|difficult|
giro|~|pl|żyrafa|Ale fajna żyrafa!
esquisito|!|en|exquisite|„esquisito” to dziwny, a nie wyśmienity
tempo|=|pl|temporalny|związany z czasem
tempo|!|pl|tempo|w Portugalii to czas albo pogoda
sol|=|en|solar|
sol|!|pl|sól|„sol” to słońce, sól to „sal”
chuva|~|pl|szuwary|Deszcz pada na szuwary.
chover|~|pl|szufla|Leje, jakby ktoś wodę szuflą nabierał.
vento|=|pl|wentylator|robi wiatr
neve|~|pl|Newa|Newa zasypana śniegiem.
calor|=|pl|kaloria|jednostka ciepła
calor|!|en|color|„calor” to upał, kolor to „cor”
frio|=|pl|frigo|dawna nazwa lodów na patyku
nuvem|~|pl|nów|W nów księżyca widać tylko chmury.
nevoeiro|=|pl|nebulizator|robi mgiełkę
primavera|=|pl|prima|pierwsza pora roku
verão|~|pl|weranda|Lato spędzam na werandzie.
outono|=|en|autumn|
inverno|~|pl|inwersja|Zimą inwersja zamyka smog nad miastem.
quente|~|pl|kwękać|Kwęka, bo herbata za gorąca.
fresco|=|en|fresh|
guarda-chuva|+|pt|guarda + chuva|strażnik od deszczu („chuva”)
cabeça|~|pl|kapeć|Kapeć ląduje na głowie.
braço|=|pl|bransoleta|nosi się ją na ręce
mão|=|pl|manualny|ręczny
pé|=|pl|pedał|naciska się go stopą
olho|=|pl|okulista|lekarz od oczu
boca|~|pl|boczek|Boczek wpada prosto do ust.
nariz|=|pl|nos|
ouvido|=|pl|audio|
costas|~|pl|kostka|Ktoś wrzuca kostkę lodu za plecy.
costas|!|en|cost|„costas” to plecy
barriga|~|pl|bariera|Brzuch jak bariera: nie przejdziesz.
dente|=|pl|dentysta|
dor|~|pl|dorsz|Dorsz z bólem zęba.
doente|+|pt|dor|„dor” to ból: kogoś boli, więc jest chory
febre|=|en|fever|
constipação|!|en|constipation|to przeziębienie, a nie zaparcie
receita|=|pl|recepta|
comprimido|=|pl|komprymować|ściskać: proszek sprasowany w tabletkę
consulta|=|pl|konsultacja|
urgências|=|en|urgent|
sentir-se|=|pl|sentyment|uczucie
ser|!|pl|ser|„ser” to być, a ser to „queijo”
ser|=|pl|esencja|istota tego, kim się jest
estar|=|en|state|stan, w jakim się jest
ter|~|pl|teraz|Mam to teraz!
fazer|~|pl|faza|Każdą pracę robi się fazami.
poder|=|en|power|móc
querer|=|en|query|zapytanie: czego chcesz?
saber|~|pl|szabla|Mistrz szabli umie wszystko.
saber|=|en|savant|ktoś, kto dużo wie
ver|=|pl|wizja|
dizer|=|pl|dykcja|sposób mówienia
dar|=|pl|dar|
ficar|~|pl|fikus|Fikus zostaje w domu, kiedy wyjeżdżasz.
gostar|=|pl|gust|coś jest w moim guście
precisar|!|pl|precyzja|„precisar” to potrzebować
morar|~|pl|mur|Mieszkam za wysokim murem.
falar|~|pl|fala|Mówi i mówi, słowa płyną falą.
perceber|=|en|perceive|pojmować
andar|~|pl|andrus|Andrus chodzi po mieście z rękami w kieszeniach.
aprender|=|en|apprentice|uczeń w zawodzie
esperar|=|pl|esperanto|„ten, kto ma nadzieję”
abrir|=|pl|apertura|otwór w obiektywie
de|=|pl|de|jak w nazwiskach „de la”
em|=|en|in|
por|~|pl|por|Oddam tę marchewkę za pora.
com|=|pl|kompan|ktoś, kto jest z tobą
com|!|en|come|„com” to z (kimś)
sem|!|pl|sam|„sem” to bez; sam to „sozinho”
entre|=|pl|antrakt|przerwa między aktami
sobre|=|pl|sur-|jak „surrealizm”: ponad, o
até|~|pl|a tę|A tę drogę przejdziemy aż do końca.
mas|!|pl|masz|„mas” to ale
mas|~|pl|masło|Chleb jest, ale masła brak.
ou|=|en|or|
porque|+|pt|por + que|dosłownie „przez co”
quando|=|en|when|
muito|=|pl|multi-|
pouco|~|pl|półka|Na półce mało zostało.
mais|=|pl|magister|dosłownie ten, który umie więcej
menos|=|pl|minus|
já|!|pl|ja|„já” to już, ja to „eu”
só|=|pl|solo|sam jeden
sempre|=|pl|semper|znane z „semper fidelis”: zawsze wierny
nunca|~|pl|nuncjusz|Nuncjusz nigdy się nie śmieje.
depressa|=|en|press|ktoś cię pogania
depressa|!|pl|depresja|„depressa” to szybko
cedo|~|pl|cedr|Cedr budzi się wcześnie, przed innymi drzewami.
tarde|=|en|tardy|spóźniony
quase|=|pl|quasi|
claro|=|pl|klarowny|
afinal|=|pl|finał|
café|=|pl|kafejka|
bica|~|pl|byk|Po espresso mam siłę byka.
galão|!|pl|galon|to kawa z mlekiem, a nie miara
meia de leite|+|pt|meia + leite|pół („meia”) na pół z mlekiem („leite”)
torrada|=|en|toast|
sandes|=|en|sandwich|
sumo|!|pl|sumo|„sumo” to sok
sumo|~|pl|sumo|Zawodnik sumo pije sok z pomarańczy.
chá|=|pl|czaj|
bolo|~|pl|boleć|Od nadmiaru ciasta boli brzuch.
leite|=|pl|latte|kawa z mlekiem
açúcar|=|pl|cukier|
esplanada|=|pl|esplanada|otwarty plac
telemóvel|+|pt|tele + móvel|telefon, który się rusza; po angielsku „mobile”
computador|=|pl|komputer|
ecrã|=|pl|ekran|
rato|=|en|rat|szczur
teclado|~|pl|Tekla|Tekla stuka w klawiaturę.
palavra-passe|+|pt|palavra + passe|słowo, które przepuszcza; jak angielskie „password”
ligar|=|pl|liga|połączenie drużyn
desligar|+|pt|des + ligar|odwrotność „ligar”
mensagem|=|en|message|
correio eletrónico|=|pl|kurier elektroniczny|
carregar|=|pl|cargo|ładunek
aplicação|=|pl|aplikacja|
viagem|=|en|voyage|
viajar|=|pl|wojaż|
hotel|=|pl|hotel|
reserva|=|pl|rezerwacja|
quarto duplo|=|en|double|
receção|=|pl|recepcja|
passaporte|=|pl|paszport|
mala|!|pl|mała|„mala” to walizka, nawet duża
mala|~|pl|mała|Mała Ala wlecze wielką walizkę.
bagagem|=|pl|bagaż|
toalha|=|en|towel|
toalha|!|pl|toaleta|„toalha” to ręcznik
praia|~|pl|pranie|Pranie suszy się na plaży.
piscina|~|pl|pisk|Dzieci piszczą w basenie.
mapa|=|pl|mapa|
miradouro|=|pl|miraż|coś, na co się patrzy
alojamento|=|en|lodging|
partida|=|en|depart|
partida|!|pl|partia|„partida” to odjazd
combinado|=|pl|kombinować|układać razem
igualmente|=|en|equally|
exato|=|en|exact|
calma|=|en|calm|
pronto|=|en|prompt|od ręki
logo|!|pl|logo|„logo” to zaraz
coitado|~|pl|kojot|Biedak! Wyje samotnie jak kojot.
olha|~|pl|Olga|Olga, słuchaj!
camisa|~|pl|kamizelka|Pod kamizelką jest koszula.
camisola|!|pl|koszula|„camisola” to sweter; koszula to „camisa”
t-shirt|=|en|T-shirt|
calças|=|pl|kalesony|
calções|=|pl|kalesony|krótsze i na lato
vestido|=|en|vest|od ubierania się
casaco|=|en|cassock|dawny długi płaszcz
fato|~|pl|fatalnie|Fatalnie skrojony garnitur.
sapatos|~|pl|sapać|Sapię, wciągając ciasne buty.
ténis|=|pl|tenisówki|
meias|+|pt|meia|„meia” to pół: sięgają do pół nogi
cinto|=|en|cinch|ściągać pasem
chapéu|=|pl|czapka|
cachecol|=|en|collar|„col” to szyja: coś na szyję
luvas|=|en|gloves|
óculos|=|pl|okulary|
relógio|=|en|horology|nauka o zegarach
carteira|=|pl|karta|miejsce na karty
bolso|=|en|purse|sakiewka
vestir|=|en|vest|
fruta|=|en|fruit|
maçã|~|pl|macać|Na targu nie wolno macać jabłek.
laranja|=|en|orange|
limão|=|en|lemon|
banana|=|pl|banan|
uva|~|pl|uwaga|Uwaga, winogrona fermentują!
melancia|=|en|melon|
ananás|=|pl|ananas|
tomate|=|en|tomato|
cebola|=|pl|cebula|
cenoura|~|pl|cenowy|Cenowy przebój tygodnia: marchewka.
pimento|=|en|pimento|nazwa czerwonej papryki
pimento|!|pt|pimenta|„pimento” to papryka, a „pimenta” to pieprz
couve|=|en|cauliflower|kuzyn kapusty
feijão|~|pl|fajans|Fasola w fajansowej misce.
pepino|~|pl|pępek|Plasterek ogórka na pępku.
azeitona|+|pt|azeite|z niej robi się „azeite”, oliwę
sal|=|pl|sól|
manteiga|~|pl|mantyka|Mantyka: marudzi, że masło za twarde.
ovo|=|pl|owalny|o kształcie jajka
farinha|~|pl|faryna|Ktoś pomylił farynę, brązowy cukier, z mąką.
sopa|=|en|soup|
salada|=|pl|sałatka|
salada|!|pl|sałata|„salada” to sałatka, sałata to „alface”
porco|=|en|pork|
gelado|=|pl|żelatyna|ten sam rdzeń: zastygać
panela|=|en|pan|patelnia, tu garnek
panela|!|pl|panel|„panela” to garnek
frigideira|=|en|fry|smażyć
cozinhar|=|en|cook|
cortar|~|pl|kort|Sędzia kroi ciasto na środku kortu.
provar|=|pl|próbować|
doce|=|pl|dolce vita|słodkie życie
salgado|+|pt|sal|„sal” to sól
picante|=|pl|pikantny|
parede|~|pl|parada|Parada wchodzi prosto w ścianę.
escadas|=|pl|eskalacja|stopień po stopniu
jardim|=|en|garden|
armário|=|en|armoire|ozdobna szafa
espelho|=|pl|spekulacja|od „patrzeć”
tapete|!|pl|tapeta|„tapete” leży na podłodze: dywan
candeeiro|=|en|candle|świeczka
cobertor|=|en|cover|coś do przykrycia
sabonete|=|en|soap|
limpar|=|en|limpid|przejrzysty, czysty
limpo|=|en|limpid|przejrzysty, czysty
lavar|=|en|lavatory|miejsce do mycia
arranjar|=|pl|aranżować|
arrumar|~|pl|rumor|Rumor w domu: ktoś porządkuje szafę.
simpático|=|pl|sympatyczny|
inteligente|=|pl|inteligentny|
divertido|=|en|diverting|zabawny
aborrecido|=|en|abhor|nie cierpieć czegoś
calmo|=|en|calm|
nervoso|=|pl|nerwowy|
tímido|=|en|timid|
trabalhador|+|pt|trabalho|„trabalho” to praca
educado|=|en|educated|
educado|!|en|educated|„educado” to grzeczny, a nie wykształcony
honesto|=|en|honest|
generoso|=|en|generous|
curioso|=|en|curious|
corajoso|=|en|courageous|
jovem|=|en|juvenile|młodociany
gordo|~|pl|gordyjski|Gruby węzeł gordyjski.
loiro|~|pl|Loara|Blond włosy nad Loarą.
barba|=|en|barber|ten, kto strzyże brody
barba|!|pl|barwa|„barba” to broda
feliz|=|pl|Feliks|imię znaczy „szczęśliwy”
triste|~|pl|Tristan|Tristan jest smutny bez Izoldy.
contente|=|en|content|
preocupado|=|en|preoccupied|zaprzątnięty myślami
surpreendido|=|en|surprised|
apaixonado|=|en|passion|
tranquilo|=|en|tranquil|
alegria|=|pl|allegro|w muzyce: wesoło
alegria|!|pl|alergia|„alegria” to radość, a „alergia” to alergia
sorte|=|pl|sort|los, przydział
sonho|=|pl|somnambulik|chodzi we śnie
rir|~|pl|ryczeć|Śmieje się tak, że aż ryczy.
mar|=|pl|marynarz|
rio|=|en|river|
montanha|=|en|mountain|
floresta|=|en|forest|
flor|=|pl|flora|
folha|=|pl|folia|cienki arkusz
folha|!|pl|folia|„folha” to liść albo kartka
ilha|=|en|isle|
onda|=|pl|ondulacja|fale na włosach
estrela|=|en|star|
lua|=|en|lunar|
cão|=|pl|kanarki|Wyspy Kanaryjskie to „wyspy psów”
gato|=|en|cat|
cavalo|=|pl|kawaleria|
sardinha|=|pl|sardynka|
campo|=|en|camp|obóz w polu
cidade|=|en|city|
semáforo|=|pl|semafor|
passadeira|+|pt|passar|„passar” to przechodzić
rotunda|=|pl|rotunda|okrągła budowla
banco|=|pl|bank|
correios|=|pl|kurier|
biblioteca|=|pl|biblioteka|
escola|=|en|school|
museu|=|pl|muzeum|
polícia|=|pl|policja|
bombeiros|=|pl|pompa|pompują wodę
bombeiros|!|pl|bombowiec|to strażacy, a nie nic wybuchowego
padaria|+|pt|pão|„pão” to chleb
fila|=|en|file|rząd
documento|=|pl|dokument|
assinatura|=|en|signature|
formulário|=|pl|formularz|
morada|+|pt|morar|„morar” to mieszkać
dedo|~|pl|dedykacja|Dedykacja napisana palcem na piasku.
garganta|=|en|gargle|płukać gardło
cara|!|pl|kara|„cara” to twarz
pele|=|en|peel|skórka
coração|=|pl|kardiolog|lekarz od serca
estômago|=|en|stomach|
xarope|=|pl|syrop|
alergia|=|pl|alergia|
gravidez|=|pl|grawitacja|ciężar
hospital|=|en|hospital|
dentista|=|pl|dentysta|
grave|=|pl|grawitacja|coś, co waży
penso|!|pl|pensja|„penso” to plaster; pensja to „ordenado”
saudável|=|pl|salutować|dosłownie: życzyć zdrowia
respirar|=|pl|respirator|
melhorar|=|pl|melioracja|ulepszanie gruntu
projeto|=|pl|projekt|
equipa|=|pl|ekipa|
cliente|=|pl|klient|
contrato|=|pl|kontrakt|
relatório|=|pl|relacja|
erro|=|en|error|
fatura|=|pl|faktura|
portátil|=|en|portable|
impressora|=|en|press|wyciska druk
férias|=|pl|ferie|
feriado|=|pl|ferie|ale tylko jeden dzień
experiência|=|en|experience|
secretária|=|pl|sekretarka|i jej biurko
assinar|=|en|sign|
responder|=|en|respond|
urgente|=|en|urgent|
ocupado|=|en|occupied|
dormir|=|pl|dormitorium|sala do spania
entrar|=|en|enter|
sair|~|pl|safari|Wychodzę z domu prosto na safari.
voltar|=|pl|wolta|nagły zwrot
começar|=|en|commence|
usar|=|en|use|
procurar|!|pl|prokurator|„procurar” to szukać
procurar|~|pl|prokurator|Prokurator szuka dowodów.
encontrar|=|en|encounter|
perder|~|pl|perła|Gubię perłę z kolczyka.
ajudar|=|pl|adiutant|pomocnik dowódcy
mostrar|=|en|demonstrate|
conduzir|=|pl|konduktor|dawniej: prowadzący
correr|=|pl|kurier|biegnie z przesyłką
subir|~|pl|sobie|Wchodzę sobie powoli na górę.
descer|=|en|descend|
levantar-se|=|pl|lewitacja|unoszenie się
pensar|=|en|pensive|zamyślony
acreditar|=|pl|kredyt|daje się go na wiarę
conhecer|=|pl|koneser|ktoś, kto się zna
explicar|=|en|explain|
contar|=|en|count|
ler|=|pl|lektura|
escrever|=|en|scribe|pisarz
estudar|=|pl|studiować|
decidir|=|en|decide|
tentar|=|en|attempt|
ouvir|=|pl|audio|
mudar|=|pl|mutacja|zmiana
prometer|=|en|promise|
convidar|=|en|invite|
mentir|~|pl|mętny|Mętnie się tłumaczy, bo kłamie.
livro|=|en|library|miejsce z książkami
jornal|=|en|journal|
filme|=|pl|film|
música|=|pl|muzyka|
cinema|=|en|cinema|
teatro|=|pl|teatr|
concerto|=|pl|koncert|
festa|=|en|festival|
jogo|~|pl|joga|Zamiast jogi: mecz.
jogo|!|pl|joga|„jogo” to gra albo mecz
futebol|=|pl|futbol|
bola|=|en|ball|
ginásio|=|en|gym|
ginásio|!|pl|gimnazjum|„ginásio” to siłownia
fotografia|=|pl|fotografia|
pintura|=|en|paint|
guitarra|=|pl|gitara|
passatempo|=|en|pastime|
tocar|=|en|touch|
dançar|=|en|dance|
cantar|=|pl|kantor|śpiewa w kościele
corrida|!|pl|korrida|„corrida” to bieg
passear|=|pl|pasaż|przechadzka
geralmente|=|en|generally|
raramente|=|en|rarely|
normalmente|=|pl|normalnie|
finalmente|=|en|finally|
felizmente|+|pt|feliz + mente|„feliz” szczęśliwy, „-mente” jak polskie „-ie”
infelizmente|+|pt|in + felizmente|„in-” jak polskie „nie-”
provavelmente|=|en|probably|
realmente|=|en|really|
primeiro|=|pl|premiera|pierwszy pokaz
depois|~|pl|depozyt|Depozyt oddam potem.
antes|=|pl|antyk|coś z dawna
juntos|=|pl|junta|rządzą razem
contra|=|pl|kontra|
durante|=|en|during|
segundo|!|pl|sekunda|jako przyimek „segundo” to według
entretanto|+|pt|entre + tanto|między („entre”) jednym a drugim
`;

export type LinkKind = 'similar' | 'keyword' | 'parts' | 'trap';
export interface WordLink {
  kind: LinkKind;
  lang: 'pl' | 'en' | 'pt';
  word: string;
  note: string | null;
}

const KINDS: Record<string, LinkKind> = { '=': 'similar', '~': 'keyword', '+': 'parts', '!': 'trap' };

const byWord = new Map<string, { meaning: string | null; link: WordLink }[]>();
for (const line of LINKS_TEXT.trim().split('\n')) {
  const [key, kind, lang, word, note] = line.split('|');
  const [pt, meaning] = key.split('#');
  const entry = { meaning: meaning ?? null, link: { kind: KINDS[kind], lang: lang as WordLink['lang'], word, note: note || null } };
  const list = byWord.get(pt);
  if (list) list.push(entry);
  else byWord.set(pt, [entry]);
}

/** Skojarzenia dla pozycji słownika; pusta lista, gdy żadnego dobrego nie ma. */
export function linksFor(item: { pt: string; pl: string; type: string }): WordLink[] {
  if (item.type !== 'word') return [];
  return (byWord.get(item.pt) ?? []).filter((e) => e.meaning === null || item.pl.startsWith(e.meaning)).map((e) => e.link);
}

export const linkKeys = () => [...byWord.keys()];
