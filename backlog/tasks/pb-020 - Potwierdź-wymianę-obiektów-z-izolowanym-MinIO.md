---
id: PB-020
title: Potwierdź wymianę obiektów z izolowanym MinIO
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T01:04:40Z'
updated_date: '2026-12-29T01:11:27Z'
field_updated_at:
  status: '2026-12-29T01:11:27.681Z'
  content: '2026-12-29T01:11:27.682Z'
labels: []
milestone: m-2
dependencies:
  - PB-010
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
ordinal: 20000
workflow_history:
  - at: '2026-12-29T01:04:40Z'
    status: In Progress
  - at: '2026-12-29T01:11:27Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Próba operatora wyłącznie w tymczasowych kontenerach. Użyj lokalnego gotowego backendu, efemerycznego serwera i syntetycznych danych. W repo tylko dokumentacja i raport z prób. Bez ingerencji w obraz, publikacji, danych lub usług docelowych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Obiekt odczytany przez SDK i podpisany URL ma właściwą treść.
- [x] #2 Usunięcie działa, a stary link nie zwraca obiektu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Odtwarzalny opis wersji i testu, likwidacja danych po próbie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
MinIO z oficjalnych źródeł 9e49d5e w izolacji. Lokalny backend potwierdził PUT/GET, pobranie bez podpisu 403, podpisane 200, usunięcie i ponowne pobranie 404. Usunięto kontenery i próbne dane. Raport 09.
<!-- SECTION:FINAL_SUMMARY:END -->
