---
id: doc-001
title: Plan budowy i wydawania
created_date: '2026-12-28T21:59:35Z'
updated_date: '2027-01-01T12:55:00Z'
---
# Plan budowy i wydawania obrazów Patron

## Cel i ograniczenia

Projekt dostarcza gotowy plik [compose.yaml](../../compose.yaml) do wklejenia w Portainerze
(Patron backend + frontend, pełny 11-usługowy Supabase, MinIO i brama `patron-web`) oraz
zautomatyzowaną budowę i odbiór E2E w GitHub Actions.

Kod w `patron/` jest submodułem tylko do odczytu. Każde odstępstwo od upstreamu wymaga
wcześniejszej, jawnej zgody właściciela i wpisu w [UPSTREAM-EXCEPTIONS.md](../../UPSTREAM-EXCEPTIONS.md),
pilnowanego przez `tools/guard.mjs` i `policy/contract.json`. Budowane obrazy Docker nigdy
nie zawierają pliku `.env`, domeny instalacji ani sekretów.

## Architektura wydawania i konfiguracji

1. **Śledzenie upstreamu raz dziennie (`patron.yml`, `cron: '23 3 * * *'` UTC + `workflow_dispatch`).**
   Job `sources` uruchamia `node tools/sources.mjs --update`, porównuje `main` repozytorium
   `matematicsolutions/patron` oraz 7 konektorów MCP (`sources.lock.json`) i zapisuje
   nowe wskaźniki na `main`.
2. **Równoległa budowa i nieblokujące `:dev`.**
   Przy zmianie źródeł lub receptury job `build` buduje równolegle `backend` i `frontend`
   z jednorazowej kopii Git (z zatwierdzonymi patchami, zbundlowanymi 7 MCP, korpusem UE,
   wagami `Xenova/multilingual-e5-small` i Tesseract PL/EN) i publikuje `:backend-<tag>`
   oraz `:frontend-<tag>`. Job `dev` od razu aktualizuje tagi `:backend-dev`, `:frontend-dev`
   i `release.json` — testy E2E nie blokują dostępności dev.
3. **Konfiguracja runtime w Portainerze (`compose.yaml` + obraz `setup`).**
   - `PATRON_PUBLIC_URL` jest jedyną wymaganą zmienną bez wartości domyślnej (wstrzykiwaną
     w runtime do Supabase, frontendu przez `public-origin.cjs` i proxy `nginx.conf`).
   - Brak `PATRON_ADMIN_PASSWORD` losuje silne hasło przy pierwszym starcie i zapisuje je
     w `/state/.env` na wolumenie `install` bez resetowania istniejących kont przy restarcie.
   - Konfiguracja użytkownika opiera się na `.env` (wzór z wartościami domyślnymi upstreamu
     w `.env.example`, klucze API z pierwszeństwem `.env` nad GUI `user_api_keys`; puste = GUI).
   - OCR (`changes/ocr.cjs`): `AZURE_DOCUMENT_ENDPOINT` + `AZURE_DOCUMENT_KEY` kierują skany
     do Azure Document Intelligence (`prebuilt-read`), a brak credentials / błąd sieci / błąd
     pollingu / pusty wynik automatycznie przełącza na lokalny Tesseract (`pol+eng`).
   - Pobieranie PDF (`MINIO-DOWNLOAD-PROXY`): `patron-web` przepisuje wyłącznie dokładny prefiks
     `http://minio:9000/patron/` w `/backend/single-documents/<uuid>/url` na
     `${PATRON_PUBLIC_URL}/s3/patron/` i przepuszcza tylko podpisane SigV4 `GET`/`HEAD` do MinIO.
4. **Równoległe 9-VM E2E i zrzuty w repo (`e2e.yml`).**
   Po anonimowym zbuforowaniu publicznych obrazów Supabase/Envoy/imgproxy w `actions/cache`,
   9 niezależnych maszyn VM uruchamia się jednocześnie z efemerycznym `.env` z GitHub Secrets:
   - `bootstrap-auth` (losowe hasło w `.env`, logowanie, pasek perymetru, zero `401`, restart),
   - `case-files` (sprawa, upload PDF, podgląd, usunięcie PDF i sprawy),
   - `pdf-download` (`MINIO-DOWNLOAD-PROXY` + testy negatywne `403` + realne pobranie w Chromium),
   - `chat-main` (inferencja `openrouter/openrouter/free` na `/assistant`),
   - `chat-case` (inferencja `openrouter/openrouter/free` o wgrany PDF z `read_document`),
   - `docx-skills` (generowanie/edycja/akceptacja DOCX V1→V2 + 3 skille `/draft/refine`),
   - `ocr-azure-embed` (Azure OCR bez fallbacku + 384D E5 + retrieval po restarcie),
   - `ocr-tesseract-embed` (Tesseract bez kluczy + fallback przy niedostępnym Azure + 384D E5),
   - `mcp-tools` (żywe odczyty wszystkich 7 zbundlowanych MCP + Repertorium).
   Job `publish-screenshots` zapisuje zrzuty z Chromium i pełną (nieuciętą) tabelę wyników
   w `docs/e2e/README.md` na `main`.
5. **Promocja `:latest` wyłącznie po pełnym 9/9 PASS.**
   Job `promote` w `patron.yml` taguje dokładnie przetestowaną parę jako `:backend-latest`
   i `:frontend-latest` na Docker Hub oraz aktualizuje domyślne tagi w `compose.yaml`
   **wyłącznie** po uzyskaniu 9/9 PASS w `e2e.yml`.
