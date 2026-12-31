---
title: "Audyt projektu patron-build"
date: 2026-12-31
author: "Grok Bot (audytor)"
scope: "elconcept/patron-build (/volume1/workspace/patron-build, HEAD ee904d6 + stan drzewa roboczego, GitHub Actions, stan na NAS /volume2/docker/patron)"
status: draft
---

# Audyt projektu `patron-build`

## 1. Podsumowanie wykonawcze

**Ocena zgodności z celem:** **Częściowa (niegotowe do prostego wdrożenia i aktualizacji w Portainerze na Synology).** Mechanizm kontroli odstępstw od upstreamu (`UPSTREAM-EXCEPTIONS.md` + `policy/contract.json` + `tools/guard.mjs`) jest spójny i rygorystyczny, jednak cel biznesowy — gotowy, bieżąco aktualizowany zestaw obrazów i prosty stack do wdrożenia w Portainerze na NAS z wykorzystaniem do 20 równoległych VM w GitHub Actions — nie został dowieziony.

Najważniejsze fakty (stan na 31.12.2026 ~06:20 CET):

1. **CI jest zablokowane od ~47 godzin:** ostatni zielony build i publikacja to run `52441616115` (29.12.2026 04:31–04:42 CET, commit `4b91bb4b`, PB-025), a ostatnie zielone sprawdzenie harmonogramu to run `52481698636` (29.12.2026 09:27 CET). Kolejne **48 runów** (push + cron) padło w 7–13 s na bramce `PATRON_APPROVED_RECIPE`, co zablokowało również samo śledzenie upstreamu (`sync`).
2. **Opublikowana para obrazów jest nieaktualna:** `release.json` (`sha-480683f4437822e9d986ad88`) pochodzi sprzed rozszerzeń zatwierdzonych 29.12 (`SCHEMA`, `SKILLS`, `EMBED`, `OCR`, `PG-INDEX`).
3. **Brak stacku gotowego dla Portainera:** `compose.yaml` to izolowany stack deweloperski zależny od generatora `node runtime/up.mjs`, lokalnego `build: ./runtime/storage` (kompilacja MinIO z Go), portów zbindowanych do `127.0.0.1`, bez routingu `/` na frontend i bez ścieżki aktualizacji bazy danych.
4. **Zerowa równoległość w GitHub Actions (1 VM z 20 dostępnych):** workflow `.github/workflows/patron.yml` (zarówno w `HEAD`, jak i w niecommitowanym diffie) jest w 100% sekwencyjny — bez `strategy.matrix`, bez równoległego budowania 7 konektorów MCP / backendu / frontendu / E2E i bez cache Buildx (`type=gha`).
5. **Brudne drzewo robocze i otwarte regresje:** 9 zmodyfikowanych plików (+797 / -117 linii) i 2 nieśledzone (`tests/e2e/run.mjs`, `tests/run.test.mjs`), a w `PB-068` pozostają niezamknięte regresje obsługi `SIGTERM` i `StepFailure` (potwierdzone w `docs/reports/57-integracje-ezcpa.md`).
6. **Rozmycie zakresu (`m-8`):** 8 z 77 kart Backlog.md (i ostatnie commity `d967886`, `ee904d6`) dotyczy konfiguracji lokalnych klientów EZCPA/CPA/T3/Codex/OpenCode na Rivendell zamiast domknięcia publikacji i stacku Portainera.

---

## 2. Ustalenia istotne (wady według obszarów)

### 2.1. Architektura i zgodność z celem (Portainer na Synology)

#### A1. Brak samowystarczalnego stacku dla Portainera
- **Dowód:** `compose.yaml:1, 25–33, 108–112, 130, 138–141, 149, 175, 206`, `runtime/db/inputs.mjs:7–18`.
- **Opis:** `compose.yaml` jest wprost oznaczony jako `Isolated development stack`. Wymaga wcześniejszego uruchomienia `node runtime/up.mjs` na hoście (pobiera 8 plików Supabase/Envoy z `raw.githubusercontent.com` i generuje prywatny `.env` oraz katalog `PATRON_INPUTS`), binduje `web-gw`, `backend` i `frontend` wyłącznie na `127.0.0.1`, a dla usługi `minio` definiuje `build: ./runtime/storage` z `pull_policy: never`.
- **Skutek:** Stacku nie da się wdrożyć w Portainerze na Synology z samych obrazów (ani przez wklejenie Compose, ani przez GitOps w Portainerze bez lokalnego kompilowania Go i uruchamiania skryptów Node na NAS).
- **Sugestia audytora:** Wydzielić osobny, samowystarczalny katalog `runtime/portainer/` (lub zaktualizować docelowy układ zgodny z `/volume2/docker/patron/compose.yaml`): wyłącznie obrazy po digestach (w tym opublikowany lub oficjalny obraz S3/MinIO zamiast `build:`), brak zależności od `runtime/up.mjs`, jawne `env_file` / zmienne Portainera i wyraźne oddzielenie stacku produkcyjnego NAS od stacku E2E.

