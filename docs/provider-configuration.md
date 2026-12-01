# Runtime provider configuration

The images use Patron's provider adapters. No JavaScript bind mount is required.

| Provider | Environment variable | Example base | Appended endpoint |
| --- | --- | --- | --- |
| OpenAI | `OPENAI_BASE_URL` | `https://gateway.example/v1` | `/responses` |
| Anthropic | `ANTHROPIC_BASE_URL` | `https://gateway.example` | SDK: `/v1/messages` |
| Google | `GOOGLE_GEMINI_BASE_URL` | `https://gateway.example` | SDK: `/v1beta/models/...` |
| OpenRouter | `OPENROUTER_BASE_URL` | `https://gateway.example/v1` | `/chat/completions`; optional `/credits` |

`GEMINI_BASE_URL` is also accepted when `GOOGLE_GEMINI_BASE_URL` is absent.
Trailing slashes are removed for the raw HTTP adapters. SDK bases are origins,
without the native version or request path. Unconfigured bases preserve the
provider's normal endpoint.

Configured bases apply to all requests for that provider. Set the matching
`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, and, when enabled,
`OPENROUTER_API_KEY` to credentials issued by the gateway. Upstream Patron gives
these server keys precedence over encrypted per-user keys. Provider-issued
credentials belong at the gateway, not in a client configured for the gateway.

## Model choices and routing

The picker exposes five logical channels owned by OmniRoute's native Auto
router. Candidate discovery, subscription priority, quotas and compatible
fallbacks belong to the gateway. Patron does not keep a competing model pool or
synthesize reasoning-effort tiers. The legacy `OPENAI_MODEL_MAP_JSON` setting is
unused.

| Choice | Patron ID | Gateway request | Protocol / gateway key |
| --- | --- | --- | --- |
| Automatyczny (abonamenty) | `openrouter/auto/subscription` | `auto/subscription` | Chat Completions / OpenRouter key |
| GPT | `auto/gpt` | `auto/gpt` | Responses / OpenAI key |
| Claude Sonnet | `auto/claude-sonnet` | `auto/claude-sonnet` | Messages / Anthropic key |
| Gemini | `auto/gemini` | `auto/gemini` | Gemini generate/streamGenerateContent / Google key |
| OpenLLM | `openrouter/auto/best-free` | `auto/best-free` | Chat Completions / OpenRouter key |

`openrouter/` is Patron's existing adapter prefix; the adapter removes it before
sending the channel to the gateway. The native family IDs, including their slash,
remain intact. Family classification is explicit in both dispatch and audit
metadata. The default main choice is Automatyczny (abonamenty). Titles always use OpenLLM,
and new tabular-review preferences default to OpenLLM. Existing saved tabular
preferences are normalized to their matching current channel instead of being
overwritten. Fresh database schemas and the new-profile API share the new default;
existing database column defaults are not rewritten by a build.

Previously saved native names and retired effort aliases migrate to the matching
family channel. Previously offered OpenRouter aliases migrate to OpenLLM. These
are visible migrations to a logical channel, not claims that one physical model
is equivalent to another. The catalog contains no Pro or local Bielik choice.
The existing explicit thinking toggle is preserved; no migration enables it or
invents a `medium` effort preference. OpenAI request bodies do not add
`reasoning.effort`.

The gateway must authorize each exact channel for the matching client key and
limit native family keys to their own family. OpenLLM must remain free-only.
Automatyczny (abonamenty) selects active subscription-backed models under an
operator-authorized routing policy for its key; paid per-token fallback is not
promised. Adding
it to the UI does not itself grant provider access. Deploy the shared Docker and
Windows catalog only after all five channels pass actual plain-chat and tool
roundtrips with their intended keys. Tool-dependent requests must exclude
Web routes that cannot complete the native tool protocol. An unavailable route
must fail visibly rather than silently selecting a differently named model.

The same shared catalog data drives Docker source transforms and the Windows
resource overlay. The Windows overlay also forwards the project/document chat's
existing error message to its message component, so a provider or project-policy
failure is explained instead of being reduced to a generic error indicator.
Project access, egress consent and tool approval checks retain their original
behavior.

Responses tool loops first use the provider's normal `previous_response_id`.
If the gateway explicitly returns `previous_response_not_found` with HTTP 400 or
404, the adapter resends the complete native transcript, including completed
output items and tool results, and continues without stored response state.
It does not execute the tools a second time or retry unrelated provider errors.
Streamed token usage is accumulated across successful iterations.

Responses `type:error` events are treated as failures even when an intermediary
has already sent HTTP 200 and started a keepalive stream. The adapter reports a
static error, does not print the upstream error body and does not retry the
request or execute tools from that failed stream. Gateway availability remains
a separate condition; an explicit error is not a successful fallback.

Native Auto channels are dynamic and have no invented fixed token price in
Patron. Provider-reported actual cost takes precedence. Without an actual cost,
the existing pricing interface marks these channels unpriced; subscription token
usage is not presented as an API invoice. Older upstream prices for explicit
historical model IDs are separate from the current channel choices. Existing
budget and audit controls remain enabled, but account-level expenditure still
requires the gateway/provider's real accounting.

The web frontend forwards the authenticated Supabase Bearer session to protected
operational APIs. The backend's authorization and audit controls are unchanged.
Document OCR uses the [external Azure ADI bridge](../overlay/ocr/README.md) through
`PATRON_OCR_CMD`. This is cloud OCR: source pages are sent to the configured Azure
account, independently of the selected chat model. Multilingual E5 embeddings
remain local. Polish/English Tesseract and scanned-PDF rendering remain an
explicit local OCR alternative; there is no silent engine fallback.
The same conversion path is used when the chat model calls `read_document` on
an attached PDF or image. Meaningful native PDF text remains available if an OCR
attempt on a short text layer fails; empty scans still fail visibly, and the
existing input-security check examines the text before it reaches the model.

The server audit verifier shares the export code's row-hash handling for
PostgreSQL timestamp transport. Equivalent zoned timestamps are accepted only
when their recomputed hash matches, without discarding nonzero microseconds.
Stored history and hashes are unchanged.

All endpoint values, routing maps, and credentials belong in runtime configuration.
The recipe contains no private deployment values. Verification must include native
streaming, Responses tool continuation, real scanned-PDF OCR, and document retrieval.

## Windows installation and verification

Use [the persistent Windows overlay](../overlay/windows/README.md), installed by
`overlay/windows/install.ps1`. Its controller, contextual recipes and private
`overlay.env` live under `%LOCALAPPDATA%\PatronOverlay`, outside replaceable
application resources. The official updater retains its feed, download and
installer verification. An external helper waits for the official installer,
regenerates compatible overlays from the newly installed files, restores launch
shortcuts and relaunches when requested. The normal launcher and logon watcher
cover startup and replacement outside the controlled installer handoff.

Unsupported future layouts retain the new upstream resources and record an
incompatibility instead of restoring old compiled modules. Only Electron `Cache`
and `Code Cache` are invalidated after resource changes; the database, cookies,
sessions and local storage are preserved. See the Windows guide for updater and
manual-installer limitations.

The earlier `scripts/windows-maintenance.mjs` payload and its
[verification report](windows-verification-2026-11-29.md) describe the superseded
1.4.0 maintenance approach. Do not reapply that compiled payload over a later
official release. Current tests include `overlay/windows/*.test.cjs`, the
pristine-resource replacement fixture `verify-replacement.cjs`, and live checks
in `smoke-live.cjs`. Their results and the separate official-installer acceptance
are recorded in the [current verification report](update-hardgate-verification-2026-11-29.md).
