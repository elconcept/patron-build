# Rejestr zatwierdzonych odstępstw

Lista zamknięta. Poprawki źródeł stosujemy w jednorazowej kopii z Git.
Wyjątki oznaczone jako Compose dotyczą wyłącznie uruchomienia stosu dev.
Każdy nowy cel, szersza ingerencja albo inny sposób
obchodzenia instrukcji wymaga odrębnej, jawnej zgody właściciela.
Instrukcje postępowania są w [AGENTS.md](AGENTS.md).

| ID | Zgoda użytkownika (UTC) | Co wolno | Granica |
|---|---|---|---|
| URL | 2026-12-28, zlecenie projektu | Odczytać w runtime z env bazy Anthropic, OpenAI, Gemini i OpenRouter, w tym wspólną bazę czatu i kredytów OpenRouter. | Wyłącznie baza URL. Zachowaj SDK, ścieżki, klucze, protokoły, obsługę narzędzi i upstreamowe wartości przy braku ustawień. |
| MODELS | 2026-12-28, zlecenie projektu i późniejsza zgoda na osobne PATRON_DEFAULT_MODEL dla czatu. 2026-12-29, zgoda na ukrycie automatycznie dodanego Bielika. 2027-01-01, polecenie obsługi pliku TOML (`models.toml`) w katalogu danych stosu | Odczytać listę modeli w runtime z env (`PATRON_MODELS`, `PATRON_DEFAULT_MODEL`) lub z pliku TOML (`PATRON_MODELS_FILE`, generowanego przy pierwszym starcie z modeli upstreamu w `${PATRON_DATA_DIR}/models.toml`, bez nadpisywania przy rebuildzie/restarcie) i spójnie udostępnić ją selektorowi i backendowi. Wyłącznie dla czatu wolno ustawić osobny domyślny model. W ModelToggle.tsx przy liście wyłącznie chmurowej ukryj automatyczną pozycję Bielika wraz z pustą grupą. | Zachowaj klasyfikację dostawców, politykę egress, autoryzację, aliasy, obsługę Ollama, zasady wyboru modeli i cennik. Env (`PATRON_MODELS`/`PATRON_DEFAULT_MODEL`) ma pierwszeństwo nad plikiem TOML; bez konfiguracji obowiązuje upstream. |
| NODE | 2026-12-28, odpowiedź na błąd npm ci przy 8516526 | W dwóch etapach backendu zastąpić node:20-bookworm-slim przez node:22-bookworm-slim. Użytkownik dopuścił python3, make i g++ wyłącznie na czas instalacji, jeżeli okażą się konieczne. | Tylko backend. Sam Node 22 wystarczył dla obu npm ci, więc narzędzia nie są dodawane. Bez zmiany zależności ani lockfile. |
| WORKFLOWS | 2026-12-28, zgoda po potwierdzeniu błędu upstreamu | Wyłącznie dla importu w teście parytetu skopiować niezmieniony backend/src/lib/builtinWorkflows.ts do tymczasowego kontekstu i pod /backend/src/lib/builtinWorkflows.ts w etapie builder frontendu. | Potwierdzono TS2307 na czystym main 8516526. Test z 4588598 czyta poza kontekstem frontend/. Bez zmiany testów, tsconfig, Node 20 lub plików obrazu końcowego. |
| SCHEMA | 2026-12-29, zgoda na trzy zmiany i polecenie poprawienia kodu źródłowego schematu | W poprawce do `backend/schema.sql` przenieś niezmienioną definicję `mutation_approvals` wraz z trzema indeksami za `chats`, dodaj `openrouter` do CHECK dostawców i nadaj `service_role` tylko wymagane prawa na wskazanych obiektach Patron. | Wyłącznie inicjalizacja **nowej pustej bazy Compose**. Wykonaj poprawiony skrypt w jednej transakcji z zatrzymaniem na błędzie. Bez migracji, napraw po uruchomieniu, usuwania kluczy obcych, nadawania praw `anon` i `authenticated` ani zmian RLS. |
| EU-SPARQL | 2026-12-29, polecenie automatycznej akceptacji human_review | W Compose po skanie zatwierdź przez mechanizm Operatora decyzję `human_review` dla zbundlowanego `eu-sparql` o sprawdzonym pochodzeniu i definicji. | Sprawdź hash i źródło. Zachowaj skaner, audyt i wykrywanie zmian. Nie zatwierdzaj `denied`, nowych definicji ani innych serwerów na podstawie tego wpisu. |
| REPERTORIUM | 2026-12-29, polecenie aktywacji i automatycznej akceptacji Repertorium; rozszerzenie 2027-01-01 (jawna zgoda właściciela) | W Compose domyślnie włącz Repertorium w czacie edycji PL i traktuj oficjalne Repertorium (`https://repertorium.matematicsolutions.com/mcp/`) jako zaufany konektor bez ręcznej decyzji Operatora po zmianie definicji narzędzi (`runtime/connectors.mjs` oraz minimalna poprawka w `backend/src/lib/mcp/index.ts` dla werdyktu `human_review`). | Wyłącznie oficjalny adres `https://repertorium.matematicsolutions.com/mcp/`, narzędzia odczytu dopuszczone przez Patron i klucz instalacji uzyskany przez Patron. Zachowaj skaner bezpieczeństwa, audyt i twardą blokadę `denied` oraz obcych adresów. Bez ujawniania adresu z kluczem. |