#### A2. Brama `web-gw` nie routuje frontendu ani obiektów MinIO; ryzyko presigned URL `http://minio:9000`
- **Dowód:** `runtime/gateway/nginx.conf:29–30`, `compose.yaml:8`, `patron/backend/src/lib/storage.ts:50, 276–305`, porównanie z `/volume2/docker/patron/Caddyfile:5–18`.
- **Opis:** W `runtime/gateway/nginx.conf` ruch `/backend/` trafia do `backend:3001`, a cały ruch `/` do `api-gw:8000` (Supabase) — `frontend:3000` w ogóle nie stoi za bramą, a `/patron/*` nie jest proxowane do MinIO. Jednocześnie `patron/backend/src/lib/storage.ts:276–305` w trybie `r2` generuje presigned S3 URL na bazie `R2_ENDPOINT_URL` (`compose.yaml:8` ustawia wewnętrzny adres `http://minio:9000`).
- **Skutek:** W realnym wdrożeniu za reverse proxy / Cloudflare Tunnel (`https://patron.xlap.pl`) przeglądarka klienta nie otworzy linku podpisanego z hostem `http://minio:9000`, a samo `nginx.conf` nie wystawia aplikacji webowej pod `/`. Istniejący na NAS `/volume2/docker/patron/Caddyfile` już routuje `@supabase`, `/backend/*`, `/patron/*` i `/` (frontend), ale `patron-build` nie uwzględnia tej topologii.
- **Sugestia audytora:** Ujednolicić konfigurację bramy (Caddy lub Nginx) z realną topologią `patron.xlap.pl` (rozdzielenie ścieżek Supabase, `/backend/*`, `/patron/*` i `/` → `frontend:3000`) oraz zweryfikować w trybie `r2` publiczny endpoint / podpisywanie pobrań tak, aby przeglądarka spoza sieci Docker mogła pobierać załączniki.

#### A3. Twarda blokada aktualizacji przy jakiejkolwiek zmianie `schema.sql`
- **Dowód:** `compose.yaml:36`, `runtime/db/initialize.sh:4–8`, `runtime/db/inputs.mjs:21–26`.
- **Opis:** `db` healthcheck wymaga `sha256sum -c "$PGDATA/.patron-schema"`, a `runtime/db/initialize.sh` odmawia uruchomienia na niepustej bazie (`count(*) from pg_tables = 0`). `UPSTREAM-EXCEPTIONS.md` (wpis `SCHEMA`, `PG-INDEX`) również ogranicza obsługę wyłącznie do nowej pustej bazy.
- **Skutek:** Przy pierwszej zmianie schematu w upstreamie (lub po dodaniu `SKILLS` / `PG-INDEX`) aktualizacja istniejącej instancji na NAS przestanie przechodzić healthcheck bazy i zablokuje start całego stacku. Przeczy to celowi „bieżącej, bezproblemowej aktualizacji”.
- **Sugestia audytora:** Oddzielić warstwę inicjalizacji pustej bazy (dla E2E) od kontrolowanej ścieżki migracji schematu dla istniejącej instancji NAS (np. jawny, idempotentny krok migracji przed przełączeniem obrazu + healthcheck `db` oparty o `pg_isready`, bez wiązania healthchecku z hashem pliku inicjalizacyjnego).

