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
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | Secret | Publiczny klucz Supabase lub JWT roli `anon` |

Next.js wbudowuje wszystkie trzy wartości `NEXT_PUBLIC_*` w kod przeglądarki.
Używaj wyłącznie klucza publikowalnego. Po zmianie wartości uruchom workflow.

1. Actions aktualizuje [submoduł Patron](../patron) i [wersje MCP](../sources.lock.json).
2. Gdy zmienią się źródła, odstępstwa lub ustawienia Next.js, dwie maszyny budują
   backend i frontend w tymczasowych kopiach Patrona z [uzgodnionymi poprawkami](../changes/).
   Backend używa `node scripts/bundle-mcp.cjs` po zbudowaniu konektorów i pobraniu korpusu UE.
   Każda maszyna wykonuje `docker compose --env-file .env.docker build` dla swojej usługi.
3. Po wysłaniu obu obrazów Actions ustawia `backend-latest` i `frontend-latest`
   oraz zapisuje parę dla Compose w [release.json](../release.json).
   Ręczne uruchomienie przy niezmienionych wejściach przywraca oba tagi z istniejącej wersji.

[Instrukcja pobierania](../README.md) · [Konfiguracja Compose dev](runtime.md)
