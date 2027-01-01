// Co pracuje w ćwiczeniu: główne mięśnie | pomocnicze. Strzałka na początku: druga poza ruchu to koniec wysiłku (np. podciągnięcie),
// bez niej najpierw jest opuszczanie (np. przysiad). Kreska: pozycję się trzyma, bez wdechu i wydechu w rytm.
const LIST = `
Przysiad ze sztangą: quad glute | ham add low
Przysiad goblet: quad glute | add abs
Wykrok chodzony: quad glute | ham calf
Przysiad bułgarski: quad glute | ham add
^Wypychanie na suwnicy: quad glute | add ham
^Prostowanie nóg na maszynie: quad |
^Uginanie nóg leżąc: ham | calf
^Wspięcia na palce: calf |
Przysiad przedni: quad | glute abs low
Hack przysiad: quad | glute add
Przysiad na maszynie Smitha: quad glute | ham
^Wejście na skrzynię: quad glute | ham calf
Wykrok w tył: quad glute | ham
Przysiad z ciężarem ciała: quad glute | add calf
-Krzesełko przy ścianie: quad | glute
^Uginanie nóg siedząc: ham | calf
^Uginanie nóg na piłce: ham | glute calf low
^Przywodzenie nóg na maszynie: add |
Nordic curl: ham | glute low
^Wspięcia na palce siedząc: calf |
^Wspięcia na palce jednonóż: calf |
^Wspięcia na palce na suwnicy: calf |
Martwy ciąg rumuński: glute ham | low lat forearm
^Hip thrust: glute | ham quad
^Odwodzenie nogi na wyciągu: glute | ham
^Martwy ciąg sumo: glute quad | add trap forearm
Martwy ciąg na jednej nodze: glute ham | low obl
Rumuński martwy ciąg z hantlami: glute ham | low forearm
^Hip thrust na maszynie: glute | ham quad
^Mostek biodrowy: glute | ham
^Odwodzenie nóg na maszynie: glute |
^Chód z gumą w bok: glute | quad
^Wymachy kettlebell: glute ham | low delt forearm
^Przeciąganie linki między nogami: glute ham | low
^Wznosy tułowia na ławce rzymskiej: glute ham low |
^Martwy ciąg klasyczny: low glute ham | quad lat trap forearm
^Podciąganie nachwytem: lat | biceps trap forearm
^Ściąganie drążka do klatki: lat | biceps trap
^Wiosłowanie sztangą: lat trap | biceps low delt
^Wiosłowanie hantlem: lat | trap biceps delt
^Wiosłowanie na wyciągu siedząc: lat trap | biceps delt
^Podciąganie podchwytem: lat | biceps forearm
^Podciąganie z gumą: lat | biceps trap
^Podciąganie australijskie: lat trap | biceps delt abs
^Ściąganie drążka chwytem neutralnym: lat | biceps trap
^Ściąganie prostymi ramionami: lat | triceps abs
^Wiosłowanie na maszynie: lat trap | biceps delt
^Wiosłowanie półsztangą: lat trap | biceps low
^Wiosłowanie hantlami na ławce skośnej: lat trap | biceps delt
^Szrugsy z hantlami: trap | forearm
^Superman: low | glute ham
Wyciskanie sztangi leżąc: chest | triceps delt
^Rozpiętki na wyciągu: chest | delt
Wyciskanie hantli na skosie: chest | delt triceps
Pompki: chest | triceps delt abs
Wyciskanie hantli leżąc: chest | triceps delt
Wyciskanie sztangi na skosie: chest | delt triceps
^Wyciskanie na maszynie: chest | triceps delt
^Rozpiętki na maszynie: chest | delt
^Rozpiętki z hantlami: chest | delt
Pompki na podwyższeniu: chest | triceps delt
Pompki z gumą: chest | triceps delt abs
^Wyciskanie żołnierskie: delt | triceps trap abs
^Wyciskanie hantli siedząc: delt | triceps trap
^Wznosy bokiem: delt | trap
^Face pull: delt trap | biceps
^Wyciskanie Arnolda: delt | triceps trap
^Wyciskanie nad głowę na maszynie: delt | triceps
^Wznosy bokiem na wyciągu: delt | trap
^Wznosy przodem: delt | chest
^Odwrotne rozpiętki: delt trap |
^Odwrotne rozpiętki na maszynie: delt trap |
^Podciąganie sztangi do brody: delt trap | biceps forearm
^Rotacja zewnętrzna z gumą: delt |
^Uginanie ramion z hantlami: biceps | forearm
^Uginanie młotkowe: biceps forearm |
^Uginanie ramion ze sztangą: biceps | forearm
^Uginanie na modlitewniku: biceps | forearm
^Uginanie na wyciągu: biceps | forearm
^Uginanie na ławce skośnej: biceps | forearm
^Uginanie ramienia w podporze: biceps | forearm
^Prostowanie ramion na wyciągu: triceps |
Wyciskanie francuskie: triceps |
Pompki na poręczach: triceps | chest delt
Prostowanie ramion nad głową: triceps |
Prostowanie ramion z linką nad głową: triceps |
Wyciskanie wąskim chwytem: triceps | chest delt
Pompki wąskie: triceps | chest delt abs
Pompki w podporze tyłem: triceps | delt chest
-Plank: abs | obl glute delt
^Unoszenie nóg w zwisie: abs | quad forearm
Dead bug: abs | obl quad
-Plank bokiem: obl | abs delt glute
^Brzuszki na wyciągu: abs | obl
^Brzuszki: abs | obl
Rolowanie na kółku: abs | lat obl
^Pallof press: abs obl | delt
^Unoszenie nóg leżąc: abs | quad
Rowerek: abs obl | quad
Wspinaczka górska: abs | quad delt chest
^Bird dog: abs low | glute delt
Bieżnia, marsz pod górę: glute calf | quad ham
^Ergometr wioślarski: quad lat | glute biceps low
Spacer farmera: trap forearm | abs obl calf
Rower stacjonarny: quad glute | ham calf
Orbitrek: quad glute | calf delt
Schody: glute quad | calf
Bieg: quad calf | ham glute
Skakanka: calf | quad delt forearm
Burpees: quad chest | triceps delt abs
Pajacyki: calf delt | quad glute
-Koci grzbiet: low | abs
-Rozciąganie zginaczy biodra: quad | abs
-Mobilizacja odcinka piersiowego: trap | chest
Krążenia bioder: glute obl |
^Wypychanie jednonóż na suwnicy: quad glute | ham add
Wykrok na maszynie Smitha: quad glute | ham
^Wyprost nogi w tył na maszynie: glute | ham
^Wspięcia na palce na maszynie Smitha: calf |
^Podciąganie na maszynie z odciążeniem: lat | biceps trap
^Wiosłowanie jednorącz na wyciągu: lat | trap biceps
^Pullover na maszynie: lat | triceps chest
^Szrugsy na maszynie Smitha: trap | forearm
Wyciskanie na maszynie Smitha leżąc: chest | triceps delt
^Wyciskanie na skosie na maszynie: chest | delt triceps
^Rozpiętki na wyciągu od dołu: chest | delt
^Wznosy bokiem na maszynie: delt | trap
^Wznosy przodem na wyciągu: delt | chest
^Odwrotne rozpiętki na wyciągu: delt trap |
^Uginanie na modlitewniku na maszynie: biceps | forearm
^Uginanie młotkowe z liną: biceps forearm |
^Prostowanie ramion na maszynie: triceps |
Pompki na poręczach z odciążeniem: triceps | chest delt
^Brzuszki na maszynie: abs | obl
^Drwal na wyciągu: obl | abs delt`
const words = (x) => x.trim() ? x.trim().split(' ') : []
export const MUSCLES_OF = Object.fromEntries(LIST.trim().split('\n').map((l) => { const [, sign, name, main, more] = l.match(/^([\^-]?)(.+?): (.*?) ?\|(.*)$/); return [name, { m: [words(main), words(more)], ...(sign === '^' && { up: true }), ...(sign === '-' && { hold: true }) }] }))
