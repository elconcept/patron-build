---
id: PB-052
title: Ogranicz lokalne zużycie dysku podczas budowania
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T18:20:23Z'
updated_date: '2026-12-29T18:21:43Z'
field_updated_at:
  status: '2026-12-29T18:21:43.282Z'
  content: '2026-12-29T18:21:43.283Z'
labels: []
milestone: m-5
dependencies:
  - PB-051
documentation:
  - doc-002
ordinal: 52000
workflow_history:
  - at: '2026-12-29T18:20:23Z'
    status: In Progress
  - at: '2026-12-29T18:21:43Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Lokalny katalog roboczy i docs/reports. Oczyść wyłącznie zbędne zasoby budowy Patron. Przenieś duże pliki robocze na wskazany udział. Zapisz sposób dalszej kontroli miejsca.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Wskaż odzyskane miejsce i sprawdź zasoby przed następną kompilacją.
- [x] #2 Zweryfikuj archiwum pary porównawczej oraz zdrowie stosu po sprzątaniu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Brak globalnego prune, zmian innych projektów i utraty danych Compose.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Przeniesiono parę PB-028 do zweryfikowanego archiwum NFS. Selektywne czyszczenie zwiększyło zapas z 7,2 do 24 GiB. Dziewięć usług zdrowych i niezmieniony wolumen bazy.
<!-- SECTION:FINAL_SUMMARY:END -->
