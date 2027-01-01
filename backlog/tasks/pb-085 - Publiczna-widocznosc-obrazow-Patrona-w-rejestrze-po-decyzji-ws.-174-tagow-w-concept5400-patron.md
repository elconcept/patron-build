---
id: PB-085
title: >-
  Publiczna widocznosc obrazow Patrona w rejestrze (po decyzji ws. 174 tagow w
  concept5400/patron)
status: Done
assignee: []
created_date: '2027-01-01T15:34:10Z'
updated_date: '2027-01-01T19:05:38Z'
field_updated_at:
  status: '2027-01-01T19:05:38.529Z'
  content: '2027-01-01T19:05:38.529Z'
labels:
  - security
  - release
  - dockerhub
dependencies: []
ordinal: 85000
workflow_history:
  - at: '2027-01-01T15:34:10Z'
    status: To Do
  - at: '2027-01-01T19:05:38Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Audyt run 53159256492 wykazal 183 tagi w concept5400/patron, w tym 174 stare tagi Patrona (z zaszyta domena/kluczem) oraz ponad 100 prywatnych obrazow homelabu (homelab-mcp-synology-*, homelab-ups-pod-web-*, homelab-mcp-*). Zmiana widocznosci wstrzymana do decyzji wlasciciela: nowe publiczne repo (np. concept5400/patron-server lub ghcr.io/elconcept/patron) vs usuniecie 174 tagow.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Wybor wlasciciela miedzy nowym publicznym repo a wyczyszczeniem 174 tagow w concept5400/patron
- [x] #2 Anonimowe pobranie obrazow backend/frontend/setup/minio bez docker login potwierdzone w CI
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Wariant 1A zrealizowany: utworzono nowe publiczne repo concept5400/patron-server (run 53169228727, bezsekretowe obrazy minio/setup/backend/frontend), pozostawiajac prywatne concept5400/patron nietkniete (HTTP 404 anonimowo). Opublikowano setup-53170057599-1 z DISABLE_SIGNUP=false i ENABLE_EMAIL_AUTOCONFIRM=true (run 53170057599). Pelne 9-VM E2E na Gemini AI Studio (gemini-3.1-flash-lite-preview) + anonimowa inspekcja wszystkich 4 obrazow + /auth/v1/signup + promocja :latest: run 53184144891 (9/9 PASS).
<!-- SECTION:NOTES:END -->
