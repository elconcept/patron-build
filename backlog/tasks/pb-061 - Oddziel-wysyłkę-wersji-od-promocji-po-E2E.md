---
id: PB-061
title: Oddziel wysyłkę wersji od promocji po E2E
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T22:00:27Z'
updated_date: '2027-01-01T15:52:31Z'
field_updated_at:
  status: '2027-01-01T15:52:31.995Z'
  assignee: '2026-12-29T22:35:42.446Z'
  content: '2027-01-01T15:52:31.995Z'
labels: []
milestone: m-6
dependencies:
  - PB-059
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 61000
workflow_history:
  - at: '2026-12-29T22:00:27Z'
    status: To Do
  - at: '2026-12-29T22:35:42Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T05:28:04Z'
    from: In Progress
    status: Do odbioru Tomka
    checked: {ac: [1, 2], dod: [1]}
  - at: '2027-01-01T15:52:31Z'
    from: Do odbioru Tomka
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tools/publish.sh, tests/publish.test.mjs, .github/workflows/patron.yml, tests/workflow.test.mjs, docs/publishing.md i docs/reports. Zablokuj przesunięcie latest bez potwierdzenia dokładnej pary z Hub.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Po wznowieniu pojedynczy istniejący tag pozostaje nienaruszony. Obie wersje są pobierane i testowane po digestach.
- [x] #2 Promocja wymaga obu zgodnych digestów i dowodu E2E, aktualnych źródeł i main. Przy zmianie wejść lub awarii brak potwierdzonego wydania.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Testy przerwanej wysyłki i podmienionej pary. Uprawnienia publikacji oddzielone od prób funkcjonalnych.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: Wdrożono i sprawdzono poprawki z audytu GPT Astra 6.3 Max: osobne --stage-backend/--stage-frontend z kontrolą digestu z docker push, REQUIRE_EXPECTED_EXISTING=1 z utrwaleniem 71-bajtowego digestu w cache main (odczyt wyłącznie przy STAGED_CACHE_HIT=true), walidacja aktualności JWT w pull grant, kontrola resolveSources() w record, podsumowanie Published po push, wsparcie DOCKERHUB_READ_TOKEN, 25 mutacji negatywnych w workflow.test.mjs i regresja dwuprzebiegowa w publish.test.mjs. Zgodnie z dyrektywą MVP 06:24 CET zatrzymano Round 4 i przekazano do PR/GHA.

Uporzadkowane (2027-01-01): zakres potwierdzony w pelnym 9/9 E2E i promocji :latest (run 53157515569, PB-082..PB-084).
<!-- SECTION:NOTES:END -->
