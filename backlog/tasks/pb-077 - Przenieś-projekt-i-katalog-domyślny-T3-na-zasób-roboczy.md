---
id: PB-077
title: Przenieś projekt i katalog domyślny T3 na zasób roboczy
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T02:13:17Z'
updated_date: '2026-12-30T02:58:46Z'
field_updated_at:
  status: '2026-12-30T02:58:46.579Z'
  assignee: '2026-12-30T02:13:17.979Z'
  content: '2026-12-30T02:58:46.579Z'
labels: []
milestone: m-8
dependencies: []
documentation:
  - doc-002
priority: high
ordinal: 77000
workflow_history:
  - at: '2026-12-30T02:13:17Z'
    status: To Do
  - at: '2026-12-30T02:13:17Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T02:58:46Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ustawienia hosta i projektu w T3 Code, przeniesienie katalogu roboczego z zachowaniem historii, plików prywatnych i zmian w toku. W repo tylko backlog/docs i docs/reports. Nie publikuj szczegółów infrastruktury.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 T3 wskazuje działające repo pod nową ścieżką, bez katalogu właściciela. Zweryfikuj ustawienie domyślne nowych projektów.
- [x] #2 Ta sama historia, stan zmian, submoduł, uprawnienia, prywatne pliki, testy i zgodność ścieżek z aktywnym stosem.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Porównaj kopię, zwolnij miejsce po weryfikacji i potwierdź dostęp klientów.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Projekt i domyślny katalog T3 potwierdzone po zmianie. Porównanie kopii, kontrola obu repozytoriów, 11 zdrowych usług, dwa testy warsztatu. Odzyskano około 10 GiB na dysku systemowym.
<!-- SECTION:FINAL_SUMMARY:END -->
