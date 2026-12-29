---
id: PB-054
title: Sprawdź wspólny adres WWW i inicjalizację Operatora
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T19:08:23Z'
updated_date: '2026-12-29T19:16:12Z'
field_updated_at:
  status: '2026-12-29T19:16:12.503Z'
  content: '2026-12-29T19:16:12.503Z'
labels: []
milestone: m-5
dependencies:
  - PB-033
  - PB-034
documentation:
  - doc-002
ordinal: 54000
workflow_history:
  - at: '2026-12-29T19:08:24Z'
    status: In Progress
  - at: '2026-12-29T19:16:12Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/up.mjs, runtime/accounts.mjs, runtime/gateway, compose.yaml, docs/runtime.md, tests/e2e/bootstrap.mjs, backlog i docs/reports. Wydziel niezależną część PB-035. Zostaw obowiązkowe potwierdzenie obu decyzji i pełnego startu w PB-035.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Oba obrazy i 3 parametry Next mają potwierdzoną zgodność, a API i Auth współdzielą origin bez zmiany CSP.
- [x] #2 Działają sesja Operatora, profil przez bramę i obie flagi chmury. Błąd rejestracji MCP zatrzymuje pełny start.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź zmianę obrazu pod lokalnym tagiem, HTTP i próbę ze zmienionym wejściem. Pełne E2E nadal wymaga PB-035.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Wspólny origin przeszedł sesję, CORS i CSP, klucz zmieniony w próbie został odrzucony. Po wykryciu starego manifestu odtworzono backend. PB-035 czeka na Retry-After, pełny start niezaliczony.
<!-- SECTION:FINAL_SUMMARY:END -->
