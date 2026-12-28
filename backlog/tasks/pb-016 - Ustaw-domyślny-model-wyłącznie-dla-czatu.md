---
id: PB-016
title: Ustaw domyślny model wyłącznie dla czatu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-28T23:16:17Z'
updated_date: '2026-12-28T23:34:05Z'
field_updated_at:
  status: '2026-12-28T23:34:05.505Z'
  content: '2026-12-28T23:34:05.505Z'
labels: []
milestone: m-1
dependencies:
  - PB-007
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-001
priority: high
ordinal: 16000
workflow_history:
  - at: '2026-12-28T23:16:17Z'
    status: In Progress
  - at: '2026-12-28T23:34:05Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Na podstawie zgody użytkownika rozszerz MODELS o PATRON_DEFAULT_MODEL w changes/, testach oraz instrukcji runtime. Zachowaj domyślne tytuły i tabele. Uwzględnij test negatywny i zaktualizuj kontrolę zakresu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Obie warstwy używają ustawionego ID tylko jako domyślnego modelu czatu. Zapisany wybór ma pierwszeństwo.
- [x] #2 Brak ustawienia zachowuje domyślne wartości upstreamu, a nieprawidłowa wartość jest odrzucona.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Test modelu, test profilu z obrazów i sprawdzenie pełnego zakresu różnic.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Zgodnie ze zgodą użytkownika dodano PATRON_DEFAULT_MODEL. Ustawienie wybiera domyślny model czatu niezależnie od kolejności CSV. Zachowano pierwszeństwo wyboru użytkownika i oba domyślne modele pomocnicze. Testy modeli, kontenerów, 2375 backendu oraz 301 frontendu przeszły.
<!-- SECTION:FINAL_SUMMARY:END -->
