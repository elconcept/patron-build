---
id: PB-085
title: >-
  Publiczna widocznosc obrazow Patrona w rejestrze (po decyzji ws. 174 tagow w
  concept5400/patron)
status: To Do
assignee: []
created_date: '2027-01-01T15:34:10Z'
labels:
  - security
  - release
  - dockerhub
dependencies: []
ordinal: 85000
workflow_history:
  - at: '2027-01-01T15:34:10Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Audyt run 53159256492 wykazal 183 tagi w concept5400/patron, w tym 174 stare tagi Patrona (z zaszyta domena/kluczem) oraz ponad 100 prywatnych obrazow homelabu (homelab-mcp-synology-*, homelab-ups-pod-web-*, homelab-mcp-*). Zmiana widocznosci wstrzymana do decyzji wlasciciela: nowe publiczne repo (np. concept5400/patron-server lub ghcr.io/elconcept/patron) vs usuniecie 174 tagow.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Wybor wlasciciela miedzy nowym publicznym repo a wyczyszczeniem 174 tagow w concept5400/patron
- [ ] #2 Anonimowe pobranie obrazow backend/frontend/setup/minio bez docker login potwierdzone w CI
<!-- AC:END -->
