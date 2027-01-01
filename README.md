# Patron w Portainerze

[**Skopiuj compose.yaml**](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml) · [Podgląd pliku](compose.yaml) · [Testy E2E i zrzuty z przeglądarki](docs/e2e/README.md)

Jeden stos uruchamia serwerowego [Patrona](https://github.com/matematicsolutions/patron),
pełny domyślny zestaw Supabase i MinIO. Przy pierwszym starcie sam tworzy bazę,
schemat, klucze, prywatny bucket, konto operatora i plik `.env` z hasłem. Na hoście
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

### Sieć i zmiana adresu

Do sieci tunelu dołącza tylko `patron-web`. Wewnętrzny adres bramy to
`http://patron-web:8080`. Domyślna sieć to `cf_edge_apps`. Jeśli Twoja sieć
ma inną nazwę, ustaw `PATRON_EDGE_NETWORK`. Żaden kontener nie publikuje portu
na hoście. Panel Supabase Studio, baza i konsola MinIO pozostają w sieci stosu.

**Zmiana domeny nie wymaga przebudowy obrazów.** Frontend i pakiet konfiguracyjny
nie mają wbudowanego adresu instalacji — wartość `PATRON_PUBLIC_URL` jest wstrzykiwana
przy starcie kontenera. Dostęp do prywatnych obrazów ustaw raz w
[Registries → Docker Hub](https://docs.portainer.io/admin/registries/add/dockerhub)
z tokenem do odczytu.

## Ustawienia opcjonalne

| Zmienna w Portainerze | Zastosowanie |
|---|---|
| `PATRON_ADMIN_EMAIL` | Email operatora (domyślnie `admin@patron.local`) |
| `PATRON_ADMIN_PASSWORD` | Własne hasło operatora; puste = losowe zapisane w `/state/.env` wolumenu `install` |
| `PATRON_MODELS`, `PATRON_DEFAULT_MODEL` | Lista identyfikatorów oddzielonych przecinkiem i domyślny model czatu |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Klucz wybranego dostawcy (można też ustawić na koncie w Patronie) |
| `OPENAI_BASE_URL`, `GOOGLE_GEMINI_BASE_URL`, `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL` | Własne adresy dostawców |
| `AZURE_DOCUMENT_ENDPOINT`, `AZURE_DOCUMENT_KEY` | Azure Document Intelligence do OCR. Bez tych ustawień działa lokalny Tesseract PL/EN |
| `ALLOW_US_PROVIDERS`, `PATRON_ALLOW_PRIVILEGED_CLOUD` | W tym profilu dev obie flagi mają wartość `true`. Ustaw `false`, aby wyłączyć stosowną zgodę |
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
- Następnie równolegle na osobnych maszynach VM (matrix w [e2e.yml](.github/workflows/e2e.yml)) uruchamiany jest pełny zestaw testów E2E. Zrzuty ekranu z Chromium i tabela wyników trafiają do [docs/e2e/README.md](docs/e2e/README.md).
- Dopiero po pełnym **PASS** wszystkich testów ta sama para obrazów jest promowana na tagi `:backend-latest` i `:frontend-latest` i wpisywana jako domyślna w `compose.yaml`.

## Zakres pakietu

- [Oficjalny Compose Supabase](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml)
  obejmuje PostgreSQL, Auth, PostgREST, Realtime, Storage, imgproxy, Edge Functions,
  Supavisor, postgres-meta, Studio i bramę Envoy.
- Patron korzysta z osobnego MinIO. [Siedem konektorów MCP](sources.lock.json)
  i korpus UE znajdują się w backendzie.
- [Uzgodnione odstępstwa](UPSTREAM-EXCEPTIONS.md) obejmują Node 22 w backendzie,
  plik do kompilacji frontendu, `public-origin.cjs`, ustawienia dostawców i modeli,
  model E5, OCR, schemat i indeks PostgreSQL oraz inicjalizację konektorów.

[Budowa i publikacja](docs/publishing.md) · [Wersje obrazów](release.json) · [Osobne środowisko deweloperskie](docs/runtime.md)

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zobacz [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE),
[źródła Patrona](patron) i [poprawki](changes/).
