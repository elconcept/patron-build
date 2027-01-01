# Lokalne środowisko deweloperskie

Do wdrożenia w Portainerze użyj [instrukcji instalacji](../README.md) i
[compose.yaml](../compose.yaml). Poniższe polecenia dotyczą wyłącznie
pomocniczego środowiska [compose.dev.yaml](../compose.dev.yaml).

Użyj Linux amd64, Node.js 22.13+ i Docker Engine z Compose v2 lub nowszym.
W katalogu prywatnego klonu tego repozytorium zainicjuj submoduł przez
`git submodule update --init --checkout -- patron`. Dostarcza on sprawdzony
schemat do inicjalizacji. Obie aplikacje uruchamiają się z obrazów.

## Uruchomienie wydania dev

Zaloguj Docker do prywatnego repozytorium obrazów. Przy pierwszym starcie
przekaż przez środowisko `DOCKERHUB_USERNAME` (przestrzeń nazw obrazów),
`NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` oraz
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` użyte dla tego wydania.
Ustaw `FRONTEND_URL`, jeśli interfejs ma inny origin niż lokalny port 3100.
Następnie uruchom w katalogu głównym repozytorium

```bash
node runtime/up.mjs
docker compose -f compose.dev.yaml -p patron-dev ps
```

Skrypt porównuje [manifest wydania](../release.json), osiem rewizji źródeł,
sumę receptury i trzy publiczne parametry Next. Używa wyłącznie digestów
tej pary. Niezgodność zatrzyma start. Przy wycofaniu użyj zgodnej wersji
repozytorium, obu digestów i odpowiedniego wolumenu danych. Nie uruchamiaj
innego schematu na istniejącym wolumenie.

Skrypt tworzy prywatny `.env` z prawami 0600. Zachowaj jego kopię oddzielnie
od repozytorium. Zawiera hasła PostgreSQL, Studio, MinIO i konta Patrona,
klucze JWT i szyfrowania, token testowej bramy oraz konfigurację obrazów.
Dla istniejących wolumenów potrzebny jest oryginalny plik. Nie zastępuj go
[przykładem ustawień dostawców](../.env.example). Wprowadzaj zmiany pojedynczo
w postaci `NAZWA=wartość`, bez cudzysłowów, interpolacji lub spacji.
Chroń również wynik pełnego `docker compose config` i logi usług.

## Usługi i dane

[Compose](../compose.dev.yaml) wiąże porty wyłącznie z 127.0.0.1.
Frontend używa 3100, a bezpośredni port backendu to 3101.
Na porcie 8800 działa Nginx. Przekazuje ścieżki pod `/backend/` do
Patrona po zdjęciu prefiksu, a pozostałe do Envoy dla Auth, PostgREST
i Studio. Proxy przekazuje strumienie SSE bez buforowania. Panel Studio chronią `DASHBOARD_USERNAME` i `DASHBOARD_PASSWORD`.
Baza, MinIO i Meta są dostępne w sieci Compose. Do zatrzymania bez usuwania
danych służy `docker compose -f compose.dev.yaml -p patron-dev stop`. Ponowny start wykonaj
przez launcher.

Backend korzysta z sondy `/health` wbudowanej w obraz. Brama WWW pyta
o ten sam zasób przez `/backend/health`. Obie sondy mają odstęp 30 sekund.
Przy wspólnym limicie 300 żądań w 15 minut zużywają razem około 60.
Przy diagnozie HTTP 429 sprawdź źródło odpowiedzi i nagłówki limitu.
Osobny limit wydawania klucza Repertorium opisano w sekcji o MCP.

- [Wejścia Supabase](../runtime/db/inputs.mjs) mają ustaloną rewizję
  i sumy SHA-256. Podczas inicjalizacji pustego wolumenu PG17 wykonuje
  sprawdzony kod schematu w jednej transakcji. Healthcheck i launcher
  wymagają zgodnego znacznika. Nie ma ścieżki migracji istniejącej bazy.
- PostgreSQL przechowuje fragmenty OCR, wektory E5 o wymiarze 384 oraz
  metadane grafu. Mechanizm wyszukiwania odtwarza ranking w RAM i pobiera
  zmiany przed każdym zapytaniem. Zobacz [zakres testów](reports/27-indeks-postgresql.md).
- MinIO jest kompilowany z [przypiętej rewizji](../runtime/storage/Dockerfile)
  z 15 października 2025, gdy brakuje lokalnego obrazu. Pierwszy start
  wymaga sieci i miejsca na kompilację Go. To wersja do odizolowanych prób.
  Przed zmianą rewizji sprawdź stan utrzymania, poprawki bezpieczeństwa
  i zgodność API S3. Nie wystawiaj panelu ani portu S3 publicznie.
  Konfigurator sprawdza zapis, odczyt tych samych bajtów i HTTP 403 dla
  anonimowego GET. Usuwa tylko własny obiekt próbny.
- Backend otrzymuje `AZURE_DOCUMENT_ENDPOINT` i `AZURE_DOCUMENT_KEY`
  z konfiguracji runtime. Azure dostaje obraz strony przed pseudonimizacją.
  Tesseract z językami polskim i angielskim jest zapasowym silnikiem OCR.
- Next wbudowuje trzy wartości publiczne przy budowie. CSP dopuszcza
  połączenia do originu interfejsu i API. W tej konfiguracji użyj tego samego originu dla
  Supabase oraz API z prefiksem `/backend`. Przy wydaniu HTTPS zapewnij
  zakończenie TLS przed portem 8800 oraz osobny adres interfejsu
  wskazujący na 3100. Ogranicz dostęp do portu administracyjnego.
  Skrypt sprawdza obecność wszystkich trzech wartości w zasobach Next.
  Nigdy nie umieszczaj klucza service role w zmiennej `NEXT_PUBLIC_*`.

## Próby w repozytorium

`node runtime/up.mjs --local` służy do sprawdzania zbudowanej lokalnie
pary `patron-backend:latest` i `patron-frontend:latest`. Używa projektu
`patron-local` i oddzielnego pliku `.work/local/.env`. W tym trybie
[launcher](../runtime/up.mjs) wymaga publicznej konfiguracji użytej
przy budowaniu lokalnej pary. Polecenia budowy po przygotowaniu repozytorium

```bash
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8800
export NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8800/backend
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=sb_publishable_patron_local_e2e
bash tools/build.sh
node runtime/up.mjs --local
```

Wynik lokalny nie potwierdza publikacji w Hub.

Opcja `--e2e` wybiera osobny projekt `patron-e2e` i plik `.work/e2e/.env`.
Sekrety testowe podaje się w środowisku procesu. `E2E_OPENROUTER_API_KEY`
jest sekretem jedynie kontenera free-router. Backend używa losowego tokenu
tej bramy. Do OCR wymagane są dwie zmienne Azure. Zatrzymaj poprzedni stos
przed uruchomieniem kolejnego na tych samych portach.

### Jednorazowe projekty odbioru

[Próba odbiorowa](../tests/e2e/instance.mjs) tworzy losowy projekt
`patron-e2e-…` i katalog 0700 w `.work`. Nie korzysta z konfiguracji
bieżącego stosu. W pierwszej fazie sprawdza konta i osobiste klucze
syntetyczne bez kluczy operatora. Druga używa tego samego pliku 0600,
tych samych obrazów, bazy i wolumenów. Włącza bramę OpenRouter oraz Azure.
Kontrola po każdej fazie porównuje identyfikatory kontenerów z obrazami,
utworzenie wolumenów i sumę ustawień. Przed usunięciem jednorazowego
projektu weryfikuje nazwy i etykiety Docker Compose.

W Actions kandydat pochodzi z bieżącego zatwierdzonego przebiegu na
`main`. Test wymaga obu digestów i tagu zgodnego ze źródłami, recepturą
oraz konfiguracją Next. Zwykłe `node runtime/up.mjs` nadal korzysta
z manifestu potwierdzonego wydania.

Pełny zestaw 19 kroków w ustalonej kolejności wykonuje
[runner E2E](../tests/e2e/run.mjs) (`node tests/e2e/run.mjs` w Actions lub
`node tests/e2e/run.mjs --local` na lokalnej parze). Po restarcie backendu
sprawdza bezpośrednio trwałość obrazów, operatora, pliku decyzji i ośmiu
konektorów zanim uruchomi drugi, idempotentny start. Sygnały `SIGINT` i
`SIGTERM` są obsługiwane przez cały przebieg (w tym z wyłączonym przejmowaniem
sygnałów przez Playwright): przerywają kolejne kroki, wymuszają pojedyncze
sprzątanie projektu odbiorowego, blokują zapis `e2e_proof` i ustawiają niezerowy
kod wyjścia. Błędy są ograniczane do nazwy kroku i kontrolowanego powodu bez
wycieku stosu, danych prywatnych ani kluczy; awaria sprzątania nie ukrywa
pierwotnej przyczyny błędu.

## CLIProxyAPI na hoście Dockera

**Profil dev dopuszcza chmurę dla wszystkich spraw, także objętych
tajemnicą.** Używaj danych testowych. CLIProxyAPI na tym samym hoście
może przekazać treść zewnętrznemu dostawcy. Adres proxy nie zmienia
[klasyfikacji wyjścia](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/routing/egress.ts).
Szablon używa dwóch wbudowanych ustawień Patrona.

- `ALLOW_US_PROVIDERS=true` dopuszcza cztery chmury sklasyfikowane
  jako `us-with-dpa` w czacie ogólnym i w zwykłych sprawach.
- `PATRON_ALLOW_PRIVILEGED_CLOUD=true` dopuszcza chmurę dla **każdej**
  sprawy oznaczonej `attorney_client_privileged`. To domyślna klasyfikacja
  nowych spraw. Wyłączenie indywidualnej zgody przy tej fladze nie blokuje
  transferu. W [regule dla 8516526](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/routing/decideRoute.ts)
  zgoda globalna lub indywidualna dla takiej sprawy wystarcza nawet przy
  wyłączonym `ALLOW_US_PROVIDERS`. Dotyczy to głównej bramy czatu.

Bez flag serwer domyślnie wyłącza obie zgody globalne. Osobno sprawdź zgody
poszczególnych spraw. Po zalogowaniu odczytaj `GET /api/config/egress`.
W przykładzie pola `us_providers.allowed` i `privileged_cloud.allowed`
powinny być prawdziwe. `local_model_configured` wskazuje wyłącznie obecność
`PATRON_LOCAL_MODEL`. Ten profil nie wymaga serwera Ollama ani wag modelu.
Budowanie i publikacja nie ustawiają tych zgód w obrazach.

1. Compose dodaje wpis `host.docker.internal:host-gateway`. W kontenerze `localhost` wskazuje sam kontener. Sprawdź dostęp
   z sieci backendu do portu klienta 8317. Ogranicz go do zaufanych klientów.
   Nie wystawiaj interfejsu zarządzania. Przykład używa HTTP na tym samym
   hoście. Dla połączeń przez inną sieć zastosuj zaufany endpoint HTTPS.
2. W prywatnym pliku wypełnij `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`,
   `OPENAI_API_KEY` i `OPENROUTER_API_KEY` kluczami **klienta CLIProxyAPI**.
   Ten sam token może obsługiwać kilka interfejsów, jeśli proxy tak skonfigurowano.
   Nie przekazuj klucza panelu ani kluczy chmur. Puste pole operatora
   pozwala Patronowi użyć zapisanego klucza użytkownika i wysłać go na
   skonfigurowany adres. Przed zmianą celu sprawdź źródło każdego klucza.
3. Porównaj `PATRON_MODELS` z katalogiem proxy. `GET /v1/models` korzysta
   z `Authorization: Bearer …` albo `x-api-key`, a `GET /v1beta/models`
   z `x-goog-api-key`. W przypadku OpenRouter usuń przy porównaniu pierwszy
   prefiks `openrouter/`. Obecność ID w katalogu nie potwierdza dostępności
   inferencji. Sprawdź osobno [modele pomocnicze](#tabele-tytuły-i-klucze).

## Zmiana modeli bez przebudowy

Edytuj wygenerowany `.env` i powtórz polecenie uruchomienia. Compose
odtworzy usługi ze zmienioną konfiguracją. Sam restart nie odczytuje
pliku ponownie. Zalogowany klient pobiera identyfikatory przez
`GET /user/profile` po odświeżeniu strony.

`PATRON_MODELS` to rozdzielone przecinkami ID z prefiksami `claude-`,
`gemini-`, `gpt-`, `openrouter/vendor/model` lub `ollama/[namespace/]model[:tag]`.
Przykład znajduje się w szablonie. Sprawdź dostępność modeli u dostawcy.
Duplikaty, puste elementy lub nierozpoznane ID blokują start. Brak lub
pusta lista przywraca katalog upstreamu z Bielikiem. Po poprawnym odczycie
profilu lista złożona wyłącznie z modeli chmurowych nie dostaje automatycznej
pozycji Bielika w menu czatu. Do tego czasu może być widoczny
katalog wbudowany. Lista z wpisem `ollama/…` zachowuje grupę lokalną.

`PATRON_DEFAULT_MODEL` ustala domyślny model **czatu**. Podaj jedno poprawne
ID. Działa też bez listy. Gdy na liście brakuje wybranego modelu, dołącza
on do menu. Brak lub puste ustawienie zachowuje
`openrouter/google/gemini-3-flash-preview`, niezależnie od kolejności CSV.
Ważny zapisany wybór użytkownika ma pierwszeństwo. Jawnie ustawiony
domyślny model lokalny pozostanie w menu. Wcześniej zapisany Bielik może
pozostać wybrany nawet po ukryciu go na liście. Na hoście bez Ollamy
wybierz wtedy dostępny model chmurowy. Ukrycie opcji nie uruchamia
automatycznej zmiany dostawcy.

### Pierwsza wiadomość

**Zaczekaj na poprawną odpowiedź `GET /user/profile` i sprawdź wybrany model
przed wysłaniem tekstu.** W [sprawdzonym wydaniu](reports/11-pierwsza-wiadomosc.md)
przy wolnym odczycie profilu formularz może wpisać do pierwszej wiadomości
ID OpenRouter z upstreamu. Dotyczy to też własnych ID GPT, Claude lub Ollama,
które frontend rozpoznaje dopiero po wczytaniu katalogu. Po błędzie profilu interfejs może mylnie wskazać
brak klucza. Najpierw sprawdź profil.

Gotowe pytania na ekranie początkowym pomijają pole `model`. Backend stosuje
wtedy domyślny model czatu, nawet gdy w selektorze widnieje inny zapisany
wybór. Wymóg lokalności sprawdź osobno dla każdego rodzaju operacji.

Katalog steruje menu. Zachowano oryginalne ID, aliasy, reguły dostępu
i cennik. Katalog nie ogranicza uprawnień API. Przed usunięciem własnego
ID zmień zapisane wybory. Jeśli Patron przestanie rozpoznawać zapisane ID,
może użyć modelu domyślnego, także od innego dostawcy.

### Tabele, tytuły i klucze

`PATRON_DEFAULT_MODEL` nie zmienia [reguł dla zadań pomocniczych](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/lib/userSettings.ts).
Sam lokalny wybór czatu nie gwarantuje lokalności tych zadań.

- **Tabele.** Dla nowego profilu [schemat PostgreSQL](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/schema.sql#L21)
  zapisuje `gemini-3-flash-preview`, czyli bezpośrednie Gemini. Rozpoznawany
  zapis w profilu ma pierwszeństwo. Przy jego braku lub nieznanym modelu
  kod używa `openrouter/google/gemini-3-flash-preview`. Porównaj dokładne
  ID z katalogiem proxy. Jeśli brakuje `gemini-3-flash-preview`, w ustawieniach
  konta wybierz dla tabel dostępny model i potwierdź zapis w profilu.
  Menu tabel w tej wersji pokazuje grupy Anthropic, Google i OpenAI.
  `gemini-3-flash` oraz `openrouter/google/gemini-3-flash-preview` to inne ID.
- **Tytuły.** Gdy [obsługa tytułu czatu](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/backend/src/routes/chat.ts#L406-L447)
  rozpozna rozmowę Ollama albo brama zablokuje wyjście, tytuł powstaje
  z pierwszych 60 znaków wiadomości. W schemacie `8516526` brakuje
  `chat_messages.model`, więc bez ID w żądaniu nie można polegać na
  rozpoznaniu Ollama z historii. Przy wyborze modelu pomocniczego
  obecność klucza Gemini powoduje wybór
  `openrouter/google/gemini-3-flash-preview`, wymagającego klucza OpenRouter.
  Bez klucza Gemini kod sprawdza kolejno OpenAI (`gpt-5.4-nano`) i Claude
  (`claude-haiku-5-5`). Bez tych trzech kluczy wraca do modelu OpenRouter.
- **Klucze.** Dla danego dostawcy wartość z env operatora ma pierwszeństwo
  przed kluczem użytkownika. Przy ustawionym `OPENROUTER_API_KEY` próba
  zmiany go w interfejsie daje HTTP 409. Nowy schemat Compose pozwala
  zapisywać klucze osobiste wszystkich czterech dostawców.

### Adresy czterech adapterów

Przy własnym proxy pozostaw prefiksy w obu zmiennych modeli. Patron dobiera
adapter i klucz na podstawie ID. Do Anthropic i OpenAI trafia pełne ID,
np. `claude-example` lub `gpt-example`. Gemini dostaje `gemini-example`
w ścieżce. Dla `openrouter/vendor/model` adapter wysyła `vendor/model`.
Zmiana bazy URL nie tłumaczy protokołu, formatu autoryzacji ani aliasów
proxy. Zapewnij obsługę odpowiedniego interfejsu po stronie bramy.

| Zmienna backendu | Przykład bazy | Ścieżka dodawana przez adapter lub SDK |
|---|---|---|
| `ANTHROPIC_BASE_URL` | `http://host.docker.internal:8317` | `/v1/messages` |
| `GOOGLE_GEMINI_BASE_URL` | `http://host.docker.internal:8317` | `/v1beta/models/…:generateContent` lub `:streamGenerateContent` |
| `OPENAI_BASE_URL` | `http://host.docker.internal:8317/v1` | `/responses` |
| `OPENROUTER_BASE_URL` | `http://host.docker.internal:8317/v1` | `/chat/completions`, `/credits` |

