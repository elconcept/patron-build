---
id: PB-030
title: Popraw kod schematu nowej bazy
status: To Do
assignee: []
created_date: '2026-12-29T15:05:10Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/schema.patch, policy/contract.json, tools/guard.mjs, tests/{schema,guard}.test.mjs, docs/reports. Tylko wpis SCHEMA.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Skrypt w sprawdzonej kopii tworzy chats przed mutation_approvals i obsługuje czterech dostawców.
- [ ] #2 Prawa service_role ograniczono do nazwanych obiektów i operacji. Dodatkowy GRANT oraz zmiana wejścia blokują procedurę.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm run verify i załadowanie SQL w transakcji na nowym Postgresie Supabase.
<!-- DOD:END -->
