# Patron w Portainerze

[**Skopiuj compose.yaml**](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml) · [Podgląd pliku](compose.yaml) · [Wzór .env.example](.env.example) · [Testy E2E i zrzuty z przeglądarki](docs/e2e/README.md)

Jeden stos uruchamia serwerowego [Patrona](https://github.com/matematicsolutions/patron),
pełny domyślny zestaw Supabase i MinIO. Przy pierwszym starcie sam tworzy bazę,
schemat, klucze infrastruktury, prywatny bucket i konto operatora. Na hoście
wystarczy Docker z Portainerem — nie trzeba klonować repozytorium ani przygotowywać plików.

## Pierwsze uruchomienie

Potrzebujesz **Docker Standalone na Linux amd64**, dostępu do prywatnego
[repozytorium obrazów](https://hub.docker.com/r/concept5400/patron) i istniejącej
sieci Dockera z kontenerem tunelu. [Upstream](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/deploy/README.md)
przewiduje łącznie co najmniej 11 GB RAM dla Patrona, Supabase i MinIO.

1. W Portainerze wybierz **Stacks → Add stack → Web editor** i nazwij stos `patron`.
2. Wklej [cały plik Compose](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml).
3. W **Environment variables** ustaw **`PATRON_PUBLIC_URL`** (bez ukośnika na końcu, np. `https://patron.example.com`). Jest to jedyna wymagana zmienna — bez wartości domyślnej.
4. Opcjonalnie ustaw `PATRON_ADMIN_EMAIL` (domyślnie `admin@patron.local`) oraz `PATRON_ADMIN_PASSWORD`. Gdy `PATRON_ADMIN_PASSWORD` pozostanie puste, przy pierwszym starcie stos wygeneruje losowe 48-znakowe hasło i zapisze je w pliku `.env` na wolumenie `install`:
   ```sh
   docker run --rm -v patron_install:/state:ro alpine cat /state/.env
   ```
5. Kliknij **Deploy the stack**. Poczekaj na gotowość `patron-web`. Kontenery `prepare`, `bucket` i `operator` kończą pracę z kodem 0.
6. Otwórz `${PATRON_PUBLIC_URL}/login` i zaloguj się danymi operatora.

### Sieć, pobieranie plików i zmiana adresu

Do sieci tunelu dołącza tylko `patron-web`. Wewnętrzny adres bramy to
`http://patron-web:8080`. Domyślna sieć to `cf_edge_apps`. Jeśli Twoja sieć
ma inną nazwę, ustaw `PATRON_EDGE_NETWORK`. Żaden kontener nie publikuje portu
na hoście. Panel Supabase Studio, baza i konsola MinIO pozostają w sieci stosu.

- **Zmiana domeny nie wymaga przebudowy obrazów.** Frontend i pakiet konfiguracyjny nie mają wbudowanego adresu instalacji — wartość `PATRON_PUBLIC_URL` jest wstrzykiwana przy starcie kontenera.
- **Pobieranie dokumentów z MinIO:** brama `patron-web` przepisuje wyłącznie dokładny prefiks podpisanego linku pobrania (`http://minio:9000/patron/`) na `${PATRON_PUBLIC_URL}/s3/patron/` i przepuszcza wyłącznie podpisane żądania `GET`/`HEAD` (SigV4) z oryginalnym nagłówkiem `Host: minio:9000`. Bucket pozostaje prywatny; żądania bez podpisu, z błędnym podpisem, próby listowania i zapisu zwracają `403`.
- Dostęp do prywatnych obrazów ustaw raz w [Registries → Docker Hub](https://docs.portainer.io/admin/registries/add/dockerhub) z tokenem do odczytu.

## Konfiguracja (.env i GUI Patrona)

Pełny plik wzorcowy z wartościami domyślnymi upstreamu znajduje się w [`.env.example`](.env.example).
Budowane obrazy Docker **nie tworzą i nie zawierają** pliku `.env` ani żadnych kluczy.
Wewnętrzny plik stanu na wolumenie `install` przechowuje wyłącznie klucze infrastruktury
Supabase/MinIO oraz wygenerowane hasło pierwszego uruchomienia i nie jest konfiguracją użytkownika.

### Klucze API dostawców LLM (pierwszeństwo `.env` nad GUI)

- W normalnej instalacji możesz pozostawić klucze API w `.env` puste/zakomentowane i wpisać własne klucze w GUI Patrona (**Ustawienia → Modele i klucze API**), gdzie są zapisywane w szyfrowanej tabeli `user_api_keys`.
- Jeśli operator ustawi klucz danego dostawcy w `.env` / Portainerze (`OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`), **klucz z `.env` ma pierwszeństwo nad kluczem z GUI**. Gdy zmienna jest pusta lub nieustawiona, Patron używa klucza z GUI.

### OCR: Azure Document Intelligence i lokalny Tesseract

Klucze Azure przekazuje się wyłącznie przez zmienne środowiskowe `AZURE_DOCUMENT_ENDPOINT`
i `AZURE_DOCUMENT_KEY` w Compose/`.env` (domyślnie puste/zakomentowane w [`.env.example`](.env.example)):

```dotenv
# Pozostaw zakomentowane lub puste, aby używać wyłącznie lokalnego Tesseracta (pol+eng).
# AZURE_DOCUMENT_ENDPOINT=https://<twoj-zasob>.cognitiveservices.azure.com
# AZURE_DOCUMENT_KEY=
```

Logika wyboru silnika OCR (`changes/ocr.cjs`):
1. Jeśli `AZURE_DOCUMENT_ENDPOINT` oraz `AZURE_DOCUMENT_KEY` są ustawione, a endpoint pasuje do `https://<zasób>.cognitiveservices.azure.com`, backend wysyła zrasteryzowane obrazy stron do **Azure Document Intelligence** (`prebuilt-read`, `api-version=2024-11-30`). Dokumenty z warstwą tekstową nie trafiają do OCR.
2. W każdym z przypadków: brak credentials, błąd sieci / brak Internetu, odpowiedź inna niż HTTP `202`, błąd pollingu albo pusty wynik — backend automatycznie przechodzi na wbudowany lokalny **Tesseract (`pol+eng`)**.

### Pozostałe zmienne opcjonalne

| Zmienna w Portainerze / `.env` | Zastosowanie |
|---|---|
| `PATRON_ADMIN_EMAIL` | Email operatora (domyślnie `admin@patron.local`) |
| `PATRON_ADMIN_PASSWORD` | Własne hasło operatora; puste = losowe zapisane w `/state/.env` wolumenu `install` |
| `PATRON_MODELS`, `PATRON_DEFAULT_MODEL` | Lista identyfikatorów oddzielonych przecinkiem i domyślny model czatu (pełna lista domyślna w [`.env.example`](.env.example)) |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Klucz operatora (pierwszeństwo nad GUI; puste = klucz użytkownika z GUI) |
| `OPENAI_BASE_URL`, `GOOGLE_GEMINI_BASE_URL`, `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL` | Własne adresy bazowe dostawców (puste = domyślne URL-e upstreamu) |
| `AZURE_DOCUMENT_ENDPOINT`, `AZURE_DOCUMENT_KEY` | Azure Document Intelligence do OCR (puste = lokalny Tesseract PL/EN) |
| `ALLOW_US_PROVIDERS`, `PATRON_ALLOW_PRIVILEGED_CLOUD` | Flagi zgody na dostawców spoza EOG i chmurę w sprawach z tajemnicą |
| `PATRON_SETUP_IMAGE`, `PATRON_BACKEND_IMAGE`, `PATRON_FRONTEND_IMAGE` | Opcjonalne nadpisanie tagów obrazów (domyślnie ostatnia wydana para) |

## Co zachować przy ponownym starcie

Zachowaj nazwę stosu oraz wolumeny. Kopię danych wykonuj razem z kluczami instalacji
z wolumenu `install` (`install.env` i `.env`). PostgreSQL używa `db-data` i
`db-config`, pliki Patrona trafiają do `minio-data`, a ustawienia konektorów do
`patron-home`. Supabase korzysta też z `supabase-storage`, `functions-code` i
`snippets`. Zmiana `PATRON_ADMIN_PASSWORD` w Portainerze nie resetuje hasła
istniejącego konta.

## Automatyczne buildy i E2E (GitHub Actions)

- Codziennie (`23 3 * * *` UTC) workflow [Patron images](.github/workflows/patron.yml) sprawdza nowy commit upstreamu `matematicsolutions/patron` i 7 konektorów MCP.
- Nowe obrazy są budowane równolegle i od razu publikowane pod tagami `:backend-dev` oraz `:frontend-dev` (bez blokowania przez testy).
- Następnie równolegle na 9 osobnych maszynach VM (matrix w [e2e.yml](.github/workflows/e2e.yml)) uruchamiany jest pełny zestaw testów E2E z efemerycznym plikiem `.env` generowanym na runnerze z GitHub Secrets (klucze Azure trafiają wyłącznie do joba `ocr-azure-embed`, klucz OpenRouter wyłącznie do scenariuszy LLM). Zrzuty ekranu z Chromium i pełny raport trafiają do [docs/e2e/README.md](docs/e2e/README.md).
- Dopiero po pełnym **PASS** (9/9) ta sama para obrazów jest promowana na tagi `:backend-latest` i `:frontend-latest` i wpisywana jako domyślna w `compose.yaml`.

## Zakres pakietu

- [Oficjalny Compose Supabase](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml)
  obejmuje PostgreSQL, Auth, PostgREST, Realtime, Storage, imgproxy, Edge Functions,
  Supavisor, postgres-meta, Studio i bramę Envoy.
- Patron korzysta z osobnego MinIO. [Siedem konektorów MCP](sources.lock.json),
  korpus UE, wagi embeddera `Xenova/multilingual-e5-small` i Tesseract PL/EN znajdują się w backendzie. Repertorium jest domyślnie włączone i zaufane.
- Wszystkie odstępstwa od upstreamu są zamknięte i spisane w [UPSTREAM-EXCEPTIONS.md](UPSTREAM-EXCEPTIONS.md).

[Budowa i publikacja](docs/publishing.md) · [Wersje obrazów](release.json) · [Osobne środowisko deweloperskie](docs/runtime.md)

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zobacz [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE),
[źródła Patrona](patron) i [poprawki](changes/).