W [sprawdzonej konfiguracji CLIProxyAPI](reports/12-chmura.md) żądanie
`GET /v1/credits` zwróciło 404. Patron zwraca wtedy brak danych o saldzie.
Czat używa osobnej ścieżki. Nie kieruj klucza klienta proxy do zewnętrznej
usługi, żeby odczytać saldo.

Wskazuj tylko zaufane cele HTTP(S) bez poświadczeń, parametrów i fragmentu.
Końcowe ukośniki są usuwane. Pominięcie zmiennych zachowuje adresy upstreamu.
Do wskazanej usługi trafią żądania i klucze dostawcy. Operator odpowiada za
zgodność adresu z regułami przetwarzania danych.

## Obsługa decyzji operatora dla MCP

Na 8516526 sześć serwerów rejestruje 22 narzędzia bez udziału operatora.
W samodzielnym Compose [konfigurator](../runtime/connectors.mjs) włącza
Repertorium w czacie przez API edycji PL. Patron pobiera klucz instalacji.
Przy ponownym starcie aktywne ustawienie pozostaje bez zmian.
Gdy Repertorium wyczerpie limit wydawania kluczy dla adresu IP,
uruchomienie zwraca błąd HTTP 429 i czas oczekiwania z Retry-After.
Pozostaw wolumeny i powtórz polecenie startu po wskazanym czasie.
Usługi mogą już działać, ale odbiór wymaga wszystkich ośmiu konektorów. Do czatu
wchodzą wyłącznie search_law, get_document, get_citations i trace_history.

Po skanie oba konektory wymagają human_review. eu-sparql zgłasza pole
license w opisie search_gdprhub. Repertorium pochodzi spoza wbudowanej
listy i ma sześć opisów narzędzi z polami spoza schematów wejścia.
Konfigurator porównuje oba skróty definicji, źródła i rozpoznane
ostrzeżenia przed zatwierdzeniem przez API operatora. Brak skanu,
decyzja denied lub zmiana definicji zatrzymuje start. Sprawdź aktualne
definicje i uzyskaj zgodę właściciela na nowy zakres.

Patron zapisuje decyzję w audycie, a następnie gatewayApproval w pliku
`/home/patron/.patron/mcp-servers.operator.json`. Ten plik zawiera też
adres z kluczem instalacji. Chroń wolumen patron-home razem z zapisanym
tam mcp-drift-baseline.json. Akceptacja wchodzi w życie po restarcie
backendu i podlega ponownemu sprawdzeniu. Budowa obrazu i próby bez
sieci nie zapisują takich decyzji.
