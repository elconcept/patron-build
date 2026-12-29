---
id: PB-028
title: Sprawdź embedder i OCR w obrazie
status: To Do
assignee: []
created_date: '2026-12-29T15:05:10Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
runtime/probe.cjs, docs/reports. Rozróżnij silnik, wagi i indeksowanie w trybie Supabase.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Próba w kontenerze bez sieci wskazuje stan wag, OCR i możliwość wygenerowania wektora.
- [ ] #2 Ustalono ścieżkę indeksacji skanu dla Postgresa oraz pochodzenie badanego obrazu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Uruchom sondę na backendzie, zapisz wynik i brakujące elementy.
<!-- DOD:END -->
