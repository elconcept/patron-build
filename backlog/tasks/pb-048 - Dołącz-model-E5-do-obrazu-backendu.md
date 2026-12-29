---
id: PB-048
title: Dołącz model E5 do obrazu backendu
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T15:52:49Z'
updated_date: '2026-12-29T16:39:33Z'
field_updated_at:
  status: '2026-12-29T16:39:33.178Z'
  assignee: '2026-12-29T15:52:50.909Z'
  content: '2026-12-29T16:39:33.178Z'
labels: []
milestone: m-5
dependencies:
  - PB-028
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 48000
workflow_history:
  - at: '2026-12-29T15:52:49Z'
    status: To Do
  - at: '2026-12-29T15:52:50Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:39:33Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
changes/docker.patch, policy/contract.json, tools/guard.mjs, tools/smoke.sh, tests/docker.test.mjs, runtime/probe.cjs, rejestr i raporty. Przypięte publiczne źródło oraz sumy w Dockerfile.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 BuildKit pobiera pliki modelu domyślnego po SHA i sprawdza ich sumy. Git nie zawiera binariów.
- [x] #2 Bez sieci wektor ma 384 wymiary, a parafraza znajduje właściwy dokument.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Przejdź test zmienionej sumy i pozytywną próbę w zbudowanym obrazie.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
BuildKit odrzucił błędny digest. Kompilacja obu obrazów, bez sieci 384 wymiary, 1 wektor i trafienie po parafrazie. Raport 22.
<!-- SECTION:FINAL_SUMMARY:END -->
