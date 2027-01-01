# Patron w Portainerze

[**Skopiuj compose.yaml**](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml) · [Podgląd pliku](compose.yaml) · [Wynik uruchomienia od zera](https://github.com/elconcept/patron-build/actions/runs/53115054642)

Jeden stos uruchamia serwerowego [Patrona](https://github.com/matematicsolutions/patron),
pełny domyślny zestaw Supabase i MinIO. Przy pierwszym starcie sam tworzy bazę,
schemat, klucze, prywatny bucket i konto operatora. Na hoście wystarczy Docker
z Portainerem. Nie trzeba klonować repozytorium ani przygotowywać plików.

## Pierwsze uruchomienie

Potrzebujesz **Docker Standalone na Linux amd64**, dostępu do prywatnego
[repozytorium obrazów](https://hub.docker.com/r/concept5400/patron) i istniejącej
sieci Dockera z kontenerem tunelu. [Upstream](https://github.com/matematicsolutions/patron/blob/85165264719ec9ba2d8bba3246323671fa19810b/deploy/README.md)
przewiduje łącznie co najmniej 11 GB RAM dla Patrona, Supabase i MinIO.

1. W Portainerze wybierz **Stacks → Add stack → Web editor** i nazwij stos `patron`.
2. Wklej [cały plik Compose](https://raw.githubusercontent.com/elconcept/patron-build/main/compose.yaml). W **Environment variables** dodaj `PATRON_ADMIN_PASSWORD` i wpisz własne długie, unikatowe hasło. Opcjonalnie ustaw `PATRON_ADMIN_EMAIL`. Domyślny login to `admin@patron.local`.
3. Kliknij **Deploy the stack**. Poczekaj na gotowość `patron-web`. Kontenery `prepare`, `bucket` i `operator` kończą pracę z kodem 0.
4. Pod adresem HTTPS użytym podczas budowy frontendu otwórz `/login` i zaloguj się danymi operatora. Do rozmów skonfiguruj klucz wybranego dostawcy.

### Sieć i dostęp

Do sieci tunelu dołącza tylko `patron-web`. Wewnętrzny adres bramy to
`http://patron-web:8080`. Domyślna sieć to `cf_edge_apps`. Jeśli Twoja sieć
ma inną nazwę, ustaw `PATRON_EDGE_NETWORK`. Żaden kontener nie publikuje portu
na hoście. Panel Supabase Studio, baza i konsola MinIO pozostają w sieci stosu.

**Adres aplikacji wynika z budowy frontendu.** Użyj tego samego hosta HTTPS
dla aplikacji, Supabase i API Patrona z prefiksem `/backend`. Zmiana domeny
wymaga [przebudowy frontendu](docs/publishing.md). Dostęp do prywatnych
obrazów ustaw raz w [Registries → Docker Hub](https://docs.portainer.io/admin/registries/add/dockerhub)
z tokenem do odczytu. Token nie jest zmienną stosu.

## Ustawienia opcjonalne

| Zmienna w Portainerze | Zastosowanie |
|---|---|
| `PATRON_MODELS`, `PATRON_DEFAULT_MODEL` | Lista identyfikatorów oddzielonych przecinkiem i domyślny model czatu |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Klucz wybranego dostawcy. Można też ustawić go na koncie w Patronie |
| `OPENAI_BASE_URL`, `GOOGLE_GEMINI_BASE_URL`, `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL` | Własne adresy dostawców |
| `AZURE_DOCUMENT_ENDPOINT`, `AZURE_DOCUMENT_KEY` | Azure Document Intelligence do OCR. Bez tych ustawień działa lokalny Tesseract PL/EN |
| `ALLOW_US_PROVIDERS`, `PATRON_ALLOW_PRIVILEGED_CLOUD` | W tym profilu dev obie flagi mają wartość `true`. Ustaw `false`, aby wyłączyć stosowną zgodę |

**Używaj danych syntetycznych.** Profil dev dopuszcza przetwarzanie poza UE
i w chmurze także dla spraw objętych tajemnicą. Przy skonfigurowanym Azure OCR
obraz trafia do usługi przed pseudonimizacją tekstu.

## Co zachować przy ponownym starcie

Zachowaj nazwę stosu, dane operatora oraz wolumeny. Kopię danych wykonuj razem
z kluczami instalacji z wolumenu `install`. PostgreSQL używa `db-data` i
`db-config`, pliki Patrona trafiają do `minio-data`, a ustawienia konektorów do
`patron-home`. Supabase korzysta też z `supabase-storage`, `functions-code`
i `snippets`. Inicjalizacja dotyczy wyłącznie nowej instalacji. Zmiana hasła
w Portainerze nie resetuje hasła istniejącego konta.

## Sprawdzone działanie

W [próbie na świeżym runnerze](https://github.com/elconcept/patron-build/actions/runs/53115054642)
uruchomiło się 15 stałych usług. Operator zalogował się w Chromium i założył sprawę.
Patron zapisał PDF w MinIO i wektor dokumentu w PostgreSQL. Po odtworzeniu
kontenerów działały sesja, odczyt sprawy i podgląd tego samego PDF.

Próbę przycisku **Pobierz** w sprawie przewidziano po wdrożeniu w Portainerze.
W tym wydaniu Repertorium wymaga decyzji operatora w panelu **Konektory prawa**.
[Zakres i wynik próby](docs/reports/58-portainer.md) zawierają szczegóły.

## Zakres pakietu

- [Oficjalny Compose Supabase](https://github.com/supabase/supabase/blob/a999533493fb15e2699f280eb032a0816e060b5a/docker/docker-compose.yml)
  obejmuje PostgreSQL, Auth, PostgREST, Realtime, Storage, imgproxy, Edge Functions,
  Supavisor, postgres-meta, Studio i bramę Envoy. Opcjonalne Logflare i Vector są oddzielnym rozszerzeniem.
- Patron korzysta z osobnego MinIO. [Siedem konektorów MCP](sources.lock.json)
  i korpus UE znajdują się w backendzie.
- [Uzgodnione odstępstwa](UPSTREAM-EXCEPTIONS.md) obejmują Node 22 w backendzie,
  plik do kompilacji frontendu, ustawienia dostawców i modeli, model E5,
  OCR, schemat i indeks PostgreSQL oraz inicjalizację konektorów.

[Budowa i publikacja](docs/publishing.md) · [Wersje obrazów](release.json) · [Osobne środowisko deweloperskie](docs/runtime.md)

Patron jest dziełem MateMatic Solutions na licencji
[AGPL-3.0-only](https://github.com/matematicsolutions/patron/blob/main/LICENSE).
Zobacz [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE),
[źródła Patrona](patron) i [poprawki](changes/).
