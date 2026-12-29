---
id: PB-025
title: Ukryj automatyczny wpis Bielika w chmurowym katalogu
status: To Do
assignee: []
created_date: '2026-12-29T03:01:12Z'
labels: []
milestone: m-1
dependencies:
  - PB-024
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 25000
workflow_history:
  - at: '2026-12-29T03:01:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Zgoda właściciela z 29 grudnia ogranicza zmianę do widoczności opcji w ModelToggle.tsx. Dozwolone zmiany w changes/models.patch, jej sumie w policy/contract.json, wpisie MODELS, tests/models.test.mjs, tests/frontend/catalog.test.tsx, dokumentacji i karcie. Nie zmieniaj submodułu, backendu, formularza ani reguł wyboru.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Odtwórz niechcianą pozycję w teście. Sprawdź brak Bielika po poprawnym pobraniu katalogu chmurowego oraz przy ponownym załadowaniu profilu.
- [ ] #2 Zachowaj menu bez listy, mieszane i jawnie lokalne wybory, aliasy, zapisane ID oraz modele pomocnicze.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 npm run verify i testy Patron z React przechodzą. Koordynator porównał nakładki i wynik niezależnego przeglądu, opisał zakres i cofnięcie.
<!-- DOD:END -->