#### A4. Rozjazd między nowymi obrazami (`EMBED`, `PG-INDEX`) a istniejącym wdrożeniem na NAS
- **Dowód:** `/volume2/docker/patron/compose.yaml:11–12` (z 29.11.2026) vs `changes/docker.patch:53–60`.
- **Opis:** Na NAS nadal istnieje konfiguracja z 29.11 (`concept5400/patron:backend-latest` z `pull_policy: always` i wolumenem `model-cache:/app/node_modules/@huggingface/transformers/.cache`). Nowa receptura po `EMBED` osadza model `Xenova/multilingual-e5-small` w `/opt/models` (`PATRON_EMBED_MODELS_PATH=/opt/models`), a `PG-INDEX` przenosi indeksowanie z SQLite do PostgreSQL.
- **Skutek:** Promocja nowego obrazu pod tag `backend-latest` przy `pull_policy: always` na NAS spowoduje niekompatybilny restart na starej bazie bez tabel/kolumn z `SKILLS` i `PG-INDEX`.
- **Sugestia audytora:** Przed jakąkolwiek promocją `latest` na Docker Hub zamrozić na NAS obecny digest (albo przejść na pinowanie digestów z `release.json`) i przygotować jednorazową migrację schematu bazy na NAS.

---

### 2.2. Rejestr zatwierdzonych modyfikacji (`UPSTREAM-EXCEPTIONS.md`)

**Stan pozytywny (zweryfikowany):** Rejestr w `UPSTREAM-EXCEPTIONS.md` (11 wpisów: 9 kodowych + 2 runtime Compose `EU-SPARQL`, `REPERTORIUM`) jest dokładnie odwzorowany w `policy/contract.json` (9 wpisów `scope`, 18 hashy plików upstreamu, 8 hashy plików w `changes/`). Wszystkie 8 plików w `changes/` (`catalog.ts`, `docker.patch`, `index.patch`, `models.patch`, `ocr.cjs`, `schema.patch`, `server-index.ts`, `url.patch`) zgadza się co do bajtu z sumami SHA-256 w `policy/contract.json`. Submoduł `patron/` jest czysty na `85165264719ec9ba2d8bba3246323671fa19810b` (zgodny z `sources.lock.json` i aktualnym `HEAD` upstreamu `matematicsolutions/patron`). Nie stwierdzono odstępstw kodowych spoza rejestru.

#### R1. Zbyt szeroki zakres hashu `PATRON_APPROVED_RECIPE` paraliżuje CI i automatyczny sync upstreamu
- **Dowód:** `.github/workflows/patron.yml:52–59, 149–154`, `tools/guard.mjs:25–29`, zmienna repo `PATRON_APPROVED_RECIPE=98decc5a...` (z 29.12 04:31 CET) vs aktualny hash `HEAD` `8cc86e85...`, 48 kolejnych porażek CI od runu po `207384b7`.
- **Opis:** `PATRON_APPROVED_RECIPE` obejmuje nie tylko recepturę modyfikacji upstreamu (`changes/`, `policy/`, `UPSTREAM-EXCEPTIONS.md`), ale również `tests/`, `runtime/`, `compose.yaml`, `tools/`, `.github/workflows/`, `AGENTS.md` i `package*.json`. Dodatkowo sprawdzenie jest pierwszym krokiem jobu `sync`.
- **Skutek:** Każda poprawka w testach lub skrypcie E2E natychmiast wyłącza cały pipeline — w tym godzinny `sync` wykrywający nowe commity w `matematicsolutions/patron` i 7 konektorach MCP. Repo od ~47 godzin nie monitoruje upstreamu.
- **Sugestia audytora:**
  1. Rozdzielić bramki: `sync` (wykrywanie zmian w upstreamie) i testy jednostkowe/PR nie powinny być blokowane przez `PATRON_APPROVED_RECIPE`, albo zatwierdzenie receptury powinno chronić wyłącznie granicę publikacji/wykonania sekretów i hash plików realnie wpływających na obraz (`changes/`, `policy/`, `UPSTREAM-EXCEPTIONS.md`, `tools/build.sh`, `tools/bundle.sh`, `tools/guard.mjs`).
  2. Jeśli bramka na pełny zbiór skryptów ma pozostać ze względów bezpieczeństwa publikacji, przesunąć ją przed job publikujący z sekretami (`images`/`promote`), a nie na początek `sync`.

---

### 2.3. GitHub Actions — wykorzystanie publicznego repo (do 20 VM)

