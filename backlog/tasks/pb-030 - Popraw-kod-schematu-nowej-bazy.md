---
id: PB-030
title: Popraw kod schematu nowej bazy
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:10Z'
updated_date: '2026-12-29T16:23:40Z'
field_updated_at:
  status: '2026-12-29T16:23:40.927Z'
  assignee: '2026-12-29T15:07:55.782Z'
  content: '2026-12-29T16:23:40.927Z'
labels: []
milestone: m-5
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 30000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
  - at: '2026-12-29T15:07:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:23:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/schema.patch, policy/contract.json, tools/guard.mjs, tests/{schema,guard}.test.mjs, docs/reports i UPSTREAM-EXCEPTIONS.md. Zmiany SCHEMA oraz niezmieniona definicja UP ze skryptu 011 dla biblioteki skilli. Wyłącznie nowa baza Compose.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Skrypt w sprawdzonej kopii tworzy chats przed mutation_approvals i obsługuje czterech dostawców.
- [x] #2 Prawa service_role ograniczono do nazwanych obiektów i operacji. Dodatkowy GRANT oraz zmiana wejścia blokują procedurę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 npm run verify i załadowanie SQL w transakcji na nowym Postgresie Supabase.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Nowy Supabase PG17, 21 tabel w jednej transakcji, próba czterech dostawców, profilu i audytu. npm run verify przeszedł. Raport 20.
<!-- SECTION:FINAL_SUMMARY:END -->
