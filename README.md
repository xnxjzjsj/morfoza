# Morfoza

Aplikacja dla trenera online i jego podopiecznych. Zakres funkcji i układ ekranów są inspirowane aplikacją Rezult; kod, nazwa, logo, ikony i grafiki są własne.

**Trener:** ekran główny z listą spraw do załatwienia, treningi i pomiary do Excela, wiadomości głosowe, profile podopiecznych z podziałem na grupy, pakiety spotkań odliczane z kalendarza, spotkania i treningi w Kalendarzu Google lub Apple, odpisywanie na raporty jeden po drugim, wykonane serie na partię w postępach, ostatni wynik podopiecznego w edytorze planu, powtórzenie zamiany ćwiczenia jednym dotknięciem, dni treningów wybierane przez podopiecznego, zestawienie ostatnich 7 dni wszystkich osób, koniec przerwy przy zgaszonym ekranie, wiadomości na kolejne dni w zestawie startowym, rozpisanie kolejnych tygodni planu jednym ruchem, własna strona z formularzem dla nowych osób i lista zgłoszeń, powody do pochwały z gotowymi gratulacjami, sygnał, że ktoś trenuje rzadziej niż zwykle, wolne terminy i zajęcia grupowe z zapisami podopiecznych (limit miejsc, termin rezygnacji), obwody na czas w planie (AMRAP, EMOM, rundy na czas), kalendarz z treningami i przerwami wszystkich podopiecznych, komentarz trenera pod każdym treningiem, historia wszystkich serii ćwiczenia, poranne podsumowanie wczorajszych treningów, wiadomość prosto ze sprawy na pulpicie, pierwsze kroki dla nowego podopiecznego, lewa i prawa strona zapisywane osobno, zdjęcia postępów nałożone na siebie i wyrównane, uwagi trenera przy pojedynczych odpowiedziach raportu, zamienniki ćwiczeń wskazane przez trenera, zgłoszenie bólu przy ćwiczeniu (także na miejscu z trenerem i przy poprawianiu), przerwa zatrzymująca tygodnie planu, cykl miesiączkowy na wykresie wagi (dobrowolnie, podopieczny wybiera, kto go widzi), godziny posiłków, kilka wersji posiłku do wyboru, wklejanie całej listy podopiecznych, zestaw startowy dla nowej osoby (plan, dieta, nawyki, zadania i powitanie naraz), własne pytania w raporcie (skala, liczba, tak/nie, wykres odpowiedzi), kreator planów (z cofaniem zmian, dniami tygodnia, superseriami, tempem powtórzeń, zmianami w kolejnych tygodniach i liczbą serii na partię) i diet z szablonami (także gotowymi, a plan i dietę można wkleić prosto z Excela albo wiadomości, dla wielu osób naraz i z datą startu) i kalkulatorem kalorii, osobny jadłospis na dni treningowe i wolne, suplementy, wydruk postępów (PDF), zapis treningu i pomiarów zrobionych na miejscu, wydruk do PDF, baza 135 ćwiczeń i 187 produktów, materiały (poradniki i linki, podzielone na działy, odsłaniane od wybranego dnia, z listą osób, które przeczytały) dla podopiecznych, zamiana ćwiczenia w wielu planach naraz, wyzwania ze wspólnym celem i tabelą (dołączają tylko chętni, pod wybranym podpisem), raporty z podsumowaniem okresu, odpowiedzią i gotowymi zwrotami, wykresy postępów, nawyki, prywatne notatki, kalendarz, ewidencja płatności (także cyklicznych, z eksportem CSV), własne pytania w raporcie, czat ze zdjęciami i wyszukiwaniem i wiadomość do wielu osób naraz, także zaplanowana na później.

**Animacje ćwiczeń:** każde ze 135 ćwiczeń ze wspólnej bazy ma własną, rysowaną w aplikacji animację z podświetloną partią (`src/figures/moves.js` – pozy, `src/figures/draw.js` – rysowanie). Nie potrzebują internetu ani zewnętrznych plików. Do własnego ćwiczenia trener wybiera podobny ruch z listy.

