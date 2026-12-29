---
id: PB-028
title: Sprawdź embedder i OCR w obrazie
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:10Z'
updated_date: '2026-12-29T15:20:46Z'
field_updated_at:
  status: '2026-12-29T15:20:46.608Z'
  assignee: '2026-12-29T15:07:55.067Z'
  content: '2026-12-29T15:20:46.608Z'
labels: []
milestone: m-4
dependencies:
  - PB-027
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 28000
workflow_history:
  - at: '2026-12-29T15:05:10Z'
    status: To Do
  - at: '2026-12-29T15:07:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T15:20:46Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/probe.cjs, docs/reports. Rozróżnij silnik, wagi i indeksowanie w trybie Supabase.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Próba w kontenerze bez sieci wskazuje stan wag, OCR i możliwość wygenerowania wektora.
- [x] #2 Ustalono ścieżkę indeksacji skanu dla Postgresa oraz pochodzenie badanego obrazu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Uruchom sondę na backendzie, zapisz wynik i brakujące elementy.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Lokalny backend e86f9dcae67a. Próba offline wykazała 1 fragment i 0 wektorów, brak wag i silnika OCR. PB-037 i PB-043 wymagają pełnej próby. Raport 17.
<!-- SECTION:FINAL_SUMMARY:END -->