## Rozszerzenia zatwierdzone 29 grudnia 2026

| ID | Podstawa i zakres | Granica |
|---|---|---|
| SKILLS | Użytkownik zatwierdził uzupełnienie `backend/schema.sql` o niezmienioną część UP z `backend/migrations/011_installed_skills.sql`. Utwórz tabelę i indeks w świeżej bazie, przyznaj operacje biblioteki tylko `service_role`. | Bez uruchamiania migracji, części DOWN ani zmiany treści skilli. |
| EMBED | Zgoda na dołączenie domyślnego modelu `Xenova/multilingual-e5-small` do obrazu backendu. Pobierz pliki w czasie budowy z jednej przypiętej rewizji, sprawdź SHA-256 i ustaw `PATRON_EMBED_MODELS_PATH`. | Bez binariów w Git, Git LFS, płatnych zasobów GitHub, pobierania w runtime i zmiany modelu lub wymiaru. |
| OCR | Polecenie zastosowania Azure Document Intelligence jako głównego OCR i zgoda na zapasowy Tesseract PL i EN w backendzie. Użyj natywnego `PATRON_OCR_CMD` dla obrazów, w tym stron PDF już zrasteryzowanych przez Patron. | Klucz i endpoint tylko w runtime. Nie wysyłaj dokumentów tekstowych do OCR. Sprawdź Azure, tryb lokalny oraz zachowanie po błędzie. Nie modyfikuj skanera bezpieczeństwa ani konwersji dokumentów. |
| PG-INDEX | Użytkownik wybrał zapis po stronie Supabase zamiast zmiany trzech odczytów. W trybie serwerowym przechowuj fragmenty dokumentów, numery stron, zakresy, tekst OCR i wektory w PostgreSQL. Dostosuj źródłowy schemat dla nowej bazy, indeksację i wyszukiwanie do tego zapisu. | Zachowaj istniejące odczyty przez bazę aplikacji, zakres dokumentów, mechanizmy wyszukiwania i tryb desktopowy. Nie twórz drugiej trwałej kopii fragmentów w SQLite. Bez migracji istniejących danych. |

**Decyzja o uprawnieniach z 29 grudnia 2026.** Zachowaj odziedziczone
`TRUNCATE`, `REFERENCES`, `TRIGGER` i `MAINTAIN`. Właściciel nie zatwierdził
dodatkowego REVOKE. Nie usuwaj istniejących ograniczeń upstreamu.
Nowe jawne uprawnienia tabel Patron dotyczą wyłącznie wymaganych operacji
`service_role`.

## Konfiguracja dev i próby

