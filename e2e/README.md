# E2E acceptance checklist

Full-stack smoke test against a deployed patrom-stack gateway origin
(`/backend/*`, `/auth/v1/*`, `/patron/*` — the Caddy topology shipped in
`deployment/patrom-stack`). Adapted from the former patron-stack checklist;
upstream API endpoints verified unchanged 2026-12-27.

```bash
python3 e2e/make_fixtures.py          # generates e2e/fixtures (not committed)
E2E_DB_CONTAINER=<db container> \
E2E_EXPECT_MODEL=<optional routing assertion> \
  e2e/bin/e2e.sh https://patron.example
```

Requires the deployment env values read by `bin/lib.sh` (anon/service keys)
and a Gemini key for the test account. Run after deploy on the NAS; GitHub
Actions cannot reach the LAN gateway, so CI only syntax-checks the scripts
(`validate-pr.yml`).
