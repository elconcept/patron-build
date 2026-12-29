---
id: PB-027
title: Uporządkuj dokumentację i udostępnij CLI na hoście
status: Done
assignee:
  - '@coordinator'
created_date: '2026-12-29T14:58:07Z'
updated_date: '2026-12-29T15:07:27Z'
field_updated_at:
  status: '2026-12-29T15:07:27.815Z'
  assignee: '2026-12-29T14:58:07.448Z'
  content: '2026-12-29T15:07:27.816Z'
labels: []
milestone: m-4
dependencies: []
references:
  - UPSTREAM-EXCEPTIONS.md
documentation:
  - doc-002
ordinal: 27000
workflow_history:
  - at: '2026-12-29T14:58:07Z'
    status: To Do
  - at: '2026-12-29T14:58:07Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T15:07:27Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
README.md, AGENTS.md, UPSTREAM-EXCEPTIONS.md, docs/workspace.md, docs/reports i Backlog. Zostaw bieżące plany, dowody oraz instrukcje. Zweryfikuj drzewo, gałęzie i powłokę spoza projektu. Wpisz zatwierdzone granice nowych prac przed implementacją.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Globalne backlog --version w czystej powłoce zwraca wersję projektu, CLI pokazuje nowy plan i karty.
- [x] #2 README jest krótką instrukcją, wszystkie śledzone pliki dotyczą aktualnego projektu.
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 Przejrzano git ls-files, git grep, git worktree list, git ls-remote oraz wynik npm run verify.
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Potwierdzono globalny CLI 2.1.1, plan doc-002 i 4 kamienie milowe, 67/67 testów, linki i pojedynczy main. Raport 16.
<!-- SECTION:FINAL_SUMMARY:END -->
