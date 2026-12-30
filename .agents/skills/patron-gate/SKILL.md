---
name: patron-gate
description: Audit a Patron build, submodule advance, Docker recipe or runtime change against the closed list of user approvals.
---

Read AGENTS.md and UPSTREAM-EXCEPTIONS.md before examining the current
Patron SHA. Check `git submodule status`, `git -C patron status --short`,
the full list of changed files and the upstream Docker runbook and bundler.
Map every modified line in the disposable source to one approval and
check the counterexample that must fail. For a single card, run the focused
tests for the affected component. Run `npm run verify` at the milestone
boundary. Reserve full E2E for the exact published digest pair before promotion.
Unrecognized hunk, stale source, changed routing, missing connector,
extra command, missing proof, or a proposed new exception means STOP
for that action. Report file, line, failure, smallest scope requiring
the user's decision and a rollback test. Never expand the allowlist,
approve a hash, log a secret or publish as a reviewer.
