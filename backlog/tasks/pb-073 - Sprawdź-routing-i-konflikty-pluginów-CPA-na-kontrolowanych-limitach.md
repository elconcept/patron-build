---
id: PB-073
title: Sprawdź routing i konflikty pluginów CPA na kontrolowanych limitach
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T01:12:58Z'
updated_date: '2026-12-30T01:39:26Z'
field_updated_at:
  status: '2026-12-30T01:39:26.184Z'
  assignee: '2026-12-30T01:24:56.846Z'
  content: '2026-12-30T01:39:26.184Z'
labels: []
milestone: m-8
dependencies:
  - PB-072
documentation:
  - doc-002
priority: high
ordinal: 73000
workflow_history:
  - at: '2026-12-30T01:12:59Z'
    status: To Do
  - at: '2026-12-30T01:24:56Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T01:39:26Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Izolowana instancja tej samej wersji CPA, prywatne testy, docs/models.md, docs/reports. Ścieżki czatu i narzędzi, bez kluczy produkcyjnych.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 429 przełącza kolejno przydziały i modele. Błąd wejścia nie zmienia celu.
- [x] #2 Po rozpoczęciu strumienia nie ma ponowienia. Źródła free tier są rozróżniane.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Zarejestruj kolejność rzeczywistych żądań w lokalnej próbie.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Próba 13 scenariuszy model-router na rdzeniu 8.1.40 oraz 8 kombinacji protokołu i strumienia. Przy 3 rundach żądanie z 503 powtarzało ostatni przydział. Przy 0 dodatkowych rundach obie tożsamości poprzedzają kolejną grupę, wyczerpanie wszystkich kończy się model_route_unavailable (503), nie ma wyboru po pierwszym fragmencie. Sekwencje wygenerowane z pomocą Hydrogen, zweryfikowane przez koordynatora.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
13/13 przypadków łącznie z 429, 400, 422 i przerwaniem strumienia oraz 8/8 prób Chat, Responses, Messages i Gemini w izolacji. Przydziały free rozdziela para dostawca i ID.
<!-- SECTION:FINAL_SUMMARY:END -->
