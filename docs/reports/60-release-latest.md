# 60 · Wydanie `:latest` po pełnym 9/9 PASS w równoległym E2E

- **Data (UTC):** 2027-01-01
- **Zadania:** PB-082, PB-083
- **Przebieg GitHub Actions (pełny PASS + promocja):** [53151700781](https://github.com/elconcept/patron-build/actions/runs/53151700781)
- **Zrzuty z Chromium i raport E2E:** [docs/e2e/README.md](../e2e/README.md) (commit `7bb398c`)
- **Promocja w `compose.yaml`:** commit `b7e2baa`
- **Potwierdzona publikacja `:latest` na Docker Hub:**
  - Tag wydania: `sha-cd534c7741ea1be02aa83ac7` ([release.json](../../release.json))
  - `concept5400/patron:backend-latest` — `sha256:08ea8d6ad15d7a0c93db2b2237c7d7c14cc8c63cfabc050e6eb6a2bfbd422114`
  - `concept5400/patron:frontend-latest` — `sha256:f69225b660ff83fc0ecfeb4c8a036856c5380c7f5a71353bcf3bb6ec9c8aaf65`
  - `concept5400/patron:setup-53141640236-1`

## Zmiany i weryfikacja

- Zgodnie z decyzją właściciela z 2027-01-01 (opcja 2 po potwierdzeniu awarii zewnętrznego CBOSA `orzeczenia.nsa.gov.pl` również z łącza Netia) dodano w [tests/e2e/reads.cjs](../../tests/e2e/reads.cjs), [tests/e2e/check-engines.mjs](../../tests/e2e/check-engines.mjs), [tests/e2e/ci-runner.mjs](../../tests/e2e/ci-runner.mjs) i [`.github/workflows/e2e.yml`](../../.github/workflows/e2e.yml) 3-krotne ponowienie dla zewnętrznych portali publicznych oraz jawne rozróżnienie `WARN (external outage)` (wyłącznie dla 1–2 zewnętrznych portali publicznych zwracających `[upstream_error]`/błąd sieci po retry; brak rejestracji narzędzia, `verify_failed`, lokalny `eu-compliance`, `repertorium` i awaria >2 portali pozostają twardym `FAIL`).
- Testy lokalne: `52/52 PASS` (`engines`, `reads`, `connectors`, `ocr`, `guard`).
- Przebieg CI [53151700781](https://github.com/elconcept/patron-build/actions/runs/53151700781): **9/9 scenariuszy równoległych VM PASS** (`mcp-tools`: `PASS (WARN)` — 6/7 bundled + `repertorium__search_law: true`, `nsa__get_judgment` jawnie odnotowane jako `WARN (external outage)` w sekcji ostrzeżeń [docs/e2e/README.md](../e2e/README.md)), zapis 14 zrzutów Chromium oraz automatyczna promocja `:backend-latest`, `:frontend-latest` i domyślnych tagów w [compose.yaml](../../compose.yaml).

## Stan projektu

- `PB-080`, `PB-081`, `PB-082`, `PB-083` zamknięte jako `Done`.
- [compose.yaml](../../compose.yaml) na `main` wskazuje bezpośrednio wypromowaną parę `sha-cd534c7741ea1be02aa83ac7` oraz `setup-53141640236-1` i jest gotowy do wklejenia w Portainerze z wymaganą zmienną `PATRON_PUBLIC_URL`.
