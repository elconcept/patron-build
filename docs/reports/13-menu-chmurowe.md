# 13 · Katalog chmurowy bez automatycznej pozycji Bielika

29 grudnia 2026 · PB-025 · [Stan początkowy 0ac9a4b](https://github.com/elconcept/patron-build/commit/0ac9a4b80f6c8eb5353767c395582f260490fbd5) · Patron `8516526`

## Decyzja właściciela i granice zmiany

29 grudnia właściciel zatwierdził ukrycie automatycznie dodanego Bielika
przy `PATRON_MODELS` z samymi modelami chmurowymi. Dopisano zgodę do
[MODELS](../../UPSTREAM-EXCEPTIONS.md). W jednorazowej kopii zmienia się
wyłącznie prezentacja w `frontend/src/app/components/assistant/ModelToggle.tsx`.
Lista mieszana, brak listy i pusta lista zachowują poprzednie zachowanie.
Zapisane ID i aliasy nadal są rozpoznawane, a jawnie wskazany lokalny
model domyślny pozostaje widoczny.

Nie zmieniono plików submodułu, adaptera Ollama, backendu, polityki wyjścia,
cen, obsługi wiadomości ani modeli pomocniczych. [Szablon dev](../../.env.example)
nie wymaga uruchomienia Ollamy. Jeśli w przeglądarce został wybrany Bielik,
użytkownik nadal widzi swój wybór i może go zmienić na model chmurowy.
Stary wybór nie przełącza się sam na chmurę.

## Błąd, rozwiązanie i przegląd

1. [Test selektora](../../tests/models.test.mjs) i [test React](../../tests/frontend/catalog.test.tsx)
   przed poprawką wykryły odpowiednio piąte i trzecie ID. Pętla przed
   aktualizacją menu zawsze dodawała grupę lokalną.
2. Pierwszy wariant ukrył pozycję. Przegląd DeepSeek Free wskazał, że
   po pustej grupie pozostaje separator. Dodatkowa asercja w otwartym
   menu wykazała dwa separatory zamiast jednego. Również pełna próba
   rozpoczęta na tej kopii przeszła zestawy upstreamu i zatrzymała się
   na nowym teście separatora.
3. [Końcowa łatka](../../changes/models.patch) zachowuje kolejność,
   licząc separatory między widocznymi grupami. Test otwiera menu
   chmurowe, mieszane i ponownie chmurowe po odświeżeniu profilu.
   Drugi niezależny przegląd nie znalazł blokad. Koordynator osobno
   wykonał testy i sprawdził oba drzewa.
4. Przed aktualizacją sumy w [kontrakcie](../../policy/contract.json)
   sprawdzono odmowę `HARDGATE: review models.patch`. Zachowano wszystkie
   dotychczasowe ścieżki i warunki kontroli. SHA-256 końcowej łatki to
   `4c48ebab92d5ccec053dd947444b8ae82ef184493293232ead54f20e5d91327c`.

## Dowody lokalne

- `node tools/guard.mjs <kopia>` w wersji poprzedniej i końcowej oraz
  porównanie `git ls-files -s` wykazały zmianę jednego pliku.
  Identyfikator obiektu Git selektora zmienił się z `fd28a4a` na `8d5ed3c`.
- Dodatkowa próba porównawcza w Node, według metody testu selektora,
  objęła 63 niepuste podzbiory sześciu ID (cztery chmury, własna Ollama
  i Bielik), brak zmiennej, ciąg pusty i same spacje. Dla każdej listy
  zbadano 10 ustawień domyślnych i 11 zapisanych wyborów. W 135 z 660
  kombinacji jedyną zmianą listy był brak automatycznego Bielika.
  Wszystkie 7260 porównań rozpoznania i wyboru dały te same wyniki.
- Dodatkowy test React z zapisanym Bielikiem otworzył menu w czterech
  stanach. Liczby pozycji i separatorów wyniosły kolejno 12 i 4 bez
  konfiguracji, 2 i 0 przy dwóch modelach lokalnych, 2 i 1 w chmurze
  oraz znów 12 i 4 po usunięciu konfiguracji. Zapisany wybór nie zniknął.
- Powtórzono [próbę obu stron czatu](11-pierwsza-wiadomosc.md) z listą mieszaną
  (19 przypadków), [chmurową](12-chmura.md) (16) oraz bez konfiguracji
  (18). Zachowanie przy opóźnieniu i błędzie profilu pozostało bez zmian.
- Końcowe `npm run verify` potwierdziło 67/67. W świeżej kopii
  `bash tools/test-patron.sh` wykonało TypeScript, ESLint, 2365 testów
  backendu, 301 testów frontendu i jeden test menu React bez błędów.
  Backend miał 14 pominiętych i 5 todo. Pozostały 135 ostrzeżeń ESLint
  oraz ostrzeżenia instalatora o Node 20 i zależnościach.

## Stan i następne kroki

Osiem rewizji zgadzało się z bieżącymi źródłami. Suma przygotowanego
drzewa receptury wynosi `98decc5af5de1872692e5ec56c31f987dee30095347a6ff60c4032503c7b87bb`.
Poza wpisem MODELS, łatką i jej sumą zmiany chronionych plików dotyczą
tylko dwóch testów. Publikacja i sprawdzenie pary należą do PB-026.

Do wycofania zachowano [manifest poprzedniej pary](https://github.com/elconcept/patron-build/blob/607cd36b2690b6d6e93629ddf77b94dd68baf005/release.json).
Odtwórz oba digesty oraz zgodną konfigurację. Ograniczenia Supabase,
wyboru pierwszej wiadomości oraz decyzji dla `eu-sparql` pozostają aktualne.
