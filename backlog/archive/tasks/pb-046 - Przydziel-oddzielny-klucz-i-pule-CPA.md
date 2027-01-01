---
id: PB-046
title: Przydziel oddzielny klucz i pule CPA
status: In Progress
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:05:14Z'
updated_date: '2027-01-01T15:52:38Z'
field_updated_at:
  status: '2026-12-30T04:06:01.408Z'
  assignee: '2026-12-30T04:06:01.408Z'
  content: '2027-01-01T15:52:38.127Z'
labels: []
milestone: m-8
dependencies:
  - PB-044
  - PB-074
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
priority: high
ordinal: 46000
workflow_history:
  - at: '2026-12-29T15:05:14Z'
    status: To Do
  - at: '2026-12-30T04:06:01Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prywatna konfiguracja klienta CPA i .env, docs/models.md, docs/reports. Bez zmian kont innych klientów.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Trzy stałe aliasy i wybrane dodatkowe modele są widoczne w Patronie.
- [ ] #2 Wyczerpanie wszystkich kont bieżącego poziomu kieruje do kolejnego poziomu i na końcu do free tier.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Sprawdź izolację oraz rzeczywiste możliwości lokalnej wersji CPA.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: wstrzymane na czas równoległej przebudowy Rivendell (zakaz zmian konfiguracji T3/CPA/OmniRoute, pytanie 5 w manifeście Notion). Czeka na decyzję właściciela.

2027-01-01 (decyzja właściciela PB4): wyłącznie konfiguracja RUNTIME (.env, nigdy hardcode w obrazie). Cztery aliasy: (1) Anthropic: Opus 5.6/5.5 High -> Neon xHigh -> Astra 6.3 High; (2) Google: Neon xHigh -> Astra 6.3 High -> Opus 5.5/5.6 High; (3) OpenAI: Astra 6.3 High -> Neon xHigh -> Opus 5.5/5.6 High; (4) Gemini Flash: gemini-flash-latest -> gemini-3.8-flash -> gemini-flash-lite-latest -> gemini-3.5-flash-lite -> dostępny free tier. Nadal wstrzymane do zakończenia wyboru/cutoveru gatewaya na Rivendell.

Zarchiwizowane (2027-01-01): nieaktualny wariant (Tailscale/CPA/przed-MVP); zastapione przez Portainer/VLAN + GitHub Actions 9-VM E2E.
<!-- SECTION:NOTES:END -->
