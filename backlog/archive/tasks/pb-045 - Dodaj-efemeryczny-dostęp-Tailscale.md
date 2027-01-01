---
id: PB-045
title: Dodaj efemeryczny dostęp Tailscale
status: To Do
assignee: []
created_date: '2026-12-29T15:05:14Z'
updated_date: '2027-01-01T15:52:36Z'
field_updated_at:
  content: '2027-01-01T15:52:36.354Z'
labels: []
milestone: m-7
dependencies:
  - PB-043
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 45000
workflow_history:
  - at: '2026-12-29T15:05:14Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
.github/workflows, tests/workflow.test.mjs, docs/runtime.md, docs/reports. Tylko po pełnym sukcesie E2E.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Jednorazowa tożsamość ma dostęp tylko do uzgodnionego celu na hoście.
- [ ] #2 Brak dostępu z PR, przed zaliczeniem albo po zakończeniu zadania.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Udowodnij połączenie, ograniczenia i wyrejestrowanie.
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01 (decyzja właściciela PB3): Tailscale niepotrzebny. Dostęp GitHub Actions do inferencji docelowo przez Cloudflare Tunnel (bez dodatkowego logowania CF Access), z policy ograniczającą do zakresów IP GitHub Actions oraz autoryzacją Bearer na bramce. Nie wdrażać publicznego endpointu przed wyborem gatewaya i akceptacją organizatora; nadal wymaga wcześniejszego pełnego E2E (PB-043).

Zarchiwizowane (2027-01-01): nieaktualny wariant (Tailscale/CPA/przed-MVP); zastapione przez Portainer/VLAN + GitHub Actions 9-VM E2E.
<!-- SECTION:NOTES:END -->
