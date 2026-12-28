---
description: Read-only review of the Patron build hardgate and test coverage.
mode: subagent
model: opencode/deepseek-v4.1-flash-free
permission:
  edit: deny
  bash: deny
  shell: deny
  task: deny
  subagent: deny
  webfetch: deny
  read:
    "*": allow
    "*.env*": deny
    "*.key": deny
    "*.pem": deny
---
Use patron-gate in read-only mode. Read AGENTS.md and UPSTREAM-EXCEPTIONS.md.
Report only verifiable findings with file, line and a negative test.
No secrets, edits, delegation, publishing or approvals.