**Podopieczny (telefon):** zapisy na wolne terminy, proponowanie terminu spotkania, zegar i licznik rund w obwodach na czas, przekładanie ćwiczenia na później w trakcie treningu, stałe karteczki przy ćwiczeniach (np. ustawienie maszyny), własne przepisy liczone na porcje, zdjęcia posiłków zamiast liczenia, treningi dodatkowe do wyboru dla wszystkich, błonnik obok kalorii i makroskładników, wpisanie treningu po fakcie, ankieta startowa, cel treningów na tydzień, trening (z planu albo własny) z zapisem serii (rozgrzewkowe, drop sety, do upadku, zapas powtórzeń) i oceną wysiłku, przekładanie treningu na inny dzień, ciemny wygląd, trybem jednego ćwiczenia na ekranie, paskiem trwającego treningu na każdym ekranie, podpowiedzią talerzy na sztangę i rozgrzewki, poprzednimi wynikami, rekordami, zamianą ćwiczenia i minutnikiem przerw i serii na czas (interwały i obwody idą same), podpowiedzią większego ciężaru i notatkami do ćwiczeń, jadłospis z odhaczaniem posiłków, zamiennikami, ilościami także w sztukach i łyżkach, listą zakupów i miejscem na jedzenie spoza planu, film z techniką wysłany prosto z treningu (telefon sam go zmniejsza), codzienne ważenie, nawyki, raport ze zdjęciami, postępy z wagą docelową, rekordami, zmianą siły w 4 tygodnie i podsumowaniem tygodnia, czat. Podopieczny może potwierdzić spotkanie albo dać znać, że nie przyjdzie.

