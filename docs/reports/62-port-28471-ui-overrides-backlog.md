# 62 · Port `28471`, porządek w `Backlog.md`, odwracalne skrypty UI (`UI-I18N-PL`, `HIDE-MCP-WARNING-BANNER`, `CLOUD-CONSENT-UI`) i promocja `:latest`

- Data (UTC): 2027-01-01
- Zadanie: `PB-086` (Done); uporządkowanie `PB-035`, `PB-040`, `PB-043`, `PB-061`, `PB-062`, `PB-078`, `PB-079` (Done) oraz archiwizacja `PB-045`, `PB-046`, `PB-047`, `PB-069`
- Commity: `9acedfe`, `0141823`, automatyczna promocja `compose.yaml` + `README.md` z przebiegu `53166235274`
- Przebiegi GitHub Actions:
  - Build bezsekretowy + audyt wycieków + 3 skrypty UI: [53161744080](https://github.com/elconcept/patron-build/actions/runs/53161744080) (`build` + audyt PASS, `sha-eb57d923e99d81c20e98cb06`)
  - Pełny 9-VM równoległy odbiór E2E na porcie `28471` + zapis zrzutów + promocja `:latest`: [53166235274](https://github.com/elconcept/patron-build/actions/runs/53166235274) — **9/9 PASS + promocja PASS**

## Opublikowana para obrazów (`:latest`, bezsekretowa)

- Tag wydania: `sha-eb57d923e99d81c20e98cb06`
- `concept5400/patron:backend-latest`: `sha256:62b2e64c872e1c093c9b83ef5eaa0192972376a9990808642f992dcb5f6b3489`
- `concept5400/patron:frontend-latest`: `sha256:dbd5f3380f790b6102d3fdcab45d42cde4047485a72a396dcb3eabf38bee1ec1`
- `concept5400/patron:setup-53155916850-1`: bez zmian (bezsekretowy)

## Zakres zmian (`PB-086`)

1. **Zmiana domyślnego portu hosta `8080` → `28471`**:
   - Zaktualizowano `compose.yaml`, `README.md`, `.env.example`, `.github/workflows/e2e.yml` i `tests/e2e/ci-runner.mjs` (`${PATRON_BIND_ADDR:-0.0.0.0}:${PATRON_PORT:-28471}:8080`).
2. **Porządek w `Backlog.md`**:
   - Zamknięto 7 zweryfikowanych i dostarczonych zadań (`PB-035`, `PB-040`, `PB-043`, `PB-061`, `PB-062`, `PB-078`, `PB-079`).
   - Zarchiwizowano 4 przestarzałe zadania przed-MVP / Tailscale / CPA (`PB-045`, `PB-046`, `PB-047`, `PB-069` → `backlog/archive/tasks/`).
   - Jedyne otwarte zadanie `To Do` to `PB-085` (oczekuje na decyzję właściciela dot. publicznego repozytorium Docker Hub / GHCR).
3. **`UI-I18N-PL` (`changes/ui-i18n-pl.mjs`)**:
   - Precyzyjny, odwracalny skrypt etapu budowy podmieniający 18 wystąpień pozostałych angielskich literałów (`Tabular Review`, `Tabular Reviews`, `Assistant in Tabular Review`, `Add Subfolder`, `Add Documents`) na polskie odpowiedniki w 7 komponentach frontendu.
   - W trybie build (nie-strict) bezpiecznie pomija wpisy, jeśli upstream poprawi tłumaczenie; w `tools/guard.mjs` (`--strict`) wykrywa dryf.
4. **`HIDE-MCP-WARNING-BANNER` (`changes/hide-mcp-warning-banner.mjs`)**:
   - Chirurgiczny, odwracalny skrypt etapu budowy usuwający wyłącznie montowanie górnego czerwonego banera `<McpSecurityBanner />` w `frontend/src/app/(pages)/layout.tsx`.
   - Zero ingerencji w działanie MCP Security Gateway, `/admin/audit` ani dolny pasek `PerimeterBar` (`BRAMKA MCP aktywna`).
5. **`CLOUD-CONSENT-UI` (`changes/cloud-consent-ui.mjs`)**:
   - Chirurgiczny, odwracalny skrypt etapu budowy w `frontend/src/app/components/projects/ProjectPage.tsx`: odczytuje `useEgressConfig()`, dzięki czemu przy globalnym `PATRON_ALLOW_PRIVILEGED_CLOUD=true` checkbox `Model chmurowy` wyświetla spójny stan `[✓]` (`checked` + `disabled`) z opisowym polskim dymkiem zamiast mylącego odznaczonego pola pod banerem „model chmurowy DOZWOLONY”. Przy `PATRON_ALLOW_PRIVILEGED_CLOUD=false` zachowuje 100% natywną obsługę per-sprawa (ADR-0128).
6. **Poprawki stabilności testów E2E**:
   - `tests/e2e/skills.mjs`: zamiana `fetch()` (undici, twardy domyślny `headersTimeout=300s`) na `node:http` z `timeout: 585s`, usuwając fałszywe błędy `fetch failed` przy wolniejszych odpowiedziach `openrouter/free`.
   - `tests/e2e/ci-runner.mjs`: oczekiwanie na `networkidle` przed restartem `backend` w OCR oraz jawne asercje E2E dla `UI-I18N-PL`, `HIDE-MCP-WARNING-BANNER` i `CLOUD-CONSENT-UI`.
   - `.github/workflows/e2e.yml`: pobieranie `patron-web` przed `docker logout`, aby nie trafiać na współdzielony limit anonimowych pulli Docker Hub.

## Dowody testów

- Lokalne (57/57 PASS): `node tools/guard.mjs` (15 zatwierdzonych odstępstw), `tests/ui-overrides.test.mjs`, `tests/guard.test.mjs`, `tests/catalog.test.mjs`, `tests/models.test.mjs`, `tests/public-origin.test.mjs`, `tests/reads.test.mjs`, `tests/e2e/engines.test.mjs`, parzystość YAML `compose.yaml` ↔ `README.md`.
- CI ([run 53166235274](https://github.com/elconcept/patron-build/actions/runs/53166235274)): **9/9 PASS**, w tym wizualnie potwierdzone zrzuty w [docs/e2e/screenshots/bootstrap-auth-assistant.png](../e2e/screenshots/bootstrap-auth-assistant.png) oraz [docs/e2e/screenshots/case-files-upload.png](../e2e/screenshots/case-files-upload.png).
