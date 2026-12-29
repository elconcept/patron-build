---
id: PB-051
title: Sprawdź OCR i E5 w opublikowanej parze digestów
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T17:25:05Z'
updated_date: '2026-12-29T17:26:48Z'
field_updated_at:
  status: '2026-12-29T17:26:48.178Z'
  content: '2026-12-29T17:26:48.179Z'
labels: []
milestone: m-4
dependencies:
  - PB-028
references:
  - release.json
documentation:
  - doc-002
ordinal: 51000
workflow_history:
  - at: '2026-12-29T17:25:05Z'
    status: In Progress
  - at: '2026-12-29T17:26:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/reports. Weryfikacja rzeczywistej pary z Hub po uzyskaniu dostępu do odczytu. Bez zmian wydania i bez zapisywania tokena w repo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Oba digesty z manifestu odpowiadają wersjonowanym tagom i obrazom pobranym z prywatnego repozytorium.
- [x] #2 Udokumentowano wynik próby OCR i E5 na obrazie z Hub, z rozróżnieniem bieżącej kompilacji.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Powtórz testy obrazu z jego receptury i sondę offline. Podaj w raporcie stan sekretu Actions bez wartości.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Sprawdzono po digestach wydanie 52441616115. Oryginalny smoke zaliczony. Sonda wskazuje 0 wektorów, brak wag i OCR. Sekret jest obecny. Raport 25.
<!-- SECTION:FINAL_SUMMARY:END -->
