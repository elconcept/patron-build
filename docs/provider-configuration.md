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

Patron forwards explicit native model IDs unchanged and also exposes the logical
Business and OpenLLM aliases below. Configure aliases and account/model routing
at the gateway; the old `OPENAI_MODEL_MAP_JSON` setting is no longer used.

| OpenAI choice | Routing contract |
| --- | --- |
| `gpt-business` — ChatGPT Business auto | Default chat choice; Business/team Codex connections, followed by the actual GPT Web Gateway when its capabilities match the request |
| `gpt-6.2-astra-low` | Exact Codex model choice, effort tier 1 |
| `gpt-6.2-astra-medium` | Exact Codex model choice, effort tier 2 |
| `gpt-6.2-astra-high` | Exact Codex model choice, effort tier 3 |
| `gpt-6.2-astra-xhigh` | Exact Codex model choice, effort tier 4 |
| `gpt-6-astra-low` | Exact Codex model choice, effort tier 1 |
| `gpt-6-astra-medium` | Exact Codex model choice, effort tier 2 |
| `gpt-6-astra-high` | Exact Codex model choice, effort tier 3 |
| `gpt-6-astra-xhigh` | Exact Codex model choice, effort tier 4 |

Effort tiers are selected by the model id alone: `1` = low, `2` = medium,
`3` = high, `4` = xhigh. Each id is a gateway Combo name; the gateway picks the
reasoning effort and the upstream route. Patron forwards the id unchanged and
never sends `reasoning.effort`, so a client cannot raise or lower the tier and the
picker labels carry no effort settings of their own.

The GPT Web Gateway uses ChatGPT modes and ignores the requested model name. It
does not establish exact Codex model equivalence. Gateway capability filtering
excludes that fallback for tools, structured output, vision and attachments;
those requests require a compatible route or fail explicitly. Exact model choices
do not use the Business alias's Web substitution. Native streaming and tool
continuation must be checked against the route that actually handles a request.

The OpenRouter transport exposes one **OpenLLM** choice: picker ID
`openrouter/patron-free-llm`, gateway alias `patron-free-llm`. Retired OpenRouter
picker aliases migrate to it. Provider/group headings and API-key labels remain
**OpenRouter**; OpenLLM is the model choice's display name. The public refresher enumerates account-available
text models with `:free` IDs and zero advertised prices, and keeps the fallback
list free-only. It checks eligibility at refresh time; provider quotas,
availability and changes between refreshes remain limits. A paid fallback must
not be added behind the free choice.

Anthropic Opus/Sonnet 5.5 and all four Gemini 4 variants remain available in the
catalog. Saved retired native choices migrate within the same provider.
Titles always use **OpenLLM**, regardless of other configured provider keys.
The tabular-review default also uses `openrouter/patron-free-llm`. Existing saved
tabular preferences are retained; update the intended user's Models setting or
`PATCH /user/profile` with `tabularModel: "openrouter/patron-free-llm"` after rollout
when that user's review should use OpenLLM. The frontend, new-profile API insert
and fresh-database schema share that default; existing database column defaults
are not changed by rebuilding the application. Native Codex choices keep their
exact model names, and the picker omits Bielik and ChatGPT Pro. The Windows
in-place overlay still patches the previous four OpenAI choices; it is
intentionally left unchanged here and needs a separate update.
Defaults must be verified with the active gateway accounts: a model's presence
in a catalog does not establish account access. The
[current verification report](update-hardgate-verification-2026-11-29.md) records
the tested routes and deployment acceptance status.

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

Configured native-model price entries use standard text-token estimates from the
[OpenAI price list](https://developers.openai.com/api/docs/pricing) and
[Google price list](https://aistudio.google.com/docs/pricing), checked on
2026-11-29. The GPT long-context multiplier and Google's published December 1
Carbon/Argon price transition are represented. These are current-rate estimates,
not historical invoices or negotiated gateway prices; reported actual costs take
precedence. Catalog presence does not establish a price entry for every alias or
added model. In particular, token usage on the logical Business/Web route is not
an actual subscription charge. The existing case budget uses measured usage and
the applicable configured price entries.
The upstream audit records a tool loop's aggregate tokens, so the long-context
threshold is evaluated against that aggregate and can overestimate a long loop
whose individual requests each remain below the threshold.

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