#### CI1. Pipeline jest w 100% sekwencyjny — wykorzystuje 1 VM z 20 dostępnych
- **Dowód:** `.github/workflows/patron.yml` (`HEAD` oraz roboczy diff):
  - `HEAD`: `sync` (17 s) → `inspect` (23 s) → `verify` (4 min 34 s) → `images` (4 min 46 s) → `record` (17 s) = **10 min 32 s** (run `52441616115`).
  - Roboczy diff: `sync → inspect → verify → images → e2e (timeout 100 min!) → promote → record`.
  - `tools/bundle.sh:21–38`: pętla `while read -r name sha` buduje 7 repozytoriów MCP sekwencyjnie w jednej VM.
  - `tools/test-patron.sh:8–21`: pętla `for app in backend frontend` testuje backend i frontend sekwencyjnie w jednej VM.
  - `tools/build.sh:14–19`: `docker compose ... build backend frontend` buduje oba obrazy w jednej VM bez zdalnego cache Buildx.
- **Skutek:** Publiczne repo daje darmowe nielimitowane minuty i **do 20 równoległych runnerów**, z czego projekt wykorzystuje **5% (1 VM)**. Po dodaniu E2E z roboczego diffu pojedynczy run będzie zajmował jedną VM nawet przez kilkadziesiąt minut (timeout 100 min), a awaria jednego kroku E2E zmusza do powtórzenia całego bloku.
- **Sugestia audytora — konkretna mapa przeniesienia na równoległe VM w GitHub Actions:**

| Krok obecnie (sekwencyjny, 1 VM) | Propozycja w Actions (równolegle) | Liczba VM | Szacowany zysk |
|---|---|---|---|
| `tools/bundle.sh` — 7 MCP w pętli `while` | Job `bundle-mcp` z `strategy.matrix` po 7 konektorach + cache per `mcp-<name>-<sha>` + artefakty | 7 | Czas bundlowania spada z sumy 7 buildów (+ `eu-compliance` corpus) do czasu najwolniejszego; przy braku zmian SHA konektora — trafienie cache (~5 s). |
| `tools/test-patron.sh` + `npm run verify` | 3 równoległe joby: `repo-tests`, `patron-backend-test`, `patron-frontend-test` | 3 | Skrócenie fazy `verify` z ~4,5 min do ~2–2,5 min. |
| `tools/build.sh` — `backend` i `frontend` razem, bez cache | 2 równoległe joby `build-backend` i `build-frontend` z `docker/setup-buildx-action` + `cache-from/to: type=gha` (z kluczami po SHA) | 2 | Równoległy build + cache warstw `apt` (LibreOffice, Tesseract), `npm ci` i modelu `e5-small` (~120 MB z HuggingFace); skrócenie z ~5 min (i więcej po `EMBED`/`OCR`) do ~1,5–2 min przy ciepłym cache. |
| `e2e` (roboczy diff) — jeden job 100 min + kompilacja MinIO z Go za każdym razem | 1) Opublikować lub scache'ować obraz `minio` (zamiast kompilować Go w każdym E2E); 2) Podzielić `tests/e2e/` na niezależne suity (np. bootstrap/auth/MCP, skan/OCR/wektor, czat/DOCX/szablony/workflows) uruchamiane równolegle | 3–6 | Redukcja czasu E2E 3–4x i izolacja błędów niestabilnych (np. rate-limit 429) bez powtarzania całego odbioru. |

Łącznie w szczycie pipeline wykorzystałby **7–12 równoległych VM** (z dużym zapasem wobec limitu 20 VM), skracając pełny cykl „upstream bump → gotowy, zweryfikowany obraz” wielokrotnie.

#### CI2. Brak cache Buildx i pobieranie modelu HuggingFace + kompilacja MinIO w każdym przebiegu
- **Dowód:** `tools/build.sh:14–19`, `changes/docker.patch:55–59`, roboczy diff `.github/workflows/patron.yml:263–273`.
- **Opis:** `build.sh` nie używa `type=gha` ani registry cache. Każdy build na świeżym runnerze pobiera od zera LibreOffice, Tesseract, wszystkie pakiety npm oraz 5 plików `Xenova/multilingual-e5-small` z HuggingFace, a job `e2e` w roboczym diffie za każdym razem klonuje i kompiluje MinIO ze źródeł Go (`runtime/storage/Dockerfile`).
- **Skutek:** Długie, nieodporne na chwilowe błędy sieciowe (HuggingFace / apt / GitHub) buildy i marnowanie czasu ściany.
- **Sugestia audytora:** Włączyć `cache-from/to: type=gha` dla obrazów aplikacji oraz wydzielić rzadko zmieniany obraz pomocniczy MinIO (lub użyć przypiętego po digeście gotowego obrazu S3-compatible).

