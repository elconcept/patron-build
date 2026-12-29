# 27 · Indeks serwerowy w Supabase

29 grudnia 2026 · PB-050 · [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b)
· [poprzedni etap](https://github.com/elconcept/patron-build/commit/147c422)

## Problem i zakres

W trybie serwerowym indeksator zapisywał fragmenty do lokalnego SQLite,
a odczyty OCR dla czatu, cytatów i tabel pytały o nie przez PostgREST.
Zgodnie z PG-INDEX nowa baza Compose przechowuje tekst, strony, pozycje
i wektory E5 w doc_chunks oraz metadane grafu i zdarzeń w doc_search_state.
Wymiana indeksu blokuje wiersz dokumentu i wykonuje jedną transakcję.
Obie tabele mają RLS i klucz obcy z usuwaniem kaskadowym. Pozostawiono
odziedziczone uprawnienia. Trzy odczyty i algorytmy rankingu upstreamu
są niezmienione. Submoduł pozostał czysty.

Patron nadal oblicza ranking przez FTS5, sqlite-vec i graf. Na serwerze
odtwarza te struktury w pamięci, a przed kolejnym zapytaniem pobiera
spójną listę zmian i usunięć z PostgreSQL. Nie powstaje drugi trwały
indeks. Pierwsze zapytanie wymaga wczytania całego korpusu i dodatkowego
RAM. Wyszukiwania są wykonywane kolejno w obrębie procesu. Nie mierzono
wydajności na dużej liczbie dokumentów.

## Weryfikacja lokalna

- Test obrazu przygotowany z udziałem DeepSeek V4.1 Flash Free, rozszerzony
  i uruchomiony ponownie przez koordynatora. Etapy index, retrieve i cleanup
  w [teście](../../tests/image/server-index.cjs) działają w backendzie przy
  wykluczonej ścieżce do pliku SQLite. Dwa dokumenty zaindeksowane dwa razy
  dały trzy fragmenty i trzy wektory po 384 współrzędne. Rozpoznane sygnatury,
  odwołanie CELEX i roszczenie uruchomiły również graf i zdarzenia.
- Po zatrzymaniu i ponownym starcie całego Compose zachowano tożsamość
  tabeli, trafienie parafrazy wyłącznie po wektorze, BM25 i ranking hybrydowy.
  Kolejność i punktacja zgodziły się z oryginalnym trybem desktopowym
  na tej próbce. Dwa zapytania równoległe zwróciły zgodne wyniki.
- Przy rozgrzanej pamięci ponowne indeksowanie zmieniło wyszukiwany
  numer. Po usunięciu dokumentów znikły trafienia, fragmenty i metadane.
  [Próba SQL](../../tests/image/server-index.sql) potwierdziła zachowanie
  poprzedniego wektora po odrzuceniu zapisu o złym wymiarze.
- Budowa obu obrazów i siedmiu MCP przeszła. Sonda offline bada oddzielnie
  silnik pamięciowy. W tools/test-patron.sh przeszło 2365 testów backendu,
  301 frontendu i jedna próba React. Backend ma 14 pominiętych i 5 TODO.
  TypeScript przeszedł, ESLint zgłosił 135 ostrzeżeń i zero błędów.
  npm run verify w katalogu roboczym zaliczył 108 prób, w tym dwie
  przygotowane dla PB-032 oraz odmowę dodatkowej zmiany kodu indeksu.

## Dalej

To wyniki lokalne. Do wykonania są uruchomienie z kontami, przesłanie
prawdziwego skanu przez aplikację i odbiór E2E dokładnej pary z Hub.
Receptura nadal wymaga niezależnego zatwierdzenia. Nie wykonano migracji,
publikacji ani zmian na docelowym serwerze.