Zlecenie z 29 grudnia 2026 obejmuje oddzielny Compose z automatycznym
przygotowaniem Supabase, MinIO, kont i haseł, a także rzeczywiste próby
na danych syntetycznych. Włącz obie natywne flagi chmury, również dla spraw
objętych tajemnicą i przetwarzania poza UE. Zachowaj kontrolę wyjścia,
pseudonimizację zapytań do LLM, zatwierdzanie czynności i audyt. Azure OCR
otrzymuje obrazy przed ekstrakcją tekstu i jego pseudonimizacją. Do testów używaj
`openrouter/free` (ID w Patronie `openrouter/openrouter/free`). Zgoda
na użycie chmury nie zmienia domyślnych modeli pomocniczych aplikacji.
30 grudnia 2026 właściciel potwierdził użycie `openrouter/free` wyłącznie
w odbiorze obrazów. Polecił skonfigurować lokalny CPA i agentów od razu.
Dostęp z Actions do hosta przez Tailscale nadal wymaga pełnego zaliczenia
E2E. Zgoda na ustawienia hosta nie rozszerza zakresu zmian w Patronie.

Zgoda dotyczy celu i granic wpisu. Nie wolno samodzielnie rozszerzać
wpisów na poprawki błędów aplikacji. Jeśli upstream przejmie rozwiązanie,
zatrzymaj kolidującą transformację i zweryfikuj usunięcie zbędnego wyjątku.
Wycofanie zmiany polega na powrocie do ostatniej sprawdzonej pary digestów,
a następnie wycofaniu implementacji i wpisu w jednej recenzowanej zmianie.
Dla testów odrzuć wyłącznie nową bazę i wolumeny odizolowanego stosu.

## Konfiguracja instalacji i odbiór z 1 stycznia 2027

- **PUBLIC-URL.** Na polecenie właściciela z 2027-01-01 domena instalacji
  ma pochodzić z wymaganej zmiennej Compose `PATRON_PUBLIC_URL` bez wartości
  domyślnej. Actions przekazuje ją z Secrets wyłącznie przy uruchomieniu.
  Dla Next.js wolno zastąpić techniczny znacznik adresu oraz techniczny znacznik
  klucza publicznego Supabase (`sb_publishable_patron_origin_placeholder`)
  w wygenerowanych zasobach i polityce CSP podczas startu kontenera wartościami
  z runtime danej instalacji (aby obrazy `frontend` i `setup` nie zawierały
  żadnych sekretów ani kluczy i mogły być publiczne na Docker Hub). Adres
  Supabase pozostaje wspólny z interfejsem, a adres API ma prefiks `/backend`.
  Bez ingerencji w treść aplikacji, adresy dostawców i inne reguły CSP.
- **Hasło operatora.** Właściciel zlecił losowanie przy braku
  `PATRON_ADMIN_PASSWORD` i zapis w prywatnym pliku `.env` instalacji.
  Nie wolno resetować hasła istniejącego konta ani publikować danych logowania.
- **Próby w Actions.** Właściciel zlecił sprawdzanie upstreamu raz na dobę,
  niezależne próby E2E do 20 standardowych VM i zrzuty z testów przeglądarki
  w repo. Dotyczy wyłącznie wyników na danych syntetycznych, bez adresu
  instalacji, tokenów i haseł. Publikacja dev pozostaje dostępna w trakcie
  rozbudowy prób. Pełny PASS warunkuje wydanie sprawdzone.
- **STATUS-AUTH (zgoda 2027-01-01, SHA `85165264719ec9ba2d8bba3246323671fa19810b`).**
  W trzech hookach statusowych frontendu (`frontend/src/hooks/useEgressConfig.ts`,
  `frontend/src/hooks/useMcpSecurityStatus.ts`, `frontend/src/hooks/usePackUpdates.ts`)
  pobieraj token z bieżącej sesji Supabase i wysyłaj nagłówek
  `Authorization: Bearer <token>` wyłącznie na ten sam origin `/backend` (analogicznie
  do `patronApi.ts`), subskrybując zmianę stanu sesji. Granica: bez zmian w backendzie,
  RBAC, autoryzacji i treści banerów; brak wysyłania tokenu poza ten sam origin `/backend`
  i brak zapytań bez aktywnej sesji.