---

### 2.4. Stan wdrożenia

- **Docker Hub (`concept5400/patron`):** Repo jest **prywatne** (nie pojawia się w publicznym listingu `concept5400`). Według `release.json` ostatnia opublikowana para to `sha-480683f4437822e9d986ad88` (29.12.2026 04:42 CET, commit `4b91bb4b`), bez `SCHEMA`, `SKILLS`, `EMBED`, `OCR` i `PG-INDEX`.
- **Rivendell (`docker ps`):** Działają wyłącznie 4 kontenery niezwiązane z Patronem (`mcp-repertorium`, `mcp-notebooklm-notebooklm-mcp-1`, `cloudflared`, `portainer-agent`). Brak uruchomionego stacku Patrona na Rivendell.
- **NAS (`/volume2/docker/patron`):** Istnieje wcześniejsze wdrożenie z 28–29.11.2026 (`compose.yaml`, `Caddyfile`, `backend.env`, `frontend.env`, `data/`, `model-cache/`), skonfigurowane na zewnętrzne sieci `patron-net`, `patron-supabase_default`, `patron-minio_default`, `cf_edge_apps` oraz tagi `backend-latest` / `frontend-latest`. Brak wdrożenia nowej wersji z `patron-build`.

---

### 2.5. Backlog.md

**Fakty (zweryfikowane skryptem na `backlog/tasks/`):**
- Łącznie **77 kart**: **67 Done**, **4 In Progress** (`PB-035`, `PB-046`, `PB-061`, `PB-068`), **6 To Do** (`PB-040`, `PB-043`, `PB-045`, `PB-047`, `PB-062`, `PB-069`).
- **0 kart Done z nieodhaczonymi checkboxami AC/DoD** — dyscyplina formalnego zamykania kart jest dobra.
- Postęp wg kamieni milowych: `m-0` (4/4), `m-1` (6/6), `m-2` (9/9), `m-3` (7/7), `m-4` (4/4), `m-5` (12/13 — otwarte `PB-035`), `m-6` (18/24 — otwarte `PB-040`, `PB-043`, `PB-061`, `PB-062`, `PB-068`, `PB-069`), `m-7` (1/2 — otwarte `PB-045`), `m-8` (6/8 — otwarte `PB-046`, `PB-047`).

#### B1. Scope creep — kamień milowy `m-8` (8 kart) nie należy do repozytorium `patron-build`
- **Dowód:** `backlog/milestones/m-8 - routing-lokalny-i-integracje-cpa.md`, commity `e6faf3b` (PB-072), `d606d38` (PB-077/PB-076), `d967886` (PB-074/PB-073), `ee904d6` (PB-075), raporty `docs/reports/54–57`.
- **Opis:** Model zrealizował w repozytorium budowy obrazu 6 kart (i 2 kolejne są otwarte: `PB-046`, `PB-047`) dotyczących konfiguracji EZCPA, profili Codex/OpenCode/Pi/T3 i hooków na stacji roboczej Rivendell.
- **Skutek:** Odciągnięcie pracy od otwartego blokera odbioru (`PB-035`, `PB-061`, `PB-068`, `PB-069`, `PB-043`) i zanieczyszczenie historii Git oraz dokumentacji (`docs/workspace.md`, raporty 54–57) zmianami hosta niezwiązanymi z produktem.
- **Sugestia audytora:** Przenieść utrzymanie EZCPA/harnessów poza backlog `patron-build` (do osobnego obszaru homelab/eCPA), a w `patron-build` zostawić wyłącznie karty prowadzące do publikacji obrazu i wdrożenia w Portainerze (w tym brakującą kartę na stack Portainer + ścieżkę migracji NAS).

#### B2. Brak karty w backlogu na sam docelowy produkt Portainer/Synology
- **Dowód:** Przegląd wszystkich 9 kamieni milowych (`m-0`–`m-8`) i 10 otwartych kart.
- **Opis:** Żaden kamień milowy nie kończy się przygotowaniem stacku Portainera ani procedurą aktualizacji istniejącej instancji w `/volume2/docker/patron`. Ostatni kamień produktowy (`m-6`) kończy się wyłącznie odbiorem E2E na tymczasowym stacku dev.
- **Skutek:** Nawet po zamknięciu wszystkich 77 kart Tom nadal nie będzie miał gotowego stacku do wklejenia w Portainerze.
- **Sugestia audytora:** Dodać krótki kamień milowy (2–3 karty): gotowy stack `runtime/portainer/` (z obrazem S3/MinIO i bramą routującą frontend + `/patron/*`), ścieżka aktualizacji schematu istniejącej bazy i instrukcja wdrożenia w Portainerze.

