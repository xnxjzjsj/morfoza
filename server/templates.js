// Gotowe plany i diety na start: [nazwa, opis, treść]. Ćwiczenia i produkty podane po nazwie z library.js.
import { EXERCISES, PRODUCTS } from './library.js'
import { MEALS } from './mealbook.js'
import { scaleItems } from './validate.js'

const foods = new Map(PRODUCTS.map((x) => [x[0], x])), moves = new Set(EXERCISES.map((x) => x[0]))
const item = (name, sets, reps, rest = 90, rir = '2', note = '', ss = false) => { if (!moves.has(name)) throw new Error(`Brak ćwiczenia: ${name}`); return { name, sets, reps, rir, rest, note, ...(ss && { ss }) } }
const ring = (t, n, ...a) => ({ ...item(...a), ss: true, timed: { t, n } }) // początek obwodu na czas
const pair = (...a) => ({ ...item(...a), ss: true }) // superseria z następnym
const food = (name, grams) => { const [, kcal, p, f, c] = foods.get(name) || (() => { throw new Error(`Brak produktu: ${name}`) })(); return { name, grams, kcal, p, f, c } }
const PROGRESS = 'Zanim dołożysz ciężar, zrób górny zakres powtórzeń we wszystkich seriach.'

export const PLANS = [
  ['FBW 3× w tygodniu', 'Całe ciało na każdym treningu, siłownia, 3 dni', { note: PROGRESS, days: [
    { name: 'Trening A', items: [item('Przysiad ze sztangą', 4, '6-8', 150, '2', 'Pierwsze dwie serie traktuj technicznie.'), item('Wyciskanie sztangi leżąc', 4, '6-8', 150), item('Wiosłowanie hantlem', 3, '10-12'), item('Wznosy bokiem', 3, '12-15', 60, '1'), item('Plank', 3, '45', 60, '')] },
    { name: 'Trening B', items: [item('Martwy ciąg rumuński', 4, '8-10', 120), item('Ściąganie drążka do klatki', 4, '8-10'), item('Wyciskanie hantli siedząc', 3, '8-10'), item('Uginanie nóg leżąc', 3, '10-12', 75), item('Face pull', 3, '15', 60)] },
    { name: 'Trening C', items: [item('Hip thrust', 4, '8-10', 120), item('Przysiad bułgarski', 3, '10', 90), item('Wyciskanie hantli na skosie', 3, '8-10'), item('Wiosłowanie na wyciągu siedząc', 3, '10-12'), item('Dead bug', 3, '10', 45, '')] },
  ] }],
  ['Start na siłowni', 'Pierwsze tygodnie, proste ćwiczenia, 2 dni', { note: '', days: [
    { name: 'Całe ciało 1', items: [item('Przysiad goblet', 3, '10-12'), item('Pompki', 3, '8-12'), item('Wiosłowanie na wyciągu siedząc', 3, '12'), item('Dead bug', 3, '10', 45)] },
    { name: 'Całe ciało 2', items: [item('Hip thrust', 3, '12'), item('Ściąganie drążka do klatki', 3, '12'), item('Wykrok chodzony', 3, '10'), item('Bieżnia, marsz pod górę', 1, '15', 0, '')] },
  ] }],
  ['Góra / dół 4× w tygodniu', 'Dwa treningi góry i dwa dołu, siłownia, 4 dni', { note: PROGRESS, days: [
    { name: 'Góra 1', items: [item('Wyciskanie sztangi leżąc', 4, '5-7', 150), item('Wiosłowanie sztangą', 4, '6-8', 120), item('Wyciskanie hantli siedząc', 3, '8-10'), item('Ściąganie drążka do klatki', 3, '8-10'), pair('Uginanie ramion ze sztangą', 3, '10-12', 60), item('Prostowanie ramion na wyciągu', 3, '10-12', 60)] },
    { name: 'Dół 1', items: [item('Przysiad ze sztangą', 4, '5-7', 180), item('Martwy ciąg rumuński', 3, '8-10', 120), item('Wypychanie na suwnicy', 3, '10-12'), item('Uginanie nóg leżąc', 3, '10-12', 75), item('Wspięcia na palce', 4, '10-15', 60)] },
    { name: 'Góra 2', items: [item('Wyciskanie hantli na skosie', 4, '8-10', 120), item('Podciąganie nachwytem', 4, '6-10', 120), item('Rozpiętki na wyciągu', 3, '12-15', 60), item('Wiosłowanie na wyciągu siedząc', 3, '10-12'), pair('Wznosy bokiem', 3, '12-15', 60, '1'), item('Face pull', 3, '15', 60)] },
    { name: 'Dół 2', items: [item('Hip thrust', 4, '8-10', 120), item('Przysiad bułgarski', 3, '8-10', 90), item('Prostowanie nóg na maszynie', 3, '12-15', 60, '1'), item('Uginanie nóg siedząc', 3, '12-15', 60, '1'), item('Unoszenie nóg w zwisie', 3, '10-12', 60, '')] },
  ] }],
  ['Push / pull / nogi', 'Podział na trzy dni, dla 3 lub 6 treningów w tygodniu', { note: PROGRESS, days: [
    { name: 'Push', items: [item('Wyciskanie sztangi leżąc', 4, '6-8', 150), item('Wyciskanie hantli na skosie', 3, '8-10', 120), item('Wyciskanie hantli siedząc', 3, '8-10'), item('Wznosy bokiem', 4, '12-15', 60, '1'), item('Prostowanie ramion na wyciągu', 3, '10-12', 60, '1')] },
    { name: 'Pull', items: [item('Podciąganie nachwytem', 4, '6-10', 120), item('Wiosłowanie hantlem', 3, '8-10'), item('Ściąganie prostymi ramionami', 3, '12-15', 60), item('Odwrotne rozpiętki', 3, '12-15', 60, '1'), item('Uginanie ramion z hantlami', 3, '10-12', 60, '1')] },
    { name: 'Nogi', items: [item('Przysiad ze sztangą', 4, '6-8', 180), item('Martwy ciąg rumuński', 3, '8-10', 120), item('Wykrok chodzony', 3, '10', 90), item('Uginanie nóg leżąc', 3, '10-12', 60), item('Wspięcia na palce', 4, '12-15', 60)] },
  ] }],
  ['Pośladki i nogi 3×', 'Nacisk na pośladki, siłownia, 3 dni', { note: PROGRESS, days: [
    { name: 'Pośladki 1', items: [item('Hip thrust', 4, '6-8', 150), item('Przysiad bułgarski', 3, '8-10', 90), item('Wznosy tułowia na ławce rzymskiej', 3, '12-15', 75), item('Odwodzenie nóg na maszynie', 3, '15-20', 60, '1')] },
    { name: 'Góra ciała', items: [item('Ściąganie drążka do klatki', 4, '8-10'), item('Wyciskanie hantli na skosie', 3, '8-12'), item('Wiosłowanie na wyciągu siedząc', 3, '10-12'), item('Wznosy bokiem', 3, '12-15', 60, '1'), item('Dead bug', 3, '10', 45, '')] },
    { name: 'Pośladki 2', items: [item('Martwy ciąg rumuński', 4, '8-10', 120), item('Wypychanie na suwnicy', 3, '10-12', 120, '2', 'Stopy wysoko na platformie.'), item('Wejście na skrzynię', 3, '10', 90), item('Odwodzenie nogi na wyciągu', 3, '12-15', 60, '1')] },
  ] }],
  ['Dom bez sprzętu', 'Masa własnego ciała, 3 dni po około 30 minut', { note: 'Gdy zrobisz górny zakres powtórzeń, zwolnij opuszczanie do 3 sekund.', days: [
    { name: 'Trening 1', items: [item('Przysiad z ciężarem ciała', 4, '15-20', 60), item('Pompki', 4, '6-12', 75), item('Mostek biodrowy', 3, '15-20', 60), item('Plank', 3, '30-45', 45, '')] },
    { name: 'Trening 2', items: [item('Krzesełko przy ścianie', 3, '30-45', 60, ''), item('Pompki w podporze tyłem', 3, '8-12', 60), item('Superman', 3, '12-15', 45), item('Bird dog', 3, '10', 45, ''), item('Pajacyki', 3, '40', 45, '')] },
    { name: 'Trening 3', items: [item('Wspięcia na palce jednonóż', 3, '12-15', 45), item('Pompki na podwyższeniu', 4, '10-15', 60), item('Przysiad z ciężarem ciała', 4, '15-20', 60), item('Rowerek', 3, '15-20', 45, ''), item('Wspinaczka górska', 3, '30', 45, '')] },
  ] }],
  ['Obwody na czas', 'Masa własnego ciała, 3 dni po około 25 minut', { note: 'Tempo ma pozwalać na poprawną technikę do końca. Zapisany wynik spróbuj następnym razem poprawić.', days: [
    { name: 'Jak najwięcej rund', items: [ring('amrap', 15, 'Burpees', 1, '5', 0, ''), pair('Pompki', 1, '10', 0, ''), item('Wspinaczka górska', 1, '20', 0, '')] },
    { name: 'Co minutę', items: [ring('emom', 12, 'Wykrok w tył', 1, '12', 0, ''), pair('Pompki', 1, '8', 0, ''), item('Plank', 1, '30', 0, '')] },
    { name: 'Na czas', items: [ring('time', 5, 'Pajacyki', 1, '30', 0, ''), pair('Pompki', 1, '10', 0, ''), item('Mostek biodrowy', 1, '15', 0, '')] },
  ] }],
  ['Dom z hantlami', 'Para hantli i guma, 3 dni', { note: PROGRESS, days: [
    { name: 'Trening A', items: [item('Przysiad goblet', 4, '10-12'), item('Wyciskanie hantli leżąc', 4, '8-12'), item('Wiosłowanie hantlem', 4, '10-12'), item('Wznosy bokiem', 3, '12-15', 60, '1'), item('Plank bokiem', 3, '30', 45, '')] },
    { name: 'Trening B', items: [item('Rumuński martwy ciąg z hantlami', 4, '10-12'), item('Wyciskanie hantli siedząc', 3, '8-12'), item('Podciąganie z gumą', 3, '8-12'), pair('Uginanie młotkowe', 3, '10-12', 60), item('Prostowanie ramion nad głową', 3, '10-12', 60)] },
    { name: 'Trening C', items: [item('Wykrok w tył', 4, '10', 90), item('Pompki', 3, '8-15', 75), item('Odwrotne rozpiętki', 3, '12-15', 60), item('Chód z gumą w bok', 3, '15', 45), item('Dead bug', 3, '10', 45, '')] },
  ] }],
]
// Jadłospis z książki posiłków: [pora, kcal, danie, inne dania do wyboru]; każda wersja ma tyle samo kalorii
const dishes = new Map(MEALS.map((x) => [x.name, x])), sumOf = (items, k) => items.reduce((s, i) => s + i[k] * i.grams / 100, 0)
const menu = (name, about, kcal, note, parts) => {
  const meals = parts.flatMap(([label, part, ...names]) => names.map((n, i) => { const x = dishes.get(n); if (!x) throw new Error(`Brak posiłku: ${n}`); return { name: i ? n : `${label}: ${n}`, recipe: x.recipe, ...(i && { alt: true }), items: scaleItems(x.items, part / sumOf(x.items, 'kcal')) } }))
  const first = meals.filter((x) => !x.alt).flatMap((x) => x.items), near = (k) => Math.round(sumOf(first, k) / 5) * 5
  return [name, about, { note, target: { kcal, p: near('p'), f: near('f'), c: near('c') }, meals }]
}
export const DIETS = [
  ['Redukcja 1800 kcal', 'Cztery posiłki, dużo białka i warzyw', { note: 'Warzywa możesz zamieniać dowolnie. Woda: minimum 2 litry dziennie.', target: { kcal: 1800, p: 130, f: 55, c: 195 }, meals: [
    { name: 'Śniadanie', recipe: 'Płatki ugotuj na wodzie, wymieszaj ze skyrem, dodaj borówki i masło orzechowe.', items: [food('Płatki owsiane', 60), food('Skyr naturalny', 200), food('Borówki', 100), food('Masło orzechowe', 15)] },
    { name: 'Obiad', recipe: 'Kurczaka usmaż na oliwie, podaj z ryżem i warzywami.', items: [food('Pierś z kurczaka, surowa', 180), food('Ryż basmati, suchy', 70), food('Mieszanka warzyw mrożonych', 250), food('Oliwa z oliwek', 10)] },
    { name: 'Podwieczorek', recipe: '', items: [food('Banan', 120), food('Migdały', 20)] },
    { name: 'Kolacja', recipe: 'Kanapki z twarogiem i warzywami.', items: [food('Chleb żytni razowy', 100), food('Twaróg półtłusty', 125), food('Pomidor', 150), food('Awokado', 50)] },
  ] }],
  ['Zbilansowana 2200 kcal', 'Utrzymanie wagi, cztery posiłki', { note: '', target: { kcal: 2200, p: 140, f: 65, c: 265 }, meals: [
    { name: 'Śniadanie', recipe: 'Jajecznica na maśle, do tego pieczywo i warzywa.', items: [food('Jajko', 180), food('Masło', 5), food('Chleb pełnoziarnisty', 90), food('Pomidor', 150)] },
    { name: 'Drugie śniadanie', recipe: '', items: [food('Jogurt naturalny 2%', 200), food('Musli bez cukru', 50), food('Jabłko', 150)] },
    { name: 'Obiad', recipe: 'Indyka podsmaż na oliwie z cukinią i papryką, dodaj passatę i duś 10 minut. Podaj z makaronem.', items: [food('Indyk, filet', 180), food('Makaron pełnoziarnisty, suchy', 90), food('Passata pomidorowa', 150), food('Cukinia', 150), food('Papryka czerwona', 100), food('Oliwa z oliwek', 12)] },
    { name: 'Kolacja', recipe: 'Upiecz łososia z ziemniakami w 200°C przez około 25 minut.', items: [food('Łosoś', 110), food('Ziemniaki', 300), food('Brokuł', 200)] },
  ] }],
  ['Masa 3000 kcal', 'Nadwyżka kalorii, pięć posiłków', { note: '', target: { kcal: 3000, p: 180, f: 80, c: 390 }, meals: [
    { name: 'Śniadanie', recipe: 'Płatki ugotuj na mleku, dodaj banana i masło orzechowe.', items: [food('Płatki owsiane', 100), food('Mleko 2%', 300), food('Banan', 120), food('Masło orzechowe', 20)] },
    { name: 'Drugie śniadanie', recipe: '', items: [food('Bułka grahamka', 120), food('Szynka z indyka', 70), food('Mozzarella', 50), food('Papryka czerwona', 100)] },
    { name: 'Obiad', recipe: 'Wołowinę usmaż, dodaj warzywa i podaj z ryżem.', items: [food('Wołowina mielona 5%', 180), food('Ryż biały, suchy', 120), food('Mieszanka warzyw mrożonych', 200), food('Oliwa z oliwek', 12)] },
    { name: 'Po treningu', recipe: '', items: [food('Skyr naturalny', 200), food('Miód', 20), food('Winogrona', 150)] },
    { name: 'Kolacja', recipe: 'Tortillę wypełnij kurczakiem, warzywami i jogurtem.', items: [food('Tortilla pszenna', 120), food('Pierś z kurczaka, surowa', 130), food('Jogurt grecki', 50), food('Ogórek', 100), food('Awokado', 60)] },
  ] }],
  ['Wegetariańska 2000 kcal', 'Bez mięsa i ryb, cztery posiłki', { note: '', target: { kcal: 2000, p: 125, f: 70, c: 218 }, meals: [
    { name: 'Śniadanie', recipe: 'Owsianka ze skyrem, malinami i orzechami.', items: [food('Płatki owsiane', 60), food('Skyr naturalny', 200), food('Maliny', 150), food('Orzechy włoskie', 15)] },
    { name: 'Drugie śniadanie', recipe: '', items: [food('Serek wiejski', 200), food('Chleb żytni razowy', 80), food('Rzodkiewka', 80)] },
    { name: 'Obiad', recipe: 'Soczewicę ugotuj z pomidorami i szpinakiem, dopraw curry. Podaj z ryżem.', items: [food('Soczewica czerwona, sucha', 80), food('Ryż basmati, suchy', 60), food('Pomidory krojone, puszka', 200), food('Szpinak', 100), food('Oliwa z oliwek', 12)] },
    { name: 'Kolacja', recipe: 'Tofu podsmaż z brokułem i papryką, na końcu dodaj sos sojowy i sezam.', items: [food('Tofu naturalne', 180), food('Brokuł', 200), food('Papryka czerwona', 100), food('Sos sojowy', 15), food('Sezam', 10), food('Oliwa z oliwek', 8)] },
  ] }],
  menu('Redukcja 1500 kcal z wyborem', 'Cztery posiłki, każdy w trzech wersjach', 1500, 'Codziennie wybierasz dowolną wersję każdego posiłku. Woda: minimum 2 litry dziennie.', [
    ['Śniadanie', 380, 'Skyr z musli, truskawkami i orzechami', 'Kanapki z twarogiem i rzodkiewką', 'Nocna owsianka ze skyrem i malinami'],
    ['Obiad', 520, 'Kurczak z ryżem i brokułem', 'Dorsz w pomidorach z ryżem', 'Gulasz z indyka z kaszą gryczaną'],
    ['Przekąska', 200, 'Skyr z borówkami', 'Jabłko z masłem orzechowym', 'Kanapka z szynką i warzywami'],
    ['Kolacja', 400, 'Sałatka z tuńczykiem, jajkiem i fasolą', 'Twarożek z warzywami i pieczywem', 'Kanapki z kurczakiem i awokado']]),
  menu('Redukcja 1800 kcal z wyborem', 'Cztery posiłki, każdy w trzech wersjach', 1800, 'Codziennie wybierasz dowolną wersję każdego posiłku. Woda: minimum 2 litry dziennie.', [
    ['Śniadanie', 450, 'Omlet z warzywami i mozzarellą', 'Nocna owsianka ze skyrem i malinami', 'Kanapki z łososiem wędzonym'],
    ['Obiad', 600, 'Kurczak po grecku z kaszą bulgur', 'Chili con carne', 'Łosoś pieczony z ziemniakami i szparagami'],
    ['Przekąska', 270, 'Serek wiejski z pomidorem', 'Jogurt grecki z miodem i orzechami', 'Koktajl bananowo-truskawkowy'],
    ['Kolacja', 480, 'Wrap z kurczakiem i warzywami', 'Zapiekane pieczarki z serem', 'Pstrąg z warzywami z blachy']]),
  menu('Trzy posiłki 1800 kcal', 'Dla zabieganych: trzy większe posiłki dziennie', 1800, '', [
    ['Śniadanie', 550, 'Jajecznica ze szpinakiem i fetą', 'Koktajl śniadaniowy z płatkami', 'Tortilla śniadaniowa z jajkiem'],
    ['Obiad', 700, 'Spaghetti z indykiem po bolońsku', 'Burrito bowl z kurczakiem', 'Schab duszony z ziemniakami i kapustą'],
    ['Kolacja', 550, 'Cukinia faszerowana indykiem', 'Sałatka grecka z kurczakiem', 'Krem z brokułów z jajkiem']]),
  menu('Ryby i warzywa 1900 kcal', 'Bez mięsa, ryba lub owoce morza na obiad', 1900, '', [
    ['Śniadanie', 480, 'Szakszuka', 'Kanapki z pastą z makreli', 'Owsianka jabłko z cynamonem'],
    ['Obiad', 620, 'Łosoś z kuskusem i warzywami', 'Makaron z krewetkami i czosnkiem', 'Mintaj w płatkach owsianych'],
    ['Przekąska', 300, 'Sałatka owocowa z jogurtem', 'Warzywa z hummusem', 'Wafle ryżowe z twarożkiem i owocami'],
    ['Kolacja', 500, 'Sałatka z tuńczykiem, jajkiem i fasolą', 'Dorsz na parze z kaszą jaglaną', 'Krem pomidorowy z mozzarellą']]),
  menu('Bez nabiału 2000 kcal', 'Cztery posiłki bez mleka i jego przetworów', 2000, 'Przy alergii sprawdzaj etykiety: mleko bywa w pieczywie, wędlinach i gotowych sosach.', [
    ['Śniadanie', 500, 'Jajka na miękko z awokado na toście', 'Tofucznica z pieczywem', 'Kanapki z hummusem i pieczonym indykiem'],
    ['Obiad', 680, 'Kurczak curry z mleczkiem kokosowym', 'Wołowina z brokułem po azjatycku', 'Polędwiczka wieprzowa z kaszą i burakami'],
    ['Przekąska', 300, 'Garść orzechów i owoc', 'Edamame z solą i cytryną', 'Kulki mocy z daktyli'],
    ['Kolacja', 520, 'Kurczak z patelni z warzywami', 'Fasolka po bretońsku z indykiem', 'Pstrąg z warzywami z blachy']]),
  menu('Wegańska 2000 kcal', 'Bez produktów odzwierzęcych', 2000, 'Przy diecie wegańskiej suplementuj witaminę B12. Dawkę ustal z lekarzem lub dietetykiem.', [
    ['Śniadanie', 520, 'Tofucznica z pieczywem', 'Owsianka wegańska z masłem migdałowym', 'Pudding chia z mango'],
    ['Obiad', 650, 'Tofu w sosie orzechowym z ryżem', 'Curry z ciecierzycy i szpinaku', 'Bolognese z soczewicy'],
    ['Przekąska', 300, 'Koktajl wegański z białkiem', 'Jogurt sojowy z musli i jeżynami', 'Edamame z solą i cytryną'],
    ['Kolacja', 530, 'Wrap z tofu i hummusem', 'Stir-fry z tofu i warzywami', 'Sałatka z komosą, awokado i edamame']]),
  menu('Wysokobiałkowa 2200 kcal', 'Pięć posiłków, mięso, ryby i nabiał', 2200, '', [
    ['Śniadanie', 500, 'Omlet na słodko z twarogiem', 'Naleśniki owsiane ze skyrem', 'Muffiny jajeczne z warzywami'],
    ['Drugie śniadanie', 250, 'Skyr z borówkami', 'Kanapka z szynką i warzywami', 'Serek wiejski z pomidorem'],
    ['Obiad', 650, 'Zapiekanka makaronowa z kurczakiem', 'Stek z rostbefu z ziemniakami i sałatą', 'Gnocchi z indykiem i pomidorami'],
    ['Po treningu', 300, 'Koktajl potreningowy czekoladowy', 'Budyń proteinowy', 'Mus jabłkowy z twarogiem'],
    ['Kolacja', 500, 'Sałatka grecka z kurczakiem', 'Łosoś z sałatką z ogórka', 'Cukinia faszerowana indykiem']]),
  menu('Masa 3300 kcal z wyborem', 'Pięć posiłków, każdy w trzech wersjach', 3300, 'Jeśli trudno zjeść całość, część porcji zamień na koktajl.', [
    ['Śniadanie', 750, 'Owsianka z bananem i masłem orzechowym', 'Jajecznica z pomidorami na żytnim chlebie', 'Koktajl śniadaniowy z płatkami'],
    ['Drugie śniadanie', 500, 'Jogurt z granolą i owocami', 'Kanapki z pastą jajeczną', 'Placuszki bananowe'],
    ['Obiad', 900, 'Kurczak teriyaki z makaronem soba', 'Domowy burger z sałatką', 'Makaron z tuńczykiem i oliwkami'],
    ['Po treningu', 450, 'Koktajl potreningowy czekoladowy', 'Wafle ryżowe z twarożkiem i owocami', 'Budyń proteinowy'],
    ['Kolacja', 700, 'Ryż smażony z jajkiem i kurczakiem', 'Frittata z ziemniakami i papryką', 'Sałatka makaronowa z indykiem']]),
]
