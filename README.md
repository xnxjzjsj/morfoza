# Morfoza

Aplikacja dla trenera online i jego podopiecznych. Zakres funkcji jest inspirowany aplikacją Rezult; kod, nazwa i wygląd są własne.

**Trener:** pulpit z listą spraw do załatwienia, profile podopiecznych, kreator planów i diet z szablonami, baza ćwiczeń i produktów, raporty z odpowiedzią, wykresy postępów, nawyki, prywatne notatki, kalendarz, ewidencja płatności (także cyklicznych, z eksportem CSV), własne pytania w raporcie, czat.

**Podopieczny (telefon):** trening z zapisem serii, poprzednimi wynikami, rekordami i minutnikiem przerw, jadłospis z listą zakupów, nawyki, raport ze zdjęciami, postępy, czat.

## Uruchomienie

Wymagany Node.js 22.13 lub nowszy.

```bash
npm install
npm run build
npm run seed    # opcjonalnie: dane demo
npm start       # http://localhost:3000
```

Konta demo (hasło `demo1234`): `trener@demo.pl` i `klient@demo.pl`. Na serwerze produkcyjnym `seed` odmawia działania.

Praca nad kodem: `npm run dev` (interfejs na porcie 5173, API na 3000). Testy API: `npm test`.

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

Aplikacja wysyła powiadomienia Web Push: trenerowi o wiadomości i raporcie, podopiecznemu o wiadomości, odpowiedzi na raport, nowym planie lub diecie i terminie raportu. Klucze powstają przy pierwszym starcie i zostają w bazie. Wymagany jest HTTPS, a na iPhonie dodanie aplikacji do ekranu początkowego. Przypomnienie o raporcie wychodzi między 8 a 21, gdy serwer działa; uśpiony serwer wyśle je po najbliższym przebudzeniu.

### Praca bez internetu

Po pierwszym wejściu pliki aplikacji zostają na urządzeniu (`public/sw.js`), więc otwiera się ona od razu, także bez zasięgu i przy uśpionym serwerze. Podopieczny widzi wtedy ostatnio pobrany plan, dietę i historię, a ukończony trening czeka w telefonie i wysyła się sam. Serwer rozpoznaje ponowioną wysyłkę po `uid`, więc nie powstają duplikaty. Wylogowanie usuwa kopie danych z urządzenia.

Aplikacja przechowuje dane o zdrowiu i zdjęcia sylwetki. Przed użyciem z prawdziwymi osobami zapewnij HTTPS, kopie zapasowe oraz zgody i politykę prywatności zgodne z RODO.

### Render, plan darmowy

`render.yaml` (New → Blueprint) uruchamia aplikację bez opłat. Darmowy serwer nie ma trwałego dysku i usypia po 15 minutach bezczynności, więc `deploy/start.sh` przy starcie odtwarza bazę z magazynu zgodnego z S3, a potem Litestream kopiuje do niego zmiany co sekundę. Bez działającego magazynu aplikacja celowo nie wystartuje.

W panelu Rendera ustaw `REPLICA_ENDPOINT` (np. `s3.eu-central-003.backblazeb2.com`), `REPLICA_BUCKET`, `REPLICA_KEY_ID` i `REPLICA_KEY`. Bucket ma być prywatny, a w Backblaze z regułą „Keep only the last version”. Bez niej Backblaze trzyma każdą starą kopię bazy na zawsze.

Zdjęcia nie zostają w bazie: `server/files.js` przenosi je do tego samego magazynu (`zdjecia/`), dzięki czemu serwer budzi się szybko, a kopie są małe. Usunięcie raportu lub osoby kasuje też pliki. Bez zmiennych `REPLICA_*` zdjęcia są w bazie.

Ograniczenia: pierwsze wejście po uśpieniu trwa około minuty; zmiany zapisane w ostatniej sekundzie przed awarią albo w trakcie wdrożenia nowej wersji mogą przepaść. Do stałej pracy z podopiecznymi lepszy jest płatny plan z dyskiem: ustaw `plan: starter`, dodaj `disk` z `mountPath: /var/data` i zmień `DB_PATH` na `/var/data/morfoza.db`. Magazyn zostaje wtedy kopią poza serwerem.

## Podgląd bez serwera

`npm run build:preview` tworzy `dist-preview/index.html`: jeden plik z interfejsem, kodem serwera i bazą demo działającymi w przeglądarce. Dane zostają na urządzeniu, więc służy tylko do oglądania aplikacji.

## Budowa

- `server/`: Express i wbudowany w Node SQLite; `app.js` to API, `validate.js` sprawdza dane wejściowe, `library.js` to baza startowa
- `src/trainer`, `src/client`: panel trenera i aplikacja podopiecznego (React)
- `preview/`: zamienniki modułów Node dla podglądu bez serwera
- `test/`: testy API, w tym rozdzielenia danych między trenerami
