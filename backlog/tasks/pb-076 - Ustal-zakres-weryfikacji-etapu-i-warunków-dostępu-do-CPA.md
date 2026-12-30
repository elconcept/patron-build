---
id: PB-076
title: Ustal zakres weryfikacji etapu i warunków dostępu do CPA
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T01:39:26Z'
updated_date: '2026-12-30T01:41:48Z'
field_updated_at:
  status: '2026-12-30T01:41:48.050Z'
  assignee: '2026-12-30T01:39:54.495Z'
  content: '2026-12-30T01:41:48.050Z'
labels: []
milestone: m-8
dependencies: []
references:
  - AGENTS.md
documentation:
  - doc-002
priority: high
ordinal: 76000
workflow_history:
  - at: '2026-12-30T01:39:26Z'
    status: To Do
  - at: '2026-12-30T01:39:54Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T01:41:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
AGENTS.md, UPSTREAM-EXCEPTIONS.md, patron-gate, patron-task, backlog/docs, docs/workspace.md, docs/reports. Odnotuj polecenia z 30 grudnia. Nie zmieniaj żadnych reguł zatwierdzania ani bramek wydania.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Karta sprawdza zmieniony element. Pełny zestaw przypada na zamknięcie kamienia, E2E na konkretną parę.
- [x] #2 Przygotowanie klienta CPA na hoście dopuszczone teraz. Tailscale dopiero po odbiorze. Model openrouter/free wyłącznie w odbiorze.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Potwierdź zgodność instrukcji i brak zmian w kodzie Patrona.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Zgodny podział testów w AGENTS, obu skillach, planach oraz dokumentacji. Rejestr odzwierciedla decyzję o lokalnym CPA i odbiorze. Dwa testy warsztatu i czysty submoduł.
<!-- SECTION:FINAL_SUMMARY:END -->
