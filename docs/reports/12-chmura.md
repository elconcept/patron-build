# 12 · Profil dev z czterema chmurami i CLIProxyAPI

29 grudnia 2026 · PB-024 · [Patron 8516526](https://github.com/matematicsolutions/patron/commit/85165264719ec9ba2d8bba3246323671fa19810b) · [Wydanie odniesienia](08-wydanie-dev.md)

Właściciel wybrał dla dev obie natywne zgody, również dla wszystkich spraw
objętych tajemnicą. [Szablon](../../.env.example) kieruje cztery adaptery
do portu klienta CLIProxyAPI na hoście Dockera. Wybór domyślny w przykładzie
odpowiada modelowi czatu upstreamu, aby ograniczyć różnicę w czasie odczytu
profilu. [Instrukcja uruchomienia](../runtime.md#cliproxyapi-na-hoście-dockera)
obejmuje mapowanie hosta i wymagania dla kluczy. Zmiany dotyczą konfiguracji
przykładowej. Bez ingerencji w kod, ochronę danych, serwer, SQL i sekrety.

## Znaczenie zgód

Przegląd DeepSeek Free porównano z rzeczywistym `guardEgress` lokalnego
obrazu `e86f9dcae67a`. Dla każdej kombinacji flag, pięciu kontekstów
i czterech modeli z szablonu sprawdzono decyzję, klasyfikację, `us-with-dpa`
i brak zastępczego modelu lokalnego. Razem 80 zgodnych wyników.
Do odtworzenia uruchom Node w backendzie z `--network none`. Przekaż
do `guardEgress({db,projectId,model})` brak projektu albo atrapę odpowiedzi
`projects` z klasyfikacją `client_general`, `attorney_client_privileged`
bez zgody, z `cloud_consent=true` lub z błędem odczytu.

| US | Globalna dla tajemnicy | Czat ogólny i zwykła sprawa | Tajemnica bez osobnej zgody lub błąd odczytu | Tajemnica z indywidualną zgodą |
|---|---|---|---|---|
| Wył. | Wył. | Blokada | Blokada | Zgoda |
| Wył. | Wł. | Blokada | Zgoda | Zgoda |
| Wł. | Wył. | Zgoda | Blokada | Zgoda |
| Wł. | Wł. | Zgoda | Zgoda | Zgoda |

W [kodzie](../../patron/backend/src/lib/routing/decideRoute.ts) decyzja dla
tajemnicy zapada przed sprawdzeniem strefy US. Część komentarzy opisuje
dodatkowy warunek, którego ta gałąź nie sprawdza. Przy błędzie odczytu
klasyfikacji Patron przyjmuje tajemnicę, więc globalna zgoda nadal działa.
Wyniki odnoszą się do bramy pojedynczego wywołania czatu.

## Testy aplikacji

- W kontenerze bez sieci zewnętrznej przekazano `--env-file .env.example`,
  cztery różne syntetyczne klucze i `--add-host host.docker.internal:127.0.0.1`.
  Atrapy Auth i PostgREST działały na porcie 8000, a czterech API na 8317
  tego samego kontenera. Zastosowano formaty odpowiedzi strumieniowych
  z [testu adapterów](../../tests/image/providers.cjs). Sprawdzono rzeczywiste
  `GET /api/config/egress`, `GET /user/profile` i źródła kluczy.
- `POST /chat` otrzymał po jednym żądaniu dla każdego modelu i jedno bez ID,
  w czacie ogólnym i w sprawie chronionej bez zgody indywidualnej. Wszystkie
  10 strumieni zwróciło oczekiwany tekst. Potwierdzono ścieżki, ID i nagłówki
  oraz 10 zdarzeń `llm_route` z właściwym modelem i powodem. Po wyłączeniu
  obu flag osiem prób z jawnym ID zwróciło `egress_blocked`. Atrapa dostawców
  nie otrzymała żadnego żądania.
- `PATCH /user/profile` odrzucił nieznane ID kodem 400. Po zapisie
  `gemini-3-flash` dla tabel odczyt zwrócił tę wartość bez zmiany modelu
  czatu. Przy czterech kluczach i wskazaniu GPT w żądaniu tytułu backend
  użył OpenRouter zgodnie z regułą pomocniczą.
- [Próbę pierwszej wiadomości](11-pierwsza-wiadomosc.md) powtórzono
  z listą `gpt-one,claude-ci` i domyślnym `claude-ci`. Wszystkie 16 prób
  React potwierdziło przewidywany wynik. Przed odpowiedzią profilu formularz
  może wybrać OpenRouter także dla zapisanych własnych ID GPT i Claude.
  Po sukcesie respektuje ich wybór, po HTTP 500 zgłasza brak klucza.
  Gotowe pytania pomijają ID. Nie wprowadzano dodatkowej blokady formularza.

## Rzeczywisty interfejs proxy i ograniczenia

Z kontenera z mapowaniem `host-gateway` uzyskano HTTP 200 na ścieżce głównej.
Bez klucza cztery ścieżki modeli odrzuciły puste żądania kodem 401. Odczyty
katalogów trzema rodzajami nagłówków autoryzacji zakończyły się kodem 200.
Zweryfikowano obecność przykładowych ID po uwzględnieniu prefiksu OpenRouter.
Nie wywoływano prawdziwej inferencji. Katalog nie gwarantuje działania modelu.

Domyślnego ID tabel z nowego profilu nie było w katalogu pod tą samą nazwą.
Sprawdź model tabel w ustawieniach konta. `GET /v1/credits` zwróciło 404.
Próba SDK z identycznym błędem w atrapie dała `null` i działające strumienie.
Nie przekierowano klucza do innej usługi.

## Stan i następne kroki

`npm run verify` zakończyło się wynikiem 66/66. Osiem SHA nadal odpowiadało
bieżącym gałęziom. Nie zmieniono receptury ani obrazów. Pozostają
[ograniczenia świeżego Supabase](10-supabase.md). PB-025 obejmuje zgodę
na ukrycie automatycznej pozycji Bielika. PB-026 zweryfikuje kolejną parę.
PB-023 czeka na rzeczywiste wywołanie harmonogramu GitHub.