**Kod z opakowania:** aparat czyta kod kreskowy w samej aplikacji (`src/barcode.js`, bez zewnętrznych bibliotek, obraz nie opuszcza telefonu), a serwer pyta o niego otwartą bazę [Open Food Facts](https://pl.openfoodfacts.org) (`server/food.js`, licencja ODbL). Wysyła sam numer kodu, bez danych o osobie. Gdy produktu tam nie ma, podopieczny przepisuje wartości z etykiety, a aplikacja je zapamiętuje.

## Uruchomienie

Wymagany Node.js 22.13 lub nowszy.

```bash
npm install
npm run build
npm run seed    # opcjonalnie: dane demo
npm start       # http://localhost:3000
```

Konta demo (hasło `demo1234`): `trener@demo.pl` i `klient@demo.pl`. Na serwerze produkcyjnym `seed` odmawia działania.

Praca nad kodem: `npm run dev` (interfejs na porcie 5173, API na 3000). Testy API: `npm test`. Testy w przeglądarce: `npm run test:ui` (wymagają Playwright, szczegóły w `test/ui/run.mjs`).

## Wdrożenie

```bash
docker build -t morfoza .
docker run -p 3000:3000 -v morfoza-data:/data morfoza
```

| Zmienna | Znaczenie |
|---|---|
| `PORT` | port serwera, domyślnie 3000 |
| `DB_PATH` | plik bazy SQLite, domyślnie `data/morfoza.db`; zawiera też zdjęcia |
| `COOKIE_SECURE` | `1` = ciasteczko sesji tylko przez HTTPS (domyślnie włączone w Dockerze) |
| `TRUST_PROXY` | liczba serwerów proxy przed aplikacją, np. `1`; potrzebna do poprawnego limitu prób logowania |
| `IP_HEADER` | zamiast `TRUST_PROXY`: nagłówek z adresem użytkownika, np. `cf-connecting-ip` za Cloudflare |
| `BACKUP_DIR`, `BACKUP_KEEP` | katalog codziennych kopii robionych przez aplikację i ich liczba (domyślnie 14) |
| `REGISTRATION` | `closed` = można założyć tylko pierwsze konto trenera, kolejnych już nie |
| `PUBLIC_URL` | publiczny adres aplikacji, np. `https://trener.example.pl`; wymagany przez usługi powiadomień (na Renderze ustawia się sam) |
| `TZ_APP` | strefa czasowa terminów, domyślnie `Europe/Warsaw` |

### Kopie zapasowe

`npm run backup -- /ścieżka/kopii` zapisuje spójną kopię bazy bez zatrzymywania aplikacji i zostawia 14 ostatnich. Z ustawionym `BACKUP_DIR` aplikacja robi to sama raz dziennie. Kopie na tym samym dysku nie chronią przed jego utratą, więc co jakiś czas pobieraj je poza serwer. Kopia zawiera dane o zdrowiu i nie jest zaszyfrowana. Przywracanie: zatrzymaj aplikację, usuń pliki `morfoza.db-wal` i `morfoza.db-shm`, podmień plik bazy i uruchom ponownie.

### Dostęp do kont

- Trener odzyskuje konto jednorazowym kodem utworzonym wcześniej w zakładce Konto. Aplikacja nie wysyła e-maili, więc bez kodu nie ma innej drogi.
- Podopieczny dostaje od trenera link do nowego hasła. Linki są ważne 14 dni.

### Powiadomienia

Aplikacja wysyła powiadomienia Web Push: trenerowi o wiadomości i raporcie, podopiecznemu o wiadomości, odpowiedzi na raport, nowym planie lub diecie, spotkaniach, płatnościach, treningu w jego dniu, opuszczonym treningu (następnego dnia, najwyżej raz na tydzień), terminie raportu (drugi raz po dwóch dniach) i nawykach po trzech dniach bez wpisu. Klucze powstają przy pierwszym starcie i zostają w bazie. Wymagany jest HTTPS, a na iPhonie dodanie aplikacji do ekranu początkowego. Przypomnienie o raporcie wychodzi między 8 a 21, gdy serwer działa; uśpiony serwer wyśle je po najbliższym przebudzeniu.

### Praca bez internetu

Ekrany trenera i podopiecznego to osobne pliki, więc telefon wczytuje tylko swoje. Po pierwszym wejściu pliki aplikacji zostają na urządzeniu (`public/sw.js`), więc otwiera się ona od razu, także bez zasięgu i przy uśpionym serwerze. Podopieczny widzi wtedy ostatnio pobrany plan, dietę i historię, a ukończony trening, odhaczone posiłki, nawyki, waga i jedzenie spoza planu czekają w telefonie i wysyłają się same. Serwer rozpoznaje ponowioną wysyłkę po `uid`, więc nie powstają duplikaty. Wylogowanie usuwa kopie danych z urządzenia.

### Zgody i dane osobowe

Aplikacja przechowuje dane o zdrowiu i zdjęcia sylwetki, więc podopieczny przy zakładaniu konta czyta informację o danych i wyraża zgodę. Osoby z wcześniejszych wersji dostają prośbę na ekranie głównym. Trener zmienia treść informacji w Koncie; wzór z `server/privacy.js` nie zastępuje porady prawnika. Po wycofaniu zgody aplikacja nie przyjmuje nowych treningów, raportów ani zdjęć, a trener widzi na Pulpicie prośbę o usunięcie danych. Usunięcie osoby kasuje jej dane i zdjęcia; ze starych kopii bazy znikają one dopiero wtedy, gdy wygasną kopie.

### Google Play

Sklep wymaga kilku rzeczy poza samą paczką z katalogu `android`:

- Publiczne strony bez logowania: `/prywatnosc`, `/zasady` i `/usun-konto` (`server/pages.js`). Teksty to wzór, nie porada prawna. Kontakt widoczny na tych stronach wpisuje właściciel, czyli pierwszy trener, w zakładce Konto.
- Każdy usuwa swoje konto sam, w zakładce Konto. Po podopiecznym trenerowi zostają nazwisko i opłacone płatności; ten wpis też może usunąć.
- W rozmowie można zgłosić wiadomość lub rozmówcę i zablokować rozmowę. Zgłoszenia z kopią treści widzi właściciel w zakładce Konto.
- Uwagi o aplikacji, na przykład od testerów, każdy wysyła z zakładki Konto. Właściciel widzi je u siebie i kopiuje bez nazwisk do formularza Google.
- Właściciel tworzy tam konto testowe dla osoby sprawdzającej: osobnego trenera z fikcyjnymi podopiecznymi (`server/demo.js`) i losowym hasłem.

### Render, plan darmowy

`render.yaml` (New → Blueprint) uruchamia aplikację bez opłat. Darmowy serwer nie ma trwałego dysku i usypia po 15 minutach bezczynności, więc `deploy/start.sh` przy starcie odtwarza bazę z magazynu zgodnego z S3, a potem Litestream kopiuje do niego zmiany co sekundę. Bez działającego magazynu aplikacja celowo nie wystartuje.

Darmowe konto Backblaze ma dzienny limit odczytów i list plików; odnawia się o północy UTC. Po jego przekroczeniu działający serwer pracuje dalej i zapisuje kopie, ale uśpiony nie wstanie do odnowienia limitu. Dlatego `deploy/kopie.js` szuka najnowszej kopii jedną listą plików, a nie osobnym pytaniem o każdą starą serię, i przy starcie kasuje serie starsze niż 72 godziny.

W panelu Rendera ustaw `REPLICA_ENDPOINT` (np. `s3.eu-central-003.backblazeb2.com`), `REPLICA_BUCKET`, `REPLICA_KEY_ID` i `REPLICA_KEY`. Bucket ma być prywatny, a w Backblaze z regułą „Keep only the last version”. Bez niej Backblaze trzyma każdą starą kopię bazy na zawsze.

Zdjęcia nie zostają w bazie: `server/files.js` przenosi je do tego samego magazynu (`zdjecia/`), dzięki czemu serwer budzi się szybko, a kopie są małe. Usunięcie raportu lub osoby kasuje też pliki. Bez zmiennych `REPLICA_*` zdjęcia są w bazie.

Ograniczenia: pierwsze wejście po uśpieniu trwa około minuty; zmiany zapisane w ostatniej sekundzie przed awarią mogą przepaść. Przy wdrożeniu nowy serwer prosi stary o wstrzymanie zapisów, więc przez około minutę aplikacja pokazuje „Trwa aktualizacja”, a zakończone treningi czekają w telefonie i wysyłają się same. Do stałej pracy z podopiecznymi lepszy jest płatny plan z dyskiem: ustaw `plan: starter`, dodaj `disk` z `mountPath: /var/data` i zmień `DB_PATH` na `/var/data/morfoza.db`. Magazyn zostaje wtedy kopią poza serwerem.

## Podgląd bez serwera

`npm run build:preview` tworzy `dist-preview/index.html`: jeden plik z interfejsem, kodem serwera i bazą demo działającymi w przeglądarce. Dane zostają na urządzeniu, więc służy tylko do oglądania aplikacji.

## Budowa

- `server/`: Express i wbudowany w Node SQLite; `app.js` to API, `validate.js` sprawdza dane wejściowe, `library.js` to baza startowa
- `src/trainer`, `src/client`: panel trenera i aplikacja podopiecznego (React)
- `preview/`: zamienniki modułów Node dla podglądu bez serwera
- `test/`: testy API, w tym rozdzielenia danych między trenerami; `test/ui/`: testy w przeglądarce

## Aplikacja na telefon

- **Android i iPhone bez sklepu:** po otwarciu Morfozy na telefonie pojawia się zachęta „Zainstaluj Morfozę na telefonie” (na iPhonie z instrukcją krok po kroku). To samo jest w Koncie.
- **Plik na Androida (APK) i paczka do Google Play (AAB):** projekt w `android/`. Aplikacja pokazuje Morfozę z serwera, więc zmiany na serwerze widać od razu, bez nowego pliku. Budowanie wymaga JDK 21, Gradle 8.13+ i Android SDK 36:

```bash
cd android && MORFOZA_KLUCZ=/sciezka/morfoza.jks MORFOZA_HASLO=… gradle assembleRelease bundleRelease
```

Klucza do podpisu **nie ma w repozytorium** i nie wolno go tu dodać. Jego odcisk jest w `public/.well-known/assetlinks.json`; bez zgodnego odcisku aplikacja pokaże pasek adresu. Po dodaniu do Google Play trzeba dopisać tam drugi odcisk, z Play Console. Inny adres serwera: `-Pserwer=moja-domena.pl`. Każda nowa wersja w Google Play wymaga wyższego `versionCode`.
