import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { EXERCISES, FIBRE, PRODUCTS } from './library.js'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('trainer','client')),
  name TEXT NOT NULL, email TEXT UNIQUE, pass TEXT, invite TEXT UNIQUE,
  trainer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL DEFAULT '', goal TEXT NOT NULL DEFAULT '', health TEXT NOT NULL DEFAULT '',
  report_every INTEGER NOT NULL DEFAULT 7, start_date TEXT, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS exercises (
  id INTEGER PRIMARY KEY, trainer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, muscle TEXT NOT NULL, equipment TEXT NOT NULL DEFAULT '', tip TEXT NOT NULL DEFAULT '', video TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, trainer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kcal REAL NOT NULL, p REAL NOT NULL, f REAL NOT NULL, c REAL NOT NULL);
-- client_id NULL oznacza szablon; treść planu i diety to dokument JSON
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS diets (
  id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, day TEXT NOT NULL, items TEXT NOT NULL, minutes INTEGER, note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, data TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', reply TEXT, replied TEXT);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY, report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  side TEXT NOT NULL, jpeg BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, target REAL NOT NULL, unit TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE, date TEXT NOT NULL, value REAL NOT NULL,
  PRIMARY KEY (habit_id, date));
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_trainer INTEGER NOT NULL, text TEXT NOT NULL, sent TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, minutes INTEGER NOT NULL);
-- kwoty w groszach
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, amount INTEGER NOT NULL, due TEXT NOT NULL, paid TEXT);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_users ON users(trainer_id);
CREATE INDEX IF NOT EXISTS i_plans ON plans(client_id);
CREATE INDEX IF NOT EXISTS i_diets ON diets(client_id);
CREATE INDEX IF NOT EXISTS i_workouts ON workouts(client_id, date);
CREATE INDEX IF NOT EXISTS i_reports ON reports(client_id, date);
CREATE INDEX IF NOT EXISTS i_messages ON messages(client_id, id);
CREATE INDEX IF NOT EXISTS i_payments ON payments(trainer_id, due);
CREATE INDEX IF NOT EXISTS i_events ON events(trainer_id, date);
`

// Zmiany schematu po pierwszej wersji. Dopisuj na końcu, nie edytuj istniejących.
const MIGRATIONS = [
  `ALTER TABLE users ADD COLUMN invite_until INTEGER;
   ALTER TABLE users ADD COLUMN recovery TEXT;
   ALTER TABLE users ADD COLUMN questions TEXT NOT NULL DEFAULT '[]';
   UPDATE users SET invite_until = (unixepoch() + 14 * 86400) * 1000 WHERE invite IS NOT NULL;`,
  `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE push_subs (
     endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     session TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL);
   CREATE INDEX push_subs_user ON push_subs(user_id);
   CREATE INDEX push_subs_session ON push_subs(session);
   ALTER TABLE users ADD COLUMN reminded TEXT;`,
  `ALTER TABLE workouts ADD COLUMN uid TEXT;
   CREATE UNIQUE INDEX workouts_uid ON workouts(client_id, uid);
   ALTER TABLE reports ADD COLUMN uid TEXT;
   CREATE UNIQUE INDEX reports_uid ON reports(client_id, uid);`,
  `ALTER TABLE users ADD COLUMN pay_info TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE payments ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0;`,
  `CREATE TABLE weights (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (client_id, date));`,
  `ALTER TABLE users ADD COLUMN privacy TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN consent TEXT;
   ALTER TABLE users ADD COLUMN consent_off TEXT;`,
  // Zdjęcia w osobnych plikach (server/files.js). Wyzwalacz działa też przy kaskadzie, więc usunięcie osoby kasuje jej pliki.
  // Zdjęcie należy do raportu albo do wiadomości. AUTOINCREMENT: numer skasowanego zdjęcia nie wraca do użycia.
  `CREATE TABLE photos_new (
     id INTEGER PRIMARY KEY AUTOINCREMENT, report_id INTEGER REFERENCES reports(id) ON DELETE CASCADE, message_id INTEGER REFERENCES messages(id) ON DELETE CASCADE,
     side TEXT NOT NULL DEFAULT '', jpeg BLOB NOT NULL, file TEXT);
   INSERT INTO photos_new (id, report_id, side, jpeg) SELECT id, report_id, side, jpeg FROM photos;
   DROP TABLE photos;
   ALTER TABLE photos_new RENAME TO photos;
   CREATE INDEX photos_report ON photos(report_id);
   CREATE INDEX photos_message ON photos(message_id);
   CREATE TABLE file_trash (file TEXT PRIMARY KEY);
   CREATE TRIGGER photos_trash AFTER DELETE ON photos WHEN OLD.file IS NOT NULL BEGIN INSERT OR IGNORE INTO file_trash VALUES (OLD.file); END;`,
  `ALTER TABLE products ADD COLUMN kind TEXT NOT NULL DEFAULT '';
   CREATE TABLE meal_logs (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, diet_id INTEGER NOT NULL, done TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (client_id, date));`,
  // Własny film i wskazówka trenera do ćwiczenia ze wspólnej bazy
  `CREATE TABLE exercise_tips (trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
     tip TEXT NOT NULL, video TEXT NOT NULL, PRIMARY KEY (trainer_id, exercise_id));`,
  // Ankieta startowa podopiecznego (JSON) i cel treningów na tydzień; 0 = tyle, ile dni ma plan
  `ALTER TABLE users ADD COLUMN intake TEXT; ALTER TABLE users ADD COLUMN weekly INTEGER NOT NULL DEFAULT 0;`,
  // Pozycje dodane razem (co tydzień, co miesiąc) mają wspólną serię; phrases: gotowe odpowiedzi trenera
  `ALTER TABLE events ADD COLUMN series TEXT; ALTER TABLE payments ADD COLUMN series TEXT; ALTER TABLE users ADD COLUMN phrases TEXT NOT NULL DEFAULT '[]';`,
  // Plan albo dieta z datą startu: czeka, a w tym dniu zastępuje obecną wersję
  `ALTER TABLE plans ADD COLUMN starts TEXT; ALTER TABLE diets ADD COLUMN starts TEXT;
   CREATE INDEX plans_starts ON plans(starts) WHERE starts IS NOT NULL; CREATE INDEX diets_starts ON diets(starts) WHERE starts IS NOT NULL;`,
  // Waga docelowa podopiecznego, kg
  `ALTER TABLE users ADD COLUMN goal_kg REAL;`,
  // Od kiedy podopieczny używa tej wersji; dla dotychczasowych: dzień ostatniej zmiany
  `ALTER TABLE plans ADD COLUMN since TEXT; ALTER TABLE diets ADD COLUMN since TEXT;
   UPDATE plans SET since = substr(updated, 1, 10) WHERE active = 1; UPDATE diets SET since = substr(updated, 1, 10) WHERE active = 1;`,
  // Ćwiczenie na czas albo dystans: '' powtórzenia, 's', 'min', 'm'
  `ALTER TABLE exercises ADD COLUMN unit TEXT NOT NULL DEFAULT '';`,
  // Rodzaje powiadomień, których ta osoba nie chce
  `ALTER TABLE users ADD COLUMN muted TEXT NOT NULL DEFAULT '[]';`,
  // Trening prowadzony na miejscu, wpisany przez trenera
  `ALTER TABLE workouts ADD COLUMN by_trainer INTEGER NOT NULL DEFAULT 0;`,
  // Obwody zmierzone między raportami; waga z tego samego dnia trafia do weights
  `CREATE TABLE sizes (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (client_id, date));`,
  // Odpowiedź podopiecznego na spotkanie: '', 'yes', 'no'
  `ALTER TABLE events ADD COLUMN answer TEXT NOT NULL DEFAULT '';`,
  // Jedzenie spoza jadłospisu, własnymi słowami
  `CREATE TABLE food_notes (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (client_id, date));`,
  // Poradniki i linki trenera, wspólne dla jego podopiecznych
  `CREATE TABLE materials (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, text TEXT NOT NULL, url TEXT NOT NULL, updated TEXT NOT NULL);
   CREATE INDEX materials_trainer ON materials (trainer_id);`,
  // Grupa podopiecznego nadana przez trenera, na przykład „Online”
  "ALTER TABLE users ADD COLUMN tag TEXT NOT NULL DEFAULT ''",
  // Dzień ostatniego przypomnienia o treningu
  `ALTER TABLE users ADD COLUMN trained TEXT;`,
  // Jak ciężko było: 1–5, brak oznacza brak odpowiedzi
  `ALTER TABLE workouts ADD COLUMN effort INTEGER;`,
  // Animacja własnego ćwiczenia: nazwa ćwiczenia wspólnego, którego ruch pokazać
  `ALTER TABLE exercises ADD COLUMN figure TEXT NOT NULL DEFAULT '';`,
  // Nawyk na wybrane dni tygodnia; pusta lista to każdy dzień
  `ALTER TABLE habits ADD COLUMN dow TEXT NOT NULL DEFAULT '[]';`,
  // Zdjęcie profilowe: małe, więc zostaje w bazie i nie trafia do osobnych plików
  `ALTER TABLE photos ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
   CREATE UNIQUE INDEX photos_user ON photos(user_id);`,
  // Zjedzone poza planem: produkty z gramami obok opisu słowami
  `ALTER TABLE food_notes ADD COLUMN items TEXT NOT NULL DEFAULT '[]';`,
  // Rekordy pobite w tym treningu: [{ name, w }]
  `ALTER TABLE workouts ADD COLUMN records TEXT NOT NULL DEFAULT '[]';`,
  // Wzięte suplementy z diety; done to nazwy z porą, bo ten sam może być rano i wieczorem
  `CREATE TABLE supp_logs (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, done TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (client_id, date));`,
  // Przerwa we współpracy (urlop, choroba): ostatnia ustalona, także już zakończona
  `ALTER TABLE users ADD COLUMN away_from TEXT; ALTER TABLE users ADD COLUMN away_to TEXT;`,
  // Jednorazowe zadanie od trenera; done to chwila odhaczenia
  `CREATE TABLE tasks (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, due TEXT, done TEXT, reminded INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
   CREATE INDEX tasks_client ON tasks (client_id);`,
  // Wiadomość głosowa leży tam, gdzie zdjęcia (kolumna jpeg to po prostu treść pliku); audio to jej rodzaj, np. audio/mp4
  `ALTER TABLE photos ADD COLUMN audio TEXT;
   ALTER TABLE photos ADD COLUMN seconds INTEGER;`,
  // Treningi przełożone przez podopiecznego: [{ day, from, to }]; nowy plan zaczyna z pustą listą
  `ALTER TABLE plans ADD COLUMN moves TEXT NOT NULL DEFAULT '[]';`,
  // Dział materiałów, np. „Żywienie”; pusty to po prostu bez działu
  `ALTER TABLE materials ADD COLUMN topic TEXT NOT NULL DEFAULT '';`,
  // Wyzwanie: kind to „workouts” (dni z treningiem) albo „own” (własny licznik w unit). Uczestnik dołącza sam i wybiera podpis.
  `CREATE TABLE challenges (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, about TEXT NOT NULL, kind TEXT NOT NULL, unit TEXT NOT NULL, goal REAL, tag TEXT NOT NULL, start TEXT NOT NULL, "end" TEXT NOT NULL);
   CREATE INDEX challenges_trainer ON challenges (trainer_id);
   CREATE TABLE challenge_members (challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, nick TEXT NOT NULL, joined TEXT NOT NULL, PRIMARY KEY (challenge_id, client_id));
   CREATE INDEX challenge_members_client ON challenge_members (client_id);
   CREATE TABLE challenge_logs (challenge_id INTEGER NOT NULL, client_id INTEGER NOT NULL, date TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (challenge_id, client_id, date), FOREIGN KEY (challenge_id, client_id) REFERENCES challenge_members (challenge_id, client_id) ON DELETE CASCADE);`,
  // Wiadomość trenera czekająca na swoją porę; po wysłaniu przechodzi do messages
  `CREATE TABLE later (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, at TEXT NOT NULL);
   CREATE INDEX later_at ON later (at);
   CREATE INDEX later_client ON later (client_id);`,
  // Kto przeczytał materiał, od którego dnia współpracy go widać i kiedy ostatnio przypomnieliśmy o nowym
  `CREATE TABLE material_reads (material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL, PRIMARY KEY (material_id, client_id));
   CREATE INDEX material_reads_client ON material_reads (client_id);
   ALTER TABLE materials ADD COLUMN after INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE users ADD COLUMN lesson TEXT;`,
  // Wartości przepisane przez podopiecznego z etykiety; następnym razem wystarczy zeskanować kod
  `CREATE TABLE labels (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, code TEXT NOT NULL, name TEXT NOT NULL, kcal REAL NOT NULL, p REAL NOT NULL, f REAL NOT NULL, c REAL NOT NULL, PRIMARY KEY (client_id, code));`,
  // Pakiety spotkań; events.counts: 0 nie odliczaj, 1 odlicz, jeśli nie odwołane, 2 odlicz mimo odwołania
  `CREATE TABLE packs (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, total INTEGER NOT NULL, start TEXT NOT NULL, until TEXT);
   CREATE INDEX packs_client ON packs (client_id);
   ALTER TABLE events ADD COLUMN counts INTEGER NOT NULL DEFAULT 1;`,
  // Rodzaje własnych pytań, w tej samej kolejności co questions: '' tekst, scale 1–5, number, yes. Osobno, bo starsza wersja aplikacji zna same teksty.
  `ALTER TABLE users ADD COLUMN question_kinds TEXT NOT NULL DEFAULT '[]';`,
  // Zestaw startowy: szablon planu i diety, nawyki, zadania i powitanie dla nowej osoby
  `CREATE TABLE kits (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX kits_trainer ON kits (trainer_id);`,
  // Komentarz trenera do treningu
  `ALTER TABLE workouts ADD COLUMN reply TEXT NOT NULL DEFAULT ''; ALTER TABLE workouts ADD COLUMN replied TEXT;`,
  // Cykl: 0 wyłączony, 1 widzi tylko podopieczny, 2 także trener
  `ALTER TABLE users ADD COLUMN cycle INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE periods (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, days INTEGER NOT NULL, PRIMARY KEY (client_id, date));`,
  // Uwagi trenera przy pojedynczych odpowiedziach raportu: { sleep: '…', a0: '…', note: '…' }
  `ALTER TABLE reports ADD COLUMN marks TEXT NOT NULL DEFAULT '{}'`,
  // Ćwiczenia, przy których bolało (nazwy); osobno od serii, bo ból często je przerywa
  `ALTER TABLE workouts ADD COLUMN pain TEXT NOT NULL DEFAULT '[]'`,
  // O ile tygodni przesunęły plan przerwy, które już minęły (ostatnią przerwę liczy się na bieżąco)
  `ALTER TABLE plans ADD COLUMN held INTEGER NOT NULL DEFAULT 0; ALTER TABLE diets ADD COLUMN held INTEGER NOT NULL DEFAULT 0;`,
  // Wymogi sklepu z aplikacjami. contact: publiczny kontakt właściciela, sandbox: konto testowe z fikcyjnymi osobami,
  // chat_off: kto zablokował rozmowę (1 podopieczny, 2 trener). Zgłoszenia trafiają do właściciela, a gone zostaje trenerowi po koncie usuniętym przez podopiecznego.
  `ALTER TABLE users ADD COLUMN contact TEXT NOT NULL DEFAULT ''; ALTER TABLE users ADD COLUMN sandbox INTEGER NOT NULL DEFAULT 0; ALTER TABLE users ADD COLUMN chat_off INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE flags (id INTEGER PRIMARY KEY, reporter TEXT NOT NULL, about TEXT NOT NULL, text TEXT NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL, created TEXT NOT NULL);
   CREATE TABLE gone (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, at TEXT NOT NULL, paid TEXT NOT NULL);`,
  // Terminy, na które podopieczni zapisują się sami. Zapis to zwykłe spotkanie z numerem terminu. tag: tylko dla grupy, cutoff: ile godzin przed startem można zrezygnować
  `CREATE TABLE slots (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, minutes INTEGER NOT NULL,
     seats INTEGER NOT NULL, tag TEXT NOT NULL, cutoff INTEGER NOT NULL, counts INTEGER NOT NULL, series TEXT);
   CREATE INDEX slots_trainer ON slots (trainer_id, date);
   ALTER TABLE events ADD COLUMN slot INTEGER REFERENCES slots(id) ON DELETE SET NULL;
   CREATE INDEX events_slot ON events (slot);`,
  // Przypomnienie o nawykach: od kiedy jest nawyk i o której ciszy już przypomnieliśmy
  `ALTER TABLE habits ADD COLUMN added TEXT; UPDATE habits SET added = date('now'); ALTER TABLE users ADD COLUMN nagged TEXT;`,
  // Własne przepisy podopiecznego: produkty na cały garnek i liczba porcji
  `CREATE TABLE recipes (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, portions INTEGER NOT NULL, items TEXT NOT NULL);
   CREATE INDEX recipes_client ON recipes (client_id);`,
  // Drugie przypomnienie o raporcie, opuszczony trening i co ile tygodni trener prosi o zdjęcia sylwetki
  `ALTER TABLE users ADD COLUMN reminded_on TEXT; ALTER TABLE users ADD COLUMN missed TEXT; ALTER TABLE users ADD COLUMN photos_every INTEGER NOT NULL DEFAULT 0;`,
  // Błonnik w 100 g; puste znaczy, że nie wiadomo
  `ALTER TABLE products ADD COLUMN fib REAL; ALTER TABLE labels ADD COLUMN fib REAL;`,
  // Tajny adres kalendarza dla telefonu; puste znaczy wyłączony
  `ALTER TABLE users ADD COLUMN feed TEXT; CREATE UNIQUE INDEX users_feed ON users (feed) WHERE feed IS NOT NULL;`,
  // Stała karteczka podopiecznego przy ćwiczeniu, na przykład ustawienie maszyny
  `CREATE TABLE cues (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE, text TEXT NOT NULL, PRIMARY KEY (client_id, exercise_id)) WITHOUT ROWID;
   CREATE INDEX cues_exercise ON cues (exercise_id);`,
  // Strona trenera dla nowych osób: page to końcówka adresu (zostaje po wyłączeniu, żeby stare linki znów zadziałały), leads to zgłoszenia, kasowane po 90 dniach
  `ALTER TABLE users ADD COLUMN page TEXT; ALTER TABLE users ADD COLUMN page_on INTEGER NOT NULL DEFAULT 0; ALTER TABLE users ADD COLUMN page_text TEXT NOT NULL DEFAULT '';
   CREATE UNIQUE INDEX users_page ON users (page) WHERE page IS NOT NULL;
   CREATE TABLE leads (id INTEGER PRIMARY KEY, trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL);
   CREATE INDEX leads_trainer ON leads (trainer_id);`,
  // Zdjęcia posiłków w dzienniku: należą wprost do podopiecznego i znikają po 60 dniach
  `ALTER TABLE photos ADD COLUMN food_client INTEGER REFERENCES users(id) ON DELETE CASCADE; ALTER TABLE photos ADD COLUMN food_date TEXT; ALTER TABLE photos ADD COLUMN food_at TEXT;
   CREATE INDEX photos_food ON photos (food_client, food_date) WHERE food_client IS NOT NULL;`,
  // Kolejka trenera (sprawa odłożona albo załatwiona do dnia until; mark rozpoznaje, czy to nadal ta sama sprawa), codzienne samopoczucie 1–5, cele z terminem, kolor trenera w aplikacji podopiecznych
  `CREATE TABLE put_off (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, mark TEXT NOT NULL, until TEXT NOT NULL, PRIMARY KEY (client_id, kind));
   CREATE TABLE moods (client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, sleep INTEGER NOT NULL, energy INTEGER NOT NULL, mood INTEGER NOT NULL, PRIMARY KEY (client_id, date));
   CREATE TABLE goals (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, kind TEXT NOT NULL, unit TEXT NOT NULL, start REAL NOT NULL, target REAL NOT NULL, value REAL, due TEXT, done TEXT);
   CREATE INDEX goals_client ON goals (client_id);
   ALTER TABLE users ADD COLUMN color TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN checkin INTEGER NOT NULL DEFAULT 1;`,
]

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const raw = new DatabaseSync(path)
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA secure_delete = ON;')
  raw.exec(SCHEMA)
  for (let v = raw.prepare('PRAGMA user_version').get().user_version; v < MIGRATIONS.length; v++) {
    raw.exec('BEGIN IMMEDIATE')
    try { raw.exec(MIGRATIONS[v]); raw.exec(`PRAGMA user_version = ${v + 1}`); raw.exec('COMMIT') } catch (e) { raw.exec('ROLLBACK'); throw e }
  }
  let open = false
  const db = {
    all: (sql, ...a) => raw.prepare(sql).all(...a),
    get: (sql, ...a) => raw.prepare(sql).get(...a),
    run: (sql, ...a) => raw.prepare(sql).run(...a),
    insert(table, row) {
      const k = Object.keys(row)
      const r = raw.prepare(`INSERT INTO ${table} (${k}) VALUES (${k.map(() => '?')})`).run(...Object.values(row))
      return Number(r.lastInsertRowid)
    },
    // W środku innej transakcji należy do niej: błąd wycofuje całość
    tx(fn) {
      if (open) return fn()
      raw.exec('BEGIN IMMEDIATE'); open = true
      try { const r = fn(); raw.exec('COMMIT'); return r } catch (e) { raw.exec('ROLLBACK'); throw e } finally { open = false }
    },
    close: () => raw.close(),
  }
  // Brakujące pozycje wspólnej biblioteki dochodzą też do istniejących baz, gdy biblioteka urośnie
  const missing = (t, list) => { const have = new Set(db.all(`SELECT name FROM ${t} WHERE trainer_id IS NULL`).map((r) => r.name)); return list.filter((r) => !have.has(r[0])) }
  const ex = missing('exercises', EXERCISES), pr = missing('products', PRODUCTS)
  const old = db.get("SELECT 1 FROM products WHERE trainer_id IS NULL AND kind = ''")
  if (ex.length + pr.length || old) db.tx(() => {
    for (const [name, muscle, equipment, tip] of ex) db.insert('exercises', { name, muscle, equipment, tip })
    for (const [name, kcal, p, f, c, kind] of pr) db.insert('products', { name, kcal, p, f, c, kind, fib: FIBRE.get(name) ?? null })
    if (old) for (const [name, , , , , kind] of PRODUCTS) db.run('UPDATE products SET kind = ? WHERE trainer_id IS NULL AND name = ?', kind, name)
  })
  if (db.get('SELECT 1 FROM products WHERE trainer_id IS NULL AND fib IS NULL')) db.tx(() => { for (const [name, g] of FIBRE) db.run('UPDATE products SET fib = ? WHERE trainer_id IS NULL AND name = ?', g, name) })
  // Jednostkę ćwiczeń wspólnych podaje ich wskazówka
  for (const [unit, word] of [['s', 'sekundy'], ['min', 'minuty'], ['m', 'metry']]) db.run("UPDATE exercises SET unit = ? WHERE trainer_id IS NULL AND unit = '' AND tip LIKE ?", unit, `%Powtórzenia to ${word}%`)
  return db
}
