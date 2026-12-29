---
id: PB-032
title: Uruchom usługi Compose i prywatny bucket
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:11Z'
updated_date: '2026-12-29T18:39:42Z'
field_updated_at:
  status: '2026-12-29T18:39:42.451Z'
  assignee: '2026-12-29T16:32:04.440Z'
  content: '2026-12-29T18:39:42.451Z'
labels: []
milestone: m-5
dependencies:
  - PB-030
  - PB-031
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 32000
workflow_history:
  - at: '2026-12-29T15:05:11Z'
    status: To Do
  - at: '2026-12-29T16:32:04Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T18:39:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
compose.yaml, runtime/db, runtime/storage, runtime/up.mjs, tests/compose.test.mjs, docs/runtime.md, README.md, .env.example, docs/reports. Pusta baza, izolacja, kontrola stanu. Aktualna instrukcja uruchomienia.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 docker compose config -q i up uruchamiają PostgreSQL, Auth, REST, bramę Supabase, MinIO i oba obrazy Patron.
- [x] #2 Bucket odmawia anonimowego GET. Ponowny start nie wykonuje DDL na istniejącej bazie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź stan usług, integralność schematu oraz zapis, odczyt i odmowę dla obiektu.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Dwa izolowane projekty Compose, 23 tabele, 9 zdrowych usług, odczyt i odmowa 403 bez sesji, brak zmian bazy i haseł po restarcie. 9 testów Compose, 115 w verify.
<!-- SECTION:FINAL_SUMMARY:END -->