---

### 2.6. Skille, pluginy i konfiguracje harnessów

**Fakty:**
- `tools/setup.mjs:5–8` pobiera do `.work/skills/` i linkuje do `.agents/skills/`:
  - **15 skilli** z `obra/superpowers@522986d` (v7.1.0),
  - **2 skille** z `docker/skills@80c327c` (`docker-build-strategies`, `docker-compose-patterns`).
- Dodatkowo w repo są **2 własne skille**: `.agents/skills/patron-gate/SKILL.md` i `.agents/skills/patron-task/SKILL.md`.
- `.claude/skills` i `.opencode/skills` to symlinki do `../.agents/skills` (dobre rozwiązanie — jedno źródło prawdy).

#### S1. Nadmiarowa instalacja całego pakietu Superpowers (15 skilli) i nieefektywne użycie skilli Docker
- **Dowód:** `tools/setup.mjs:6`, listing `.agents/skills/` (19 pozycji łącznie).
- **Opis:** Zamiast selektywnego wyboru (tak jak zrobiono dla `docker/skills`), `tools/setup.mjs` przekazuje `null` dla `obra/superpowers`, instalując wszystkie 15 skilli — w tym zbędne w tym repo `brainstorming`, `diagnosing-superpowers`, `writing-skills`, `using-git-worktrees`, `finishing-a-development-branch`. Z kolei mimo podpięcia `docker-build-strategies` i `docker-compose-patterns`, w repo nie zastosowano podstawowych praktyk z tych skilli (Buildx cache w CI, lekkie obrazy runtime zamiast `node:22-bookworm-slim` dla statycznej binarki Go w `runtime/storage/Dockerfile:9`).
- **Skutek:** Szum w katalogu skilli (dodatkowe tokeny w kontekście harnessów) bez mierzalnej korzyści w jakości konfiguracji Docker/CI.
- **Sugestia audytora:** Zawęzić listę z `obra/superpowers` w `tools/setup.mjs` do 4–5 realnie używanych skilli (np. `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `executing-plans`), usuwając resztę zgodnie z KISS.

#### S2. Poczwórna duplikacja definicji subagenta `patron-review` z rozbieżnymi uprawnieniami
- **Dowód:** `.agents/agents/patron-review.md`, `.claude/agents/patron-review.md`, `.codex/agents/patron-review.toml`, `.opencode/agents/patron-review.md`.
- **Opis:** Ten sam recenzent read-only zdefiniowany jest w 4 osobnych plikach o lekko różniących się instrukcjach i niejednolitych barierach dostępu (tylko wersja `.opencode/agents/patron-review.md:5–18` blokuje odczyt `*.env*`, `*.key`, `*.pem`, `.work/**`; wersja `.claude/agents/patron-review.md` daje `tools: Read, Grep, Glob` bez reguł deny na `.env`/`.work`).
- **Skutek:** Ryzyko rozjazdu reguł bezpieczeństwa między harnessami i koszt utrzymania 4 kopii przy każdej zmianie zasad.
- **Sugestia audytora:** Wybrać docelowy harness po benchmarku i utrzymywać definicję tylko dla faktycznie używanych harnessów (albo generować je z jednego źródła prawdy w `tools/setup.mjs`), ujednolicając blokadę odczytu `.env*` i `.work/**`.

---

### 2.7. Dokumentacja

**Fakty:** `README.md` (1,8 KB), `AGENTS.md` (3,8 KB), `UPSTREAM-EXCEPTIONS.md` (7,2 KB), `docs/runtime.md` (16,3 KB), `docs/publishing.md` (10,1 KB), `docs/models.md`, `docs/workspace.md`, `backlog/docs/Plan-*.md` oraz **58 plików** w `docs/reports/` (`00-workspace.md` … `57-integracje-ezcpa.md` + `README.md`).

#### D1. Przerost raportów etapowych (58 plików) kosztem dokumentacji wdrożeniowej
- **Dowód:** `docs/reports/00–57` (58 plików w 3 dni pracy), brak dokumentacji dla Portainera/Synology w `docs/`.
- **Opis:** Model wygenerował 58 osobnych raportów (często po jednym commicie na raport), natomiast `docs/runtime.md` opisuje wyłącznie lokalny `patron-dev` na `127.0.0.1` uruchamiany przez `node runtime/up.mjs`. Ponadto raporty `54–57` i `docs/workspace.md` opisują konfigurację lokalnego EZCPA na Rivendell zamiast samego projektu.
- **Skutek:** Duży szum dokumentacyjny przy braku krótkiego, jednoznacznego runbooka „jak wdrożyć i zaktualizować Patrona w Portainerze na Synology”.
- **Sugestia audytora:** Zastąpić raporty per-commit jednym skondensowanym `CHANGELOG.md` (lub raportem na kamień milowy), a w `docs/` dodać zwięzły runbook `docs/portainer.md` (wymagane zmienne, sieci, wolumeny, upgrade bazy, rollback po digestach).

---

### 2.8. Testy i stan drzewa roboczego

**Fakty:**
- **28 plików testów jednostkowych** w `tests/*.test.mjs` (~214 wywołań `test()`), 1 test integracyjny frontendu (`tests/frontend/catalog.test.tsx`), 5 skryptów testów obrazu (`tests/image/*` + `tools/smoke.sh`) oraz **20 modułów E2E** w `tests/e2e/`.
- `tools/smoke.sh` jest dobrze zaprojektowany: sprawdza UID 1100 (`patron`), brak wycieku sekretów do env/logów, nagłówek CSP frontendu, `/health` backendu w 3 wariantach `PATRON_MODELS`, 4 adaptery LLM, 7 MCP i `runtime/probe.cjs` przy `--network none`.

#### T1. Niecommitowane zmiany robocze i 3 otwarte regresje w `PB-068`
- **Dowód:** `git status -sb` (9 zmodyfikowanych plików, 2 nieśledzone: `tests/e2e/run.mjs`, `tests/run.test.mjs`), `git diff tests/steps.test.mjs`, `docs/reports/57-integracje-ezcpa.md`.
- **Opis:** W drzewie roboczym leży nieukończona implementacja `PB-061` (rozdzielenie `--stage` i `--promote` w `patron.yml` i `tools/publish.sh`) oraz `PB-068` (runner E2E `tests/e2e/run.mjs` i testy `tests/steps.test.mjs`). Raport `57-integracje-ezcpa.md` potwierdza, że dodane testy odtworzyły regresje obsługi sygnału `SIGTERM` podczas operacji synchronicznej oraz nietypowych wyjątków (`StepFailure`), które nie zostały jeszcze naprawione.
- **Skutek:** Repo na Rivendell jest w stanie pośrednim (niespójnym z `origin/main`), a bez domknięcia `PB-068` i `PB-061` nie da się wykonać `PB-069` (przegląd receptury przed zatwierdzeniem hashu) ani `PB-043` (pełny odbiór E2E w Actions).
- **Sugestia audytora:** Domknąć naprawy `SIGTERM`/`StepFailure` w `tests/e2e/steps.mjs` (`PB-068`), zweryfikować testy jednostkowe i zacommitować spójny etap `PB-061` + `PB-068` przed kolejnym krokiem (`PB-069`).

---

## 3. Uwagi drugorzędne i kosmetyczne

1. **`runtime/storage/Dockerfile:9`:** Statyczna binarka Go (`CGO_ENABLED=0`) kopiowana jest do obrazu `node:22-bookworm-slim` (~200 MB) wyłącznie po to, aby healthcheck w `compose.yaml:146` mógł wykonać `node -e "fetch(...)"`. Lżejszą i czystszą opcją jest gotowy przypięty obraz S3-compatible lub minimalny obraz bazowy (`debian-slim`/`alpine` z prostym `curl`/`wget` lub małym helperem).
2. **`.work/` na dysku (401 MB):** Katalog `.work/` (poprawnie ignorowany przez `.gitignore`) zawiera ponad 100 porzuconych skryptów diagnostycznych i logów w `.work/dev/` (w tym `.work/dev/.env`). Warto go okresowo czyścić, żeby nie mylił kolejnych sesji agentów.
3. **Brak weryfikacji `tools/guard.mjs` w pre-commit:** `.githooks/pre-commit` uruchamia `node tools/staged.mjs`, ale pełna weryfikacja (`npm run verify`) pozostaje ręczna; przy częstych commitach warto pamiętać o jej uruchamianiu na granicy etapu.

---

## 4. Priorytetyzowana lista działań (ścieżka do wdrożenia w Portainerze)

Kolejność sugerowana przez audytora (od najwyższego priorytetu):

1. **Domknąć i zacommitować bieżący WIP (`PB-068` + `PB-061`):** naprawić 3 regresje `SIGTERM`/`StepFailure` w `tests/e2e/steps.mjs`, zamknąć spójnie `PB-061` i `PB-068`, aby wyczyścić drzewo robocze.
2. **Naprawić architekturę bramki `PATRON_APPROVED_RECIPE` i odblokować CI:** odciąć `sync` od hashu testów/narzędzi (albo zawęzić hash do realnej receptury obrazu), wykonać `PB-069` i uzyskać decyzję właściciela o aktualizacji `PATRON_APPROVED_RECIPE` w GitHub Variables, aby przywrócić zielony build z nowymi rozszerzeniami (`SCHEMA`, `SKILLS`, `EMBED`, `OCR`, `PG-INDEX`).
3. **Zrównoleglić GitHub Actions (wykorzystać 7–12 z 20 VM) i dodać cache Buildx:**
   - macierz 7× dla `bundle-mcp` z cache po SHA konektorów,
   - równoległe joby testów (`repo`, `backend`, `frontend`),
   - równoległe joby `build-backend` / `build-frontend` z `type=gha`,
   - wydzielony/scache'owany obraz MinIO oraz podział E2E na 3–6 równoległych suit zamiast jednego jobu 100 min.
4. **Przygotować docelowy stack dla Portainera na Synology (`runtime/portainer/`) i ścieżkę upgrade'u bazy:**
   - stack z samych obrazów po digestach (bez `build:` i bez `runtime/up.mjs`),
   - brama routująca `/` → frontend, `/backend/*` → backend, ścieżki Supabase → `api-gw`, `/patron/*` → MinIO (zgodnie z `/volume2/docker/patron/Caddyfile`),
   - zweryfikowane pobieranie plików (presigned URL / publiczny endpoint R2),
   - idempotentna procedura migracji schematu dla istniejącej bazy na NAS (bez blokującego healthchecku `sha256sum` z `compose.yaml:36`).
5. **Wykonać odbiór E2E (`PB-043`) i bezpieczną migrację na NAS:** zamrozić obecne kontenery/snapshot BTRFS na NAS przed promocją `latest`, przełączyć stack w Portainerze na parę digestów z nowego `release.json`.
6. **Porządki utrzymaniowe (po wdrożeniu):** wydzielić `m-8` (EZCPA/harnessy) poza repo `patron-build`, przyciąć `obra/superpowers` w `tools/setup.mjs` do 4–5 skilli, ograniczyć duplikację `patron-review`, skonsolidować `docs/reports/` i dodać krótki runbook `docs/portainer.md`.

---

## 5. Kontrole niewykonane / niemożliwe (z przyczyną)

| Kontrola | Przyczyna niewykonania |
|---|---|
| Bezpośredni odczyt listy tagów i digestów z prywatnego repo `concept5400/patron` na Docker Hub | Repo jest prywatne; brak dostępu do `DOCKERHUB_TOKEN` (zakaz odczytu sekretów). Stan opublikowanej pary zweryfikowano pośrednio przez `release.json` i logi runu `52441616115`. |
| Odczyt działających kontenerów i stacków w Portainerze bezpośrednio na NAS (`ds1821`) | Brak połączenia SSH/API do NAS i Portainera w ramach bieżących uprawnień; sprawdzono wyłącznie zasób NFS `/volume2/docker/patron` (bez odczytu `*.env`) oraz `docker ps` na Rivendell. |
| Uruchomienie `npm test`, `node tools/guard.mjs` i testów E2E | Twardy wymóg trybu wyłącznie do odczytu (bez uruchamiania buildów, workflowów i testów modyfikujących stan / tworzących kontenery). Spójność `changes/*` z `policy/contract.json` zweryfikowano statycznie przez `sha256sum`, a status regresji `PB-068` na podstawie `git diff tests/steps.test.mjs` i `docs/reports/57-integracje-ezcpa.md`. |
| Odczyt zawartości `.work/dev/.env`, `/volume2/docker/patron/backend.env` i `frontend.env` | Zakaz odczytu i ujawniania sekretów. |
