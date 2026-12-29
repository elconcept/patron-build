---
id: PB-062
title: Połącz próby na jednej odizolowanej parze
status: To Do
assignee: []
created_date: '2026-12-29T22:00:27Z'
updated_date: '2026-12-29T23:29:44Z'
field_updated_at:
  content: '2026-12-29T23:29:44.516Z'
labels: []
milestone: m-6
dependencies:
  - PB-041
  - PB-040
  - PB-035
  - PB-039
  - PB-042
  - PB-060
  - PB-068
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 62000
workflow_history:
  - at: '2026-12-29T22:00:27Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/run.mjs, tests/e2e/steps.mjs, tests/run.test.mjs, runtime/up.mjs, tests/runtime.test.mjs, docs/runtime.md, docs/reports. Potwierdź zgodność oczekiwanych digestów, profil bez kluczy i profil E2E, funkcje i sprzątanie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jedno polecenie wykonuje pełną listę prób w ustalonej kolejności, ze sprawdzeniem obu działających obrazów i osobnej sprawy DOCX.
- [ ] #2 Pominięcie, niezgodność, niepełny zapis lub błąd nie generują dowodu. Sprzątanie dotyczy tylko nowego projektu E2E.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Uruchom na parze lokalnej, sprawdź negatywne ścieżki bez ujawniania danych oraz zajętość dysku.
<!-- DOD:END -->
