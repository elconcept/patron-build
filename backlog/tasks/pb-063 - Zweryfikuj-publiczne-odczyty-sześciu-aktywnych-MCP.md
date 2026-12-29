---
id: PB-063
title: Zweryfikuj publiczne odczyty sześciu aktywnych MCP
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T22:00:28Z'
updated_date: '2026-12-29T23:36:45Z'
field_updated_at:
  status: '2026-12-29T23:36:45.927Z'
  assignee: '2026-12-29T22:02:56.788Z'
  content: '2026-12-29T23:36:45.927Z'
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
  - at: '2026-12-29T22:02:56Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T23:36:45Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/reads.cjs, tests/reads.test.mjs, docs/reports. Natywne wywołania SAOS, NSA, ISAP, KRS, EU Compliance i EUREKA w backendzie. Repertorium oraz EU SPARQL pozostają w PB-040 po zatwierdzeniu przez Operatora.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Każdy z sześciu konektorów zwraca oczekiwany publiczny fakt. Odpowiedź wskazuje źródło lub zawiera sprawdzalny znacznik merytoryczny.
- [x] #2 Błąd protokołu, brak narzędzia, wynik pusty i niezgodny odrzucają próbę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Natywne wywołania przez runMcpTool i negatywne testy bez logowania zapytań i danych uwierzytelniających.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
6/6 potwierdzonych faktów w dwóch przebiegach w Compose po powrocie CBOSA. 16 testów kontraktu. Raport 47.
<!-- SECTION:FINAL_SUMMARY:END -->
