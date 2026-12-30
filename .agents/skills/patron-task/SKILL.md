---
name: patron-task
description: Pick, execute or review one Patron build task with the project Backlog.md CLI and check its Definition of Done.
---

Read AGENTS.md and UPSTREAM-EXCEPTIONS.md. Run
`npm run --silent backlog -- task list --plain` then
`npm run --silent backlog -- task PB-001 --plain` with the actual ID.
Verify dependencies, assignee, scope and non-goals. A coordinator claims
one ready item with `task edit ID -s "In Progress" -a @name`.
Use a tested model from the owner-approved pools in AGENTS.md. Keep named
free models as fallbacks. Never use openrouter/free for delegation. Verify
the tool call and its result in this client. No further delegation.

Reproduce the failing case, edit only the assigned paths, run the exact
focused acceptance command and inspect the diff. Group related cards in a
stage. Run the full suite at milestone completion and the full E2E once
against the exact Docker Hub digest pair before promotion. Stop the dependent work on
unapproved drift. Return the ID, files, evidence and residual risk.
Only the coordinator, after review and an independent rerun, can check
the actual AC and DoD indices with `task edit ID --check-ac 1,2
--check-dod 1 -s Done --final-summary "evidence"`. Never use --force.
