---
id: PB-068
title: Uruchom scenariusze i przerwij odbiór przy braku dowodów
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T23:29:43Z'
updated_date: '2027-01-01T01:35:42Z'
field_updated_at:
  status: '2027-01-01T01:35:42.941Z'
  assignee: '2026-12-30T00:19:50.163Z'
  content: '2027-01-01T01:35:42.941Z'
labels: []
milestone: m-6
dependencies:
  - PB-064
  - PB-065
  - PB-067
  - PB-039
  - PB-041
  - PB-042
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 68000
workflow_history:
  - at: '2026-12-29T23:29:43Z'
    status: To Do
  - at: '2026-12-30T00:19:50Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T01:35:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/{run,steps,bootstrap,instance}.mjs, tests/{steps,run,instance}.test.mjs, docs/runtime.md, docs/reports. Połącz scenariusze, potwierdź trwałość po restarcie. Wadliwy krok nie może zwrócić sukcesu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każda kontrola włącznie z działającymi obrazami, dwoma startami i ośmioma odpowiedziami jest wymagana.
- [x] #2 Po błędzie sprzątanie działa bez emisji danych prywatnych. Dodatkowe próby nie ukrywają awarii.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź kolejność, wymagane zależności, brak wydania po błędzie i zachowanie przy przerwaniu. Odbiór pozytywny w PB-062 i PB-043.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Naprawiono StepFailure (zamknięty zbiór nazw kroków, pojedynczy odczyt message bez error.stack, zachowanie pierwotnego błędu przy awarii cleanup, rozdzielenie błędów raportowania od cleanup), obsługę SIGINT/SIGTERM (process.on, yieldToEventLoop 2x setImmediate, wyłączone handleSIGINT/handleSIGTERM w Playwright, obsługa EPIPE, rollback GITHUB_OUTPUT przez truncateSync przy sygnale i częściowym zapisie RLIMIT_FSIZE), weryfikację trwałości w scenarios().restart() przed drugim startem up() oraz opis w docs/runtime.md. Testy: 70/70 PASS (steps, run, instance, runtime) + HARDGATE OK; niezależna weryfikacja GPT Astra 6.3 Max (Round 4): PASS (w tym realne próby RLIMIT_FSIZE=74 i SIGTERM).
<!-- SECTION:FINAL_SUMMARY:END -->
