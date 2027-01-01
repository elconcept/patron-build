---
id: PB-086
title: >-
  Port 28471, porzadek w Backlog.md, UI-I18N-PL, HIDE-MCP-WARNING-BANNER i
  CLOUD-CONSENT-UI
status: In Progress
assignee: []
created_date: '2027-01-01T15:52:43Z'
labels:
  - runtime
  - ui
  - i18n
  - compose
  - ci
dependencies: []
ordinal: 86000
workflow_history:
  - at: '2027-01-01T15:52:43Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Zmiana domyslnego portu hosta z 8080 na 28471, uporzadkowanie backlog.md, dodanie trzech chirurgicznych i latwych do wycofania skryptow etapu budowy (UI-I18N-PL, HIDE-MCP-WARNING-BANNER, CLOUD-CONSENT-UI) wraz z wpisami w UPSTREAM-EXCEPTIONS.md i weryfikacja 9/9 E2E w GitHub Actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Domyslny port hosta zmieniony na 28471 w compose.yaml, README.md, .env.example i E2E
- [ ] #2 Backlog.md uporzadkowany (zamkniete dostarczone zadania, zarchiwizowane nieaktualne, jedyne otwarte To Do to PB-085)
- [ ] #3 UI-I18N-PL: Tabular Review / Add Subfolder / Add Documents przetlumaczone na PL w buildzie i zweryfikowane w E2E
- [ ] #4 HIDE-MCP-WARNING-BANNER: czerwony gorny pasek MCP ukryty w frontendzie bez ingerencji w Bramke MCP i PerimeterBar
- [ ] #5 CLOUD-CONSENT-UI: checkbox Model chmurowy spójny z globalnym PATRON_ALLOW_PRIVILEGED_CLOUD=true (zaznaczony + disabled z tooltipem)
<!-- AC:END -->
