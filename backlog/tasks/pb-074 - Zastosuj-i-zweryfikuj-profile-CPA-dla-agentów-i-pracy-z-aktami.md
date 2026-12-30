---
id: PB-074
title: Zastosuj i zweryfikuj profile CPA dla agentów i pracy z aktami
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-30T01:12:59Z'
updated_date: '2026-12-30T03:19:15Z'
field_updated_at:
  status: '2026-12-30T03:19:15.871Z'
  assignee: '2026-12-30T01:42:24.373Z'
  content: '2026-12-30T03:19:15.871Z'
labels: []
milestone: m-8
dependencies:
  - PB-073
documentation:
  - doc-002
priority: high
ordinal: 74000
workflow_history:
  - at: '2026-12-30T01:12:59Z'
    status: To Do
  - at: '2026-12-30T01:42:24Z'
    from: To Do
    status: In Progress
  - at: '2026-12-30T03:19:15Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prywatne ustawienia rdzenia i GUI CPA oraz docs/models.md, docs/reports. Usuń kolizje routingu bez wyłączania dostawców free tier.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sześć tras Patrona i role agentów widnieją w katalogu. Zapisz wyniki prób każdej dostępnej puli.
- [x] #2 Dotychczasowe klucze i usługi działają, można odtworzyć konfigurację.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Sprawdź rzeczywiste odpowiedzi API i działanie po ponownym odczycie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Sześć tras odpowiada po przełączeniu. 4/4 profile z narzędziem, odczyt konfiguracji i wcześniejszych kluczy potwierdzony. Diagnostyka ograniczeń dostawców i testy dwóch projektów w raporcie 56.
<!-- SECTION:FINAL_SUMMARY:END -->
