---
id: PB-072
title: Sprawdź aktywne pule i profile wykonawców CPA
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T01:12:58Z'
updated_date: '2026-12-30T01:24:18Z'
field_updated_at:
  status: '2026-12-30T01:24:18.904Z'
  assignee: '2026-12-30T01:13:00.841Z'
  content: '2026-12-30T01:24:18.904Z'
labels: []
milestone: m-8
dependencies: []
references:
  - AGENTS.md
documentation:
  - doc-002
priority: high
ordinal: 72000
workflow_history:
  - at: '2026-12-30T01:12:58Z'
    status: To Do
  - at: '2026-12-30T01:13:00Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T01:24:18Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prywatna kopia i odczyt konfiguracji CPA, docs/workspace.md, AGENTS.md, role patron-review, patron-task, backlog/docs, docs/reports. Rozdziel model testu aplikacji od wyboru wykonawcy. Bez dostępu delegatów do ustawień hosta.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Porównaj katalog z działającym API i potwierdź wywołanie narzędzia przez silny model.
- [x] #2 Instrukcje i profile dopuszczają wskazane pule CPA i zachowują HARDGATE.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Zweryfikuj prywatną kopię oraz wykonanie zlecenia przez wskazany model.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Sprawdzone kopie siedmiu plików, narzędzie i odpowiedź czterech modeli, delegacja przez OpenCode do Hydrogen na Vertex oraz 215 testów i HARDGATE.
<!-- SECTION:FINAL_SUMMARY:END -->
