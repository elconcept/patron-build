# Task queue

One task = one bounded outcome. IDs are identifiers; dependencies determine order. Record completion only after its acceptance check. Keep this queue small and keep deployment-specific details outside this public repository.

| ID | Task | Requires | Acceptance |
|---|---|---|---|
| 01 | Build recipes from public upstream | — | Both images build; sources.lock and source archive produced |
| 02 | Publish both images | 01 | Both immutable tags and latest available in registry; source release linked |
| 03 | Deploy images with existing Compose and WUD | 02 | Both services healthy; same build tag; WUD configured |
| 04 | Verify application | 03 | Login, administrator, chat, legal MCP, upload/retrieval and egress status tested |
| 05 | Decide LLM gateway integration | — | Supported provider endpoint or a minimal separately reviewed integration; no global fetch replacement by default |

No bespoke updater service. No application fork, additional product, or private configuration in this repository.
