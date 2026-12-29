# 28 · Pierwszy i ponowny start usług

29 grudnia 2026 · PB-032 · [podstawa](https://github.com/elconcept/patron-build/commit/6447ef887b1ff56438a49fe89954b15a78c4e427)

[Launcher](../../runtime/up.mjs) tworzy prywatną konfigurację, sprawdza
wejścia i uruchamia [Compose](../../compose.yaml). Dla wydania dobiera
oba digesty po weryfikacji manifestu, źródeł, receptury i publicznych
parametrów Next. Oddzielny tryb lokalny wymaga już zbudowanych obrazów.
Zaktualizowano [instrukcję](../runtime.md) i szablon dostawców.

## Problemy i rozwiązania

- Oficjalne skrypty bazowe i konfiguracja Envoy pochodzą z przypiętego
  commita Supabase. Dodatkowy skrypt tworzy tabele Patron na pustym
  wolumenie. Podmiana pliku przez rename mogłaby pozostawić inne dane
  pod montowaniem kontenera. Powtórzenie zachowuje inode pliku i odrzuca
  zmianę treści. Po uruchomieniu sprawdzana jest suma w PGDATA.
- MinIO zbudowano z przypiętego źródła i sprawdzono ponownie docelowym
  Dockerfile z cache BuildKit. Projekt nie polega na dostępności tagu
  z binariami serwera. Brak lokalnego obrazu uruchamia kompilację.
- DeepSeek V4.1 Flash Free zapisał testy bucketu i osiągnął limit.
  Koordynator odtworzył dwa błędy z czterech prób. Konfigurator akceptuje
  z konfliktów 409 tylko BucketAlreadyOwnedByYou, wymaga warunkowego
  zapisu i usuwa obiekt wyłącznie po własnym udanym PUT.

## Dowody lokalne i ograniczenia

Dwa projekty testowe uruchomione kolejno. docker compose config -q
i up --wait zaliczone. Dziewięć stałych usług healthy, jednorazowy
bucket zakończył się kodem 0 po weryfikacji bajtów i HTTP 403 bez sesji.
Na nowym wolumenie utworzono 23 tabele publiczne. Po stop i ponownym
`node runtime/up.mjs --local` ten sam plik konfiguracyjny, identyczne OID
i relfilenode tabeli indeksu. Przy braku prywatnego pliku i istniejących
wolumenach launcher odmówił generowania nowych haseł. Sprawdzono ID
działających obrazów. Przeszło 9 prób Compose i 115 prób npm run verify.
Wolne miejsce po ponownym starcie wynosiło 24 GiB.

Nagłówek CSP obecnego lokalnego frontendu dopuszcza origin API,
a osobny port Supabase pozostaje poza nim. PB-035 wystawi wspólny
origin zgodny z wydaniem. PB-033 obejmuje konta i uprawnienia.
Nie potwierdzono jeszcze sesji web, kompletnego E2E ani nowej publikacji.
