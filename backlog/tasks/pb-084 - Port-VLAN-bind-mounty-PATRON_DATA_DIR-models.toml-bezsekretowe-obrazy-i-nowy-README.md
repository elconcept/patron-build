---
id: PB-084
title: >-
  Port VLAN, bind mounty PATRON_DATA_DIR, models.toml, bezsekretowe obrazy i
  nowy README
status: Done
assignee: []
created_date: '2027-01-01T15:34:09Z'
updated_date: '2027-01-01T15:34:10Z'
field_updated_at:
  status: '2027-01-01T15:34:10.091Z'
  content: '2027-01-01T15:34:10.091Z'
labels:
  - runtime
  - compose
  - ci
  - docs
dependencies: []
ordinal: 84000
workflow_history:
  - at: '2027-01-01T15:34:09Z'
    status: In Progress
  - at: '2027-01-01T15:34:10Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Wystawienie portu patron-web bezposrednio na subnet (PATRON_BIND_ADDR:PATRON_PORT), zamiana named volumes na bind mounty w jednym katalogu PATRON_DATA_DIR, auto-tworzenie i ochrona models.toml z modelami z upstreamu (bez nadpisywania przy rebuildzie), przepisanie README.md (szablon compose + flagi wymagane/zalecane/opcjonalne) oraz usuniecie sekretow z budowy obrazow z audytem wyciekow i 9/9 PASS w CI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 patron-web wystawia port hosta bezposrednio na subnet bez wymogu sieci cf_edge_apps
- [x] #2 Wszystkie 25 named volumes zastapione bind mountami w jednym katalogu PATRON_DATA_DIR
- [x] #3 PATRON_DATA_DIR/models.toml tworzy sie automatycznie z 12 modelami upstreamu, wspiera dodawanie/usuwanie/komentowanie (#) i przetrwa rebuild kontenerow
- [x] #4 README.md otwiera gotowy szablon compose.yaml i opisuje flagi wymagane, zalecane oraz opcjonalne
- [x] #5 Obrazy setup, backend i frontend przechodza audyt wyciekow (zero sekretow/domeny) i 9/9 PASS w E2E + promocje :latest
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Potwierdzone w CI: setup run 53155916850, build+leak-audit 53156299415, 9/9 E2E PASS + promocja latest 53157515569 (sha-481f15d07a920cc222a7403d).
<!-- SECTION:NOTES:END -->
