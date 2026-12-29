---
id: PB-025
title: Ukryj automatyczny wpis Bielika w chmurowym katalogu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T03:01:12Z'
updated_date: '2026-12-29T03:30:36Z'
field_updated_at:
  status: '2026-12-29T03:30:36.770Z'
  assignee: '2026-12-29T03:06:27.061Z'
  content: '2026-12-29T03:30:36.770Z'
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
  - at: '2026-12-29T03:06:27Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T03:30:36Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Zgoda właściciela z 29 grudnia ogranicza zmianę do widoczności opcji w ModelToggle.tsx. Dozwolone zmiany w changes/models.patch, jej sumie w policy/contract.json, wpisie MODELS, tests/models.test.mjs, tests/frontend/catalog.test.tsx, dokumentacji i karcie. Nie zmieniaj submodułu, backendu, formularza ani reguł wyboru.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Odtwórz niechcianą pozycję w teście. Sprawdź brak Bielika po poprawnym pobraniu katalogu chmurowego oraz przy ponownym załadowaniu profilu.
- [x] #2 Zachowaj menu bez listy, mieszane i jawnie lokalne wybory, aliasy, zapisane ID oraz modele pomocnicze.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 npm run verify i testy Patron z React przechodzą. Koordynator porównał nakładki i wynik niezależnego przeglądu, opisał zakres i cofnięcie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Raport 13. Potwierdzono dwa błędy testem przed zmianą i poprawiono prezentację tylko w ModelToggle.tsx. Dwa przeglądy DeepSeek Free, zgodne 7260 porównań wyboru, 53 próby React pierwszej wiadomości. Wykonano 67 testów projektu, 2365 backendu, 301 frontendu i test menu. Przed zmianą sumy sprawdzono odmowę bramy.
<!-- SECTION:FINAL_SUMMARY:END -->
