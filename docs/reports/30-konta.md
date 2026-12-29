# 30 · Konta środowiska dev

29 grudnia 2026 · PB-033 · [podstawa](https://github.com/elconcept/patron-build/commit/17c492f25fd319e3b8f2ea634d3fc7b5878adf1b)

Przed próbą GoTrue zwrócił pustą listę kont. [Konfigurator](../../runtime/accounts.mjs)
sprawdził panel administracyjny Supabase Studio chroniony przez Basic Auth
w Envoy. Założył potwierdzone konto Patrona przez GoTrue Admin i zalogował
je hasłem. Adres z prywatnego pliku jest na liście Operatorów backendu.
Po ponownym uruchomieniu konfigurator loguje tę samą osobę.
Nie nadpisuje haseł istniejących użytkowników.

Zlecenia dla GLM i Muse Ember zakończyły się odpowiednio po nieudanych
ponowieniach i na limicie darmowych wywołań. Koordynator napisał
i wykonał [próby integracyjne](../../tests/e2e/accounts.mjs).

- Bez sesji Studio i profil Patrona zwróciły 401. Po zalogowaniu zwróciły
  200. Rola Operatora otrzymała 200 na stan bramy eu-sparql, a drugie
  konto 403. Oba konta odczytały trzy skille.
- Bezpośrednie zapytania do user_profiles i installed_skills przez
  PostgREST zwróciły 401 dla anon i 403 dla authenticated z kodem 42501.
  Zapis nazwy i modelu tabel zmienił wyłącznie edytowany profil.
- Tymczasowe konto zapisało cztery odrębne klucze syntetyczne. Sprawdzono
  ich źródło, brak wartości w odpowiedziach oraz usunięcie. Nieznany
  dostawca zwrócił 400. Nie wysyłano kluczy do chmur.
- Powtórzono próby po stop i ponownym starcie Compose. W bazie pozostał
  ten sam jeden użytkownik, jeden profil i zero kluczy. npm run verify
  przeszedł 114 testów. Dysk zachował 24 GiB wolnego.

Próby wykonano lokalnie. Następny etap włącza ten konfigurator do
wspólnego startu, ustawia dostęp z przeglądarki i potwierdza decyzje
MCP. Nie ma jeszcze nowej publikacji.
