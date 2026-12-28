---
id: PB-010
title: Zweryfikuj gotową parę obrazów
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T21:59:37Z'
updated_date: '2026-12-28T23:14:32Z'
field_updated_at:
  status: '2026-12-28T23:14:32.725Z'
  assignee: '2026-12-28T23:02:50.516Z'
  content: '2026-12-28T23:14:32.725Z'
labels: []
milestone: m-2
dependencies:
  - PB-002
  - PB-004
  - PB-005
  - PB-007
  - PB-008
  - PB-009
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 10000
workflow_history:
  - at: '2026-12-28T21:59:37Z'
    status: To Do
  - at: '2026-12-28T23:02:50Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T23:14:32Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/build.sh, tools/smoke.sh i testy. Wywołaj Compose bez wdrożenia. Sprawdź użytkownika, manifest, korpus i HTTP w izolacji bez prawdziwych danych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Obie usługi działają na obrazie w izolacji, z konfiguracją testową.
- [x] #2 Ten sam obraz przyjmuje dwa różne katalogi, a logi nie zawierają kluczy.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 bash tools/build.sh i test obrazów z dwoma konfiguracjami
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
bash tools/build.sh z syntetycznym publicznym env zbudował oba obrazy i uruchomił testy w izolacji. Kontenery UID 1100, HTTP i CSP, Supabase Auth/PostgREST, S3, oryginalny katalog + dwa zmienione, 4 adaptery, saldo, manifest, korpus i skan bramy. Zewnętrzne usługi zastąpiono atrapami na loopback.
<!-- SECTION:FINAL_SUMMARY:END -->
