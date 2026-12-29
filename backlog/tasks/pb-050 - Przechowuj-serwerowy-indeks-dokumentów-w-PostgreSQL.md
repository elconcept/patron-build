---
id: PB-050
title: Przechowuj serwerowy indeks dokumentów w PostgreSQL
status: To Do
assignee: []
created_date: '2026-12-29T15:52:49Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes, policy, tools/guard.mjs, tests, runtime/probe.cjs, rejestr i raporty. Przy Supabase zapisz fragmenty z OCR i wektory w PostgreSQL. Zachowaj wyszukiwanie i tryb desktopowy.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 PostgreSQL przechowuje treść stron i wektory dostępne dla istniejących ścieżek aplikacji.
- [ ] #2 Wyszukanie działa po restarcie i ponowne indeksowanie nie dubluje wyników.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź wyniki odczytu, parytet rankingu i usunięcie fragmentów wraz z dokumentem.
<!-- DOD:END -->
