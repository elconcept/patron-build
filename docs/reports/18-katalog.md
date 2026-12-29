# 18 · Katalog funkcji serwerowych

29 grudnia 2026 · PB-029 · [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b)

## Wynik porównania

Zadanie inwentaryzacji zlecono DeepSeek V4.1 Flash Free. Po przeglądzie
ograniczono kontrolę do zestawów używanych w testach. Usunięto zależność
wyniku od wersji aplikacji i sztywnego SHA, ponieważ repozytorium śledzi
bieżące źródła. Sprawdza je oddzielnie mechanizm [źródeł](../../tools/sources.mjs).

Porównano wynik `node runtime/inventory.mjs` z wykonaniem tego samego
[skryptu](../../runtime/inventory.mjs) przez `node --input-type=module - --image`
w izolowanym backendzie `e86f9dcae67a`. Wyniki identyczne. Dwanaście
prób z usunięciem, dodaniem lub wyzerowaniem pozycji w każdym z czterech
zbiorów zakończyło się oczekiwaną odmową.

- Trzy wbudowane etapy redakcji to recenzent, adwokat i pisz-po-ludzku.
- Cztery wbudowane przepływy asystenta to lista warunków, analiza kredytu,
  umowa wspólników i analiza akt karnych. Frontend ma też 11 szablonów tabel.
- Bundler serwerowy obejmuje saos, nsa, isap, krs, eu-sparql, eu-compliance
  i eureka. Próba [MCP](../../tests/image/mcp.cjs) sprawdziła korpus UE
  i uruchomiła siedem procesów. Przed akceptacją eu-sparql zarejestrowano
  22 narzędzia.
- Repertorium aktywuje Operator w edycji PL przez wbudowane API. W czacie
  dopuszczone są search_law, get_document, get_citations i trace_history.
  verify_citations ma odrębną ścieżkę. Obie operacje zatwierdzania wymagają
  sesji i roli Operatora.

## Problem i dalsze sprawdzenia

Odczyt biblioteki przez GET /skills zależy od tabeli installed_skills.
W źródłowym schema.sql brakuje jej definicji zawartej w skrypcie 011.
Sprawdzenie katalogu w pamięci nie potwierdza jeszcze działania API.
PB-034 i PB-035 obejmują autoryzację, skan i ponowny start. PB-040 i
PB-041 wymagają rzeczywistego wykonania. Nie przyznano uprawnień, nie
wysyłano dokumentów i nie zmieniono wydanych obrazów.
