# Budowanie i publikacja

[Patron images](https://github.com/elconcept/patron-build/actions/workflows/patron.yml)
co godzinę pobiera informacje o zmianach w Patronie i siedmiu repozytoriach MCP.
Możesz też wybrać **Run workflow** na gałęzi `main`.

| Ustawienie Actions | Typ | Znaczenie |
|---|---|---|
| `DOCKERHUB_USERNAME` | Variable | Właściciel prywatnego repozytorium `patron` |
| `DOCKERHUB_TOKEN` | Secret | Dostęp do pobierania i wysyłania obrazów |
| `PUBLISH_IMAGES` | Variable | `true` włącza publikację |
| `NEXT_PUBLIC_API_BASE_URL` | Variable | Adres API Patrona widoczny dla przeglądarki |
| `NEXT_PUBLIC_SUPABASE_URL` | Variable | Adres Supabase widoczny dla przeglądarki |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | Secret | Klucz publikowalny `sb_publishable_…` dla frontendu i bramy Supabase |

Next.js wbudowuje wszystkie trzy wartości `NEXT_PUBLIC_*` w kod przeglądarki.
W instalacji z jednego pliku `NEXT_PUBLIC_SUPABASE_URL` jest adresem HTTPS
aplikacji bez końcowego ukośnika. Do `NEXT_PUBLIC_API_BASE_URL` dodaj
`/backend`. Używaj wyłącznie klucza publikowalnego. Wygenerowane przy starcie
prywatne klucze instalacji pozostają na wolumenach.

1. Actions aktualizuje [submoduł Patron](../patron) i [wersje MCP](../sources.lock.json).
2. Gdy zmienią się źródła, odstępstwa lub ustawienia Next.js, dwie maszyny budują
   backend i frontend w tymczasowych kopiach Patrona z [uzgodnionymi poprawkami](../changes/).
   Backend używa `node scripts/bundle-mcp.cjs` po zbudowaniu konektorów i pobraniu korpusu UE.
   Każda maszyna wykonuje `docker compose --env-file .env.docker build` dla swojej usługi.
3. Po wysłaniu obu obrazów Actions ustawia `backend-latest` i `frontend-latest`
   oraz zapisuje wydanie obrazów w [release.json](../release.json).
   Ręczne uruchomienie przy niezmienionych wejściach przywraca oba tagi z istniejącej wersji.

## Pakiet dla Portainera

[Compose do wklejenia](../compose.yaml) wskazuje konkretne wydanie. Aktualizacja
tagów `latest` nie zmienia działającego stosu ani wersji w YAML.

- [MinIO for Patron](../.github/workflows/minio.yml) buduje serwer MinIO z wersji
  wskazanej w [Dockerfile](../runtime/storage/Dockerfile).
- [Patron setup image](../.github/workflows/setup.yml) pobiera [dystrybucję Docker
  Supabase](https://github.com/supabase/supabase/tree/a999533493fb15e2699f280eb032a0816e060b5a/docker),
  przygotowuje [schemat](../changes/schema.patch) z wersji Patrona wskazanej w wydaniu
  i dołącza oficjalnego klienta MinIO. Obraz zawiera te same publiczne parametry co Next.js.
- Przy pierwszym starcie kontener `prepare` uruchamia skrypty Supabase
  `generate-keys.sh` i `add-new-auth-keys.sh`. Renderuje ustawienia z oficjalnego
  Compose bez dostępu do gniazda Dockera. Każda usługa otrzymuje swój wolumen
  konfiguracyjny. PostgreSQL ładuje schemat Patrona wyłącznie podczas inicjalizacji
  nowej bazy. `bucket` wykonuje `mc mb --ignore-existing local/patron`.
  `operator` używa GoTrue i API Patrona do przygotowania konta i konektorów.
- [Patron in Portainer](../.github/workflows/portainer.yml) pobiera obrazy na świeżej
  maszynie. Uruchamia jedyny plik YAML, sprawdza sesję w Chromium i odtwarza
  kontenery z zachowaniem wolumenów. Sieć testowa zastępuje połączenie z tunelem.
  Test nie łączy się z prywatną instalacją.

Przy zmianie domeny albo klucza publikowalnego zbuduj jednocześnie zgodną parę
Patrona i nowe wydanie obrazu inicjalizacji. Wskaż ich wersje w YAML i sprawdź
start z nowego pliku w Actions. Publikacja obrazów i działanie całego stosu
mają oddzielne wyniki.

[Instrukcja dla Portainera](../README.md) · [Lokalne środowisko dev](runtime.md)
