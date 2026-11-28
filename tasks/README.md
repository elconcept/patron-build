# Task queue

One task = one bounded outcome; dependencies determine order. Keep deployment-specific information private.

| ID | Task | Depends on | Acceptance |
|---|---|---|---|
| 01 | Build recipes from official upstream | — | Both images build; source revisions recorded |
| 02 | Provider base URL compatibility | 01 | OpenAI Responses and Anthropic Messages use configured gateway; upstream defaults preserved |
| 03 | Private Docker Hub publication | 01, 02 | Both images and moving tags available in private repository |
| 04 | Compose and WUD deployment | 03 | Both services healthy and WUD tracks exact tags/digests |
| 05 | Homelab functional tests | 04 | Login, admin, chat via OmniRoute, MCP, upload/retrieval, egress status |

No bespoke updater. No source fork. No unrelated products.
