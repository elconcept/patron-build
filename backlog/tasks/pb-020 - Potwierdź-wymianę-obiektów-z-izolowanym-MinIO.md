---
id: PB-020
title: Potwierdź wymianę obiektów z izolowanym MinIO
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T01:04:40Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Próba operatora wyłącznie w tymczasowych kontenerach. Użyj lokalnego gotowego backendu, efemerycznego serwera i syntetycznych danych. W repo tylko dokumentacja i raport z prób. Bez ingerencji w obraz, publikacji, danych lub usług docelowych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Obiekt odczytany przez SDK i podpisany URL ma właściwą treść.
- [ ] #2 Usunięcie działa, a stary link nie zwraca obiektu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Odtwarzalny opis wersji i testu, likwidacja danych po próbie.
<!-- DOD:END -->
