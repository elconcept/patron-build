# Task queue

One task = one bounded outcome; dependencies determine order. Keep deployment-specific information private.

| ID | Task | Depends on | Acceptance |
|---|---|---|---|
| 01 | Build recipes from official upstream | — | Both images build; source revisions recorded |
| 02 | Provider base URL compatibility | 01 | OpenAI Responses and Anthropic Messages use configured gateway; upstream defaults preserved |
| 03 | Private Docker Hub publication | 01, 02 | Both images and moving tags available in private repository |
| 04 | Automatic paired Docker rollout | 03 | Scoped WUD command consumes the completed-pair manifest; both services healthy; rollback and interrupted-update recovery verified |
| 05 | Homelab functional tests | 04 | Login, admin, native chat, Business/Web routing, one Free LLM choice, MCP, Azure OCR/retrieval and egress status |
| 06 | Persistent Windows overlay | 02 | Genuine official-installer replacement regenerates compatible overlays, preserves external private configuration and passes post-restart application checks |

The scoped Docker updater runs through the existing WUD service; no dedicated
updater container is required. Windows uses an external controller with the
official updater and installer. No source fork or unrelated products.

See the [Docker](../overlay/docker/README.md), [Windows](../overlay/windows/README.md)
and [OCR](../overlay/ocr/README.md) guides. The
[verification report](../docs/update-hardgate-verification-2026-11-29.md) records
which checks and live acceptance steps have completed; this queue does not imply
that a deployment has passed them.
