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
| `REGISTRATION` | `closed` = nikt nowy nie założy konta trenera; ustaw po założeniu własnego |
| `TZ_APP` | strefa czasowa terminów, domyślnie `Europe/Warsaw` |

### Kopie zapasowe

`npm run backup -- /ścieżka/kopii` zapisuje spójną kopię bazy bez zatrzymywania aplikacji i zostawia 14 ostatnich. Z ustawionym `BACKUP_DIR` aplikacja robi to sama raz dziennie. Kopie na tym samym dysku nie chronią przed jego utratą, więc co jakiś czas pobieraj je poza serwer. Kopia zawiera dane o zdrowiu i nie jest zaszyfrowana. Przywracanie: zatrzymaj aplikację, usuń pliki `morfoza.db-wal` i `morfoza.db-shm`, podmień plik bazy i uruchom ponownie.

### Dostęp do kont

- Trener odzyskuje konto jednorazowym kodem utworzonym wcześniej w zakładce Konto. Aplikacja nie wysyła e-maili, więc bez kodu nie ma innej drogi.
- Podopieczny dostaje od trenera link do nowego hasła. Linki są ważne 14 dni.

Aplikacja przechowuje dane o zdrowiu i zdjęcia sylwetki. Przed użyciem z prawdziwymi osobami zapewnij HTTPS, kopie zapasowe oraz zgody i politykę prywatności zgodne z RODO.

Na render.com możesz użyć gotowego `render.yaml` (New → Blueprint, wybierz gałąź z kodem). Ta konfiguracja nie była jeszcze sprawdzona na żywo. Dysk jest podłączony do jednej instancji, więc każde wdrożenie oznacza kilka sekund przerwy.

## Podgląd bez serwera

`npm run build:preview` tworzy `dist-preview/index.html`: jeden plik z interfejsem, kodem serwera i bazą demo działającymi w przeglądarce. Dane zostają na urządzeniu, więc służy tylko do oglądania aplikacji.

## Budowa

- `server/`: Express i wbudowany w Node SQLite; `app.js` to API, `validate.js` sprawdza dane wejściowe, `library.js` to baza startowa
- `src/trainer`, `src/client`: panel trenera i aplikacja podopiecznego (React)
- `preview/`: zamienniki modułów Node dla podglądu bez serwera
- `test/`: testy API, w tym rozdzielenia danych między trenerami
