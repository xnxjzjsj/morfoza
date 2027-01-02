// Publiczne strony bez logowania: polityka prywatności, zasady i usuwanie konta. Wymaga ich Google Play, więc działają też bez JavaScriptu.
// Kto prowadzi aplikację, wpisuje właściciel w zakładce Konto; do tego czasu strona odsyła do trenera.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const page = (title, body) => `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | Morfoza</title>
<meta name="description" content="${title} aplikacji Morfoza."><link rel="icon" href="/logo.svg"><link rel="stylesheet" href="/strony.css"></head>
<body><header><a href="/"><img src="/logo.svg" alt="" width="36" height="36"> Morfoza</a></header><main><h1>${title}</h1>${body}</main>
<footer><a href="/prywatnosc">Polityka prywatności</a><a href="/zasady">Zasady</a><a href="/usun-konto">Usunięcie konta</a><a href="/">Otwórz aplikację</a></footer></body></html>`
const DATE = '31 grudnia 2026 r.'
const contact = (c) => c ? `<address>${esc(c).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => `<a href="mailto:${m}">${m}</a>`).replace(/\n/g, '<br>')}</address>` : '<p>Napisz do swojego trenera. Jego imię, nazwisko i adres e-mail są w informacji o danych, w aplikacji w zakładce Konto.</p>'

export const PAGES = {
  '/prywatnosc': (c) => page('Polityka prywatności', `<p class="muted">Obowiązuje od ${DATE}</p>
<p>Morfoza to aplikacja dla trenerów i ich podopiecznych: plan treningowy, dieta, postępy i rozmowa w jednym miejscu. Nie ma w niej reklam ani śledzenia, a danych nikomu nie sprzedajemy.</p>
<h2>Kto odpowiada za dane</h2><p>Administratorem danych podopiecznego jest trener, który go zaprosił. Jego dane podajemy przed założeniem konta i w aplikacji, w zakładce Konto. Aplikację prowadzi:</p>${contact(c)}
<h2>Jakie dane zbieramy</h2><ul>
<li><b>Konto:</b> imię i nazwisko, adres e-mail, hasło (w postaci zaszyfrowanego skrótu), a jeśli je podasz, także telefon i zdjęcie profilowe.</li>
<li><b>Zdrowie i aktywność:</b> treningi, ból przy ćwiczeniach, waga i obwody, sen, samopoczucie, nawyki, posiłki (także ich zdjęcia, kasowane po 60 dniach), suplementy, odpowiedzi z ankiety i raportów, a dobrowolnie także zdjęcia sylwetki i cykl miesiączkowy.</li>
<li><b>Rozmowa z trenerem:</b> wiadomości, zdjęcia, nagrania głosowe i filmy, które wyślesz.</li>
<li><b>Zgłoszenie przez stronę trenera:</b> imię i nazwisko, e-mail lub telefon oraz to, co napiszesz. Widzi je tylko ten trener. Znikają po 90 dniach albo wcześniej, gdy trener je usunie lub założy Ci konto.</li>
<li><b>Współpraca:</b> spotkania i lista płatności. Aplikacja nie przyjmuje płatności i nie zna numerów kart.</li>
<li><b>Technicznie:</b> plik cookie, który utrzymuje zalogowanie, adres powiadomień, jeśli je włączysz, oraz adres IP używany przez chwilę do ochrony przed nadużyciami.</li></ul>
<h2>Aparat i mikrofon</h2><p>Aplikacja prosi o nie dopiero wtedy, gdy robisz zdjęcie, nagrywasz wiadomość albo skanujesz kod z opakowania. Obraz ze skanera nie opuszcza telefonu.</p>
<h2>Po co i na jakiej podstawie</h2><p>Żeby trener mógł ułożyć plan i dietę, śledzić postępy, rozmawiać z Tobą i rozliczać współpracę. Podstawą jest umowa, a dla danych o zdrowiu Twoja wyraźna zgoda, którą wycofasz w każdej chwili w zakładce Konto.</p>
<h2>Kto ma dostęp</h2><ul><li>Twój trener. Inni podopieczni niczego o Tobie nie widzą.</li>
<li>Osoba prowadząca aplikację: zgłoszenia, które wyślesz, razem ze zgłoszoną wiadomością, oraz uwagi o aplikacji z typem telefonu.</li>
<li>Dostawcy, którzy przechowują dane na nasze zlecenie, na serwerach w Unii Europejskiej: Render (serwer) i Backblaze (kopie zapasowe, zdjęcia i nagrania).</li>
<li>Producent Twojej przeglądarki lub telefonu (na przykład Google albo Apple), który dostarcza powiadomienia. Treść jest po drodze zaszyfrowana.</li>
<li>Dostawca Twojego kalendarza (na przykład Google albo Apple), ale tylko wtedy, gdy włączysz „Kalendarz w telefonie” i dodasz tam swój adres. Widzi nazwy i godziny spotkań oraz nazwy treningów.</li>
<li>Open Food Facts dostaje sam numer kodu kreskowego, bez informacji, kto pyta.</li></ul>
<h2>Bezpieczeństwo</h2><p>Dane przesyłamy wyłącznie szyfrowanym połączeniem. Hasła nie da się odczytać z bazy. Każdy trener widzi tylko swoich podopiecznych.</p>
<h2>Jak długo</h2><p>Dane trzymamy do końca współpracy albo do usunięcia konta. Po usunięciu znikają od razu z aplikacji, a w ciągu kilku dni z kopii zapasowych. Trener zachowuje tylko listę opłaconych płatności, bo wymagają jej przepisy podatkowe.</p>
<h2>Twoje prawa</h2><p>Możesz zobaczyć, poprawić, pobrać i usunąć swoje dane, ograniczyć ich przetwarzanie albo się mu sprzeciwić. Kopię pobierzesz w zakładce Konto. <a href="/usun-konto">Jak usunąć konto</a>. Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych.</p>
<h2>Dzieci</h2><p>Aplikacja jest dla osób, które ukończyły 16 lat.</p>`),

  '/zasady': (c) => page('Zasady korzystania', `<p class="muted">Obowiązują od ${DATE}</p>