- **MINIO-DOWNLOAD-PROXY (zgoda 2027-01-01, PB-080).**
  Wyłącznie w konfiguracji reverse proxy Compose (`runtime/portainer/nginx.conf`
  i `runtime/portainer/volumes.mjs`), bez zmiany kodu Patrona i bez wystawiania
  publicznego bucketu: dla odpowiedzi `GET /backend/single-documents/<uuid>/url`
  przepisz wyłącznie dokładny prefiks `"url":"http://minio:9000/patron/` na
  `"url":"<PATRON_PUBLIC_URL>/s3/patron/`, a na trasie `/s3/patron/<obiekt>`
  przekaż wyłącznie podpisane żądania `GET`/`HEAD` do `minio:9000` z oryginalnym
  nagłówkiem `Host: minio:9000`. Granica: tylko podpisane pobrania obiektów
  z bucketu `patron`, bez listowania bucketu, bez zapisu (`PUT`/`POST`/`DELETE`),
  bez proxy do innych hostów/bucketów i bez przepisywania innych URL-i. Testy
  negatywne muszą zwracać `403` bez podpisu, z podmienionym podpisem, dla
  listowania i prób zapisu.
- **UI-I18N-PL (zgoda 2027-01-01, SHA `85165264719ec9ba2d8bba3246323671fa19810b`).**
  Wyłącznie precyzyjny skrypt etapu budowy (`changes/ui-i18n-pl.mjs`) podmieniający
  pozostałe angielskie literały UI (`Tabular Review` / `Tabular Reviews` /
  `Assistant in Tabular Review`, `Add Subfolder`, `Add Documents`) na polskie
  odpowiedniki w 7 wskazanych komponentach frontendu (`ProjectPage.tsx`,
  `ProjectPageParts.tsx`, `AddColumnModal.tsx`, `AddNewTRModal.tsx`, `TRTable.tsx`,
  `TabularReviewView.tsx`, `exportToExcel.ts`). Granica: wyłącznie wymienione
  etykiety UI, bez zmian logiki, API, `i18n/en.ts` ani backendu; łatwe do
  całkowitego wycofania po poprawce w upstreamie.
- **HIDE-MCP-WARNING-BANNER (zgoda 2027-01-01, SHA `85165264719ec9ba2d8bba3246323671fa19810b`).**
  Wyłącznie chirurgiczny skrypt etapu budowy (`changes/hide-mcp-warning-banner.mjs`)
  usuwający montowanie górnego czerwonego banera `<McpSecurityBanner />` w
  `frontend/src/app/(pages)/layout.tsx`. Granica: wyłącznie ukrycie wizualnego
  banera na górze ekranu po stronie frontendu; zero ingerencji w działanie bramki
  MCP Security Gateway, audyt, `/admin/audit` ani dolny pasek `PerimeterBar`;
  łatwe do wycofania przez usunięcie wywołania skryptu.
- **CLOUD-CONSENT-UI (zgoda 2027-01-01, SHA `85165264719ec9ba2d8bba3246323671fa19810b`).**
  Wyłącznie skrypt etapu budowy (`changes/cloud-consent-ui.mjs`) w
  `frontend/src/app/components/projects/ProjectPage.tsx`: odczyt
  `useEgressConfig()` tak, aby gdy globalna zgoda Operatora
  (`PATRON_ALLOW_PRIVILEGED_CLOUD=true`) dopuszcza modele chmurowe dla wszystkich
  spraw, checkbox `Model chmurowy` na pasku sprawy wyświetlał stan zaznaczony
  i tylko do odczytu (`checked` + `disabled`) z polskim opisem w dymku, zamiast
  wprowadzać w błąd odznaczonym polem pod banerem „model chmurowy DOZWOLONY”.
  Granica: wyłącznie warstwa prezentacji checkboxa; przy
  `PATRON_ALLOW_PRIVILEGED_CLOUD=false` zachowane jest 100% natywne zachowanie
  per-sprawa (ADR-0128); zero zmian w backendzie, egress guard ani audycie.
