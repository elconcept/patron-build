---
id: PB-075
title: Połącz klienty z profilami CPA przez integracje one-click
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T01:12:59Z'
updated_date: '2026-12-30T04:04:57Z'
field_updated_at:
  status: '2026-12-30T04:04:57.000Z'
  assignee: '2026-12-30T03:20:05.391Z'
  content: '2026-12-30T04:04:57.000Z'
labels: []
milestone: m-8
dependencies:
  - PB-074
documentation:
  - doc-002
priority: high
ordinal: 75000
workflow_history:
  - at: '2026-12-30T01:12:59Z'
    status: To Do
  - at: '2026-12-30T03:20:05Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T04:04:57Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prywatne profile klientów i GUI, docs/workspace.md, docs/reports. Sprawdź wsparcie każdego zainstalowanego klienta i nie usuwaj istniejących MCP.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sprawdź aktywny profil, katalog i dostępność narzędzi w obsługiwanych klientach.
- [x] #2 Udokumentuj sposób ponowienia i oddziel brak obsługi od błędu konta.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Potwierdź odczyt ustawień przez klienty i możliwość cofnięcia zmian.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
9/9 klientów zsynchronizowanych przez GUI, Pi z wtyczką. Próby funkcji w czterech protokołach i delegacja przez OpenCode. Update zachowuje hooki oraz MCP. Odrębny Gemini ACP wymaga logowania.
<!-- SECTION:FINAL_SUMMARY:END -->
