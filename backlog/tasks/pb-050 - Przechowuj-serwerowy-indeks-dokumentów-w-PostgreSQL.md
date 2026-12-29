---
id: PB-050
title: Przechowuj serwerowy indeks dokumentów w PostgreSQL
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:52:49Z'
updated_date: '2026-12-29T18:23:44Z'
field_updated_at:
  status: '2026-12-29T18:23:44.163Z'
  assignee: '2026-12-29T16:54:12.725Z'
  content: '2026-12-29T18:23:44.163Z'
labels: []
milestone: m-5
dependencies:
  - PB-030
  - PB-048
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 50000
workflow_history:
  - at: '2026-12-29T15:52:49Z'
    status: To Do
  - at: '2026-12-29T16:54:12Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T18:23:44Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes, policy, tools/guard.mjs, tests, runtime/probe.cjs, rejestr i raporty. Przy Supabase zapisz fragmenty z OCR i wektory w PostgreSQL. Zachowaj wyszukiwanie i tryb desktopowy.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 PostgreSQL przechowuje treść stron i wektory dostępne dla istniejących ścieżek aplikacji.
- [x] #2 Wyszukanie działa po restarcie i ponowne indeksowanie nie dubluje wyników.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź wyniki odczytu, parytet rankingu i usunięcie fragmentów wraz z dokumentem.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Supabase PG17, wektory 384, parytet rankingu po restarcie, aktualizacja i usunięcie z ciepłej pamięci, odrzucenie wadliwego wektora. Dwie kompilacje, regresja upstreamu i 108 prób verify w drzewie roboczym zaliczone.
<!-- SECTION:FINAL_SUMMARY:END -->
