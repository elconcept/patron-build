---
id: PB-032
title: Uruchom usługi Compose i prywatny bucket
status: To Do
assignee: []
created_date: '2026-12-29T15:05:11Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
compose.yaml, runtime/db, runtime/storage, runtime/up.mjs, tests/compose.test.mjs, docs/runtime.md, docs/reports. Pusta baza, izolacja, kontrola stanu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 docker compose config -q i up uruchamiają PostgreSQL, Auth, REST, bramę Supabase, MinIO i oba obrazy Patron.
- [ ] #2 Bucket odmawia anonimowego GET. Ponowny start nie wykonuje DDL na istniejącej bazie.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź stan usług, integralność schematu oraz zapis, odczyt i odmowę dla obiektu.
<!-- DOD:END -->