<h2>Dla kogo</h2><p>Konto podopiecznego zakłada się z zaproszenia od trenera. Aplikacja jest dla osób, które ukończyły 16 lat. Nie udostępniaj nikomu swojego hasła.</p>
<h2>Zdrowie</h2><p>Morfoza nie jest wyrobem medycznym. Nie stawia diagnozy, nie leczy i nie zastępuje lekarza. Przed rozpoczęciem ćwiczeń lub zmianą diety porozmawiaj z lekarzem, zwłaszcza jeśli chorujesz, jesteś w ciąży albo wracasz po urazie. Gdy podczas ćwiczenia poczujesz ostry ból, duszność lub zawroty głowy, przerwij je.</p>
<h2>Czego nie wolno</h2><p>Nie wysyłaj treści niezgodnych z prawem, obraźliwych, zawierających groźby lub nękanie, treści seksualnych, spamu ani cudzych zdjęć i danych bez zgody tych osób.</p>
<h2>Zgłaszanie i blokowanie</h2><p>Wiadomość lub rozmówcę zgłosisz w rozmowie, przyciskiem „Zgłoś”. Tam też zablokujesz rozmówcę: żadna ze stron nie wyśle wtedy wiadomości, dopóki nie zdejmiesz blokady. Osoba prowadząca aplikację sprawdza zgłoszenia, a za złamanie zasad może usunąć treść lub konto.</p>
<h2>Płatności</h2><p>Za współpracę płacisz bezpośrednio trenerowi. Aplikacja tylko pokazuje terminy i kwoty.</p>
<h2>Skąd są rysunki i dane</h2><p>Mięśnie postaci w animacjach ćwiczeń narysowano na podstawie atlasu: BodyParts3D, © The Database Center for Life Science licensed under <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en">CC Attribution-Share Alike 2.1 Japan</a>. Atlas dopasowano do innej sylwetki i uproszczono, a rysunki postaci można używać na tej samej licencji. Sposób, w jaki ciało postaci zmienia kształt w ruchu, pochodzi z modelu <a href="https://github.com/facebookresearch/MHR">Momentum Human Rig</a>, © Meta, na licencji <a href="https://www.apache.org/licenses/LICENSE-2.0">Apache 2.0</a>, i został uproszczony. Wartości odżywcze produktów z kodem kreskowym pochodzą z <a href="https://pl.openfoodfacts.org">Open Food Facts</a> (ODbL).</p>
<h2>Kontakt</h2>${contact(c)}<p>Twoje dane opisuje <a href="/prywatnosc">polityka prywatności</a>.</p>`),

  '/usun-konto': (c) => page('Usunięcie konta', `<p>Konto w aplikacji Morfoza usuniesz samodzielnie, w każdej chwili, także przez stronę internetową.</p>
<ol><li>Zaloguj się.</li><li>Otwórz menu (trzy kreski u góry ekranu) i wybierz Konto.</li><li>W części „Urządzenia i dane”, wybierz „Usuń konto”.</li><li>Potwierdź hasłem.</li></ol>
<p><a class="btn" href="/konto">Zaloguj się i usuń konto</a></p>
<h2>Nie możesz się zalogować?</h2><p>Poproś o usunięcie konta i podaj adres e-mail, na który jest założone. Odpowiemy w ciągu 30 dni.</p>${contact(c)}
<h2>Co znika</h2><p>Od razu: konto, plany, treningi, dieta, raporty, pomiary, zdjęcia, nagrania i wiadomości. Z kopii zapasowych znikają w ciągu kilku dni. Usunięcie konta trenera usuwa też dane wszystkich jego podopiecznych. Tego nie da się cofnąć.</p>
<h2>Co zostaje</h2><p>Trener zachowuje Twoje imię i nazwisko oraz listę opłaconych płatności, bo wymagają tego przepisy podatkowe.</p>
<h2>Tylko część danych</h2><p>Pojedyncze treningi, wiadomości i pomiary usuniesz w aplikacji, bez kasowania konta. Zgodę na przetwarzanie danych o zdrowiu wycofasz w zakładce Konto.</p>`),
}
