---
id: PB-063
title: Zweryfikuj publiczne odczyty sześciu aktywnych MCP
status: To Do
assignee: []
created_date: '2026-12-29T22:00:28Z'
labels: []
milestone: m-6
dependencies:
  - PB-029
  - PB-054
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 63000
workflow_history:
  - at: '2026-12-29T22:00:28Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/reads.cjs, tests/reads.test.mjs, docs/reports. Natywne wywołania SAOS, NSA, ISAP, KRS, EU Compliance i EUREKA w backendzie. Repertorium oraz EU SPARQL pozostają w PB-040 po zatwierdzeniu przez Operatora.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Każdy z sześciu konektorów zwraca oczekiwany publiczny fakt. Odpowiedź wskazuje źródło lub zawiera sprawdzalny znacznik merytoryczny.
- [ ] #2 Błąd protokołu, brak narzędzia, wynik pusty i niezgodny odrzucają próbę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Natywne wywołania przez runMcpTool i negatywne testy bez logowania zapytań i danych uwierzytelniających.
<!-- DOD:END -->
