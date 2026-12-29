---
id: PB-014
title: Przejrzyj granice i regresje
status: Done
assignee:
  - '@deepseek-free'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-29T00:01:18Z'
field_updated_at:
  status: '2026-12-29T00:01:18.101Z'
  assignee: '2026-12-28T23:34:13.160Z'
  content: '2026-12-29T00:01:18.102Z'
labels: []
milestone: m-3
dependencies:
  - PB-010
  - PB-011
  - PB-013
  - PB-016
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 14000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-28T23:34:13Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T00:01:18Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tylko odczyt. Porównaj wszystkie hunki z rejestrem, sprawdź zakres sekretów, odmowę po drift i ryzyko naruszenia zachowania przy braku env.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Raport zawiera dowód dla każdego wyjątku i listę braków.
- [x] #2 Koordynator odtworzył znalezione błędy albo udokumentował odrzucenie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 npm run verify i niezależny przegląd różnic
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Niezależna recenzja DeepSeek free potwierdziła 4 zakresy. URL obejmuje wyłącznie bazy i odczyt salda, MODELS zachowuje zapisane wybory i modele pomocnicze. NODE zmienia dwa FROM, kompilacja MCP wymaga Node 22.5+ według mcp-eu-compliance. WORKFLOWS kopiuje niezmieniony plik tylko w builderze. Odtworzono błąd częściowej publikacji i brak kontroli PR. Po poprawce testy obejmują parę pobraną z rejestru według digestów, blokadę jej promocji i sprawdzenie receptury przed kodem PR. Dodane testy bundlera. npm run verify 59/59. Założenie zaufania do administratorów repozytorium i rejestru pozostaje.
<!-- SECTION:FINAL_SUMMARY:END -->
