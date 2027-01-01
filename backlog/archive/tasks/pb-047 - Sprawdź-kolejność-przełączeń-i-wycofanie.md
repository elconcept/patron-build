---
id: PB-047
title: Sprawdź kolejność przełączeń i wycofanie
status: To Do
assignee: []
created_date: '2026-12-29T15:05:14Z'
updated_date: '2027-01-01T15:52:39Z'
field_updated_at:
  content: '2027-01-01T15:52:39.913Z'
labels: []
milestone: m-8
dependencies:
  - PB-046
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 47000
workflow_history:
  - at: '2026-12-29T15:05:14Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
tests/e2e/fallback.mjs, docs/reports, docs/runtime.md. Zweryfikuj reguły CPA na kontrolowanych limitach.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Wszystkie aliasy przechodzą oczekiwane ścieżki bez zmiany profilu innych klientów.
- [ ] #2 Niedostępność całej puli kończy się czytelnym błędem.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Zachowaj dowody bez identyfikatorów kont i sprawdź cofnięcie zmian.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01: zależy od PB-046; wstrzymane wraz z zamrożeniem konfiguracji CPA/OmniRoute do decyzji właściciela (pytanie 5 w manifeście).

Zarchiwizowane (2027-01-01): nieaktualny wariant (Tailscale/CPA/przed-MVP); zastapione przez Portainer/VLAN + GitHub Actions 9-VM E2E.
<!-- SECTION:NOTES:END -->
