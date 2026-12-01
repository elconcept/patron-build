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

Configure the following IDs and key grants at the gateway before deploying the
Docker or Windows overlay. Both send the resolved ID unchanged.

| Gateway ID | Picker label / purpose | API |
| --- | --- | --- |
| `patron-gpt` | GPT-6.2 Astra (default) | Responses |
| `patron-gpt-deep` | GPT-6.2 Astra - analiza pogłębiona | Responses |
| `patron-gemini` | Gemini 4 | Responses |
| `patron-claude` | Claude | Messages |
| `auto/thrifty` | Auto (oszczędny) | Responses |
| `patron-helper` | Background tasks, titles and tabular default; hidden in chat picker | Responses |

Saved IDs resolve to gateway IDs on read. `ollama/*` remains a local transport
outside the cloud catalog. Case consent and egress rules still apply.

For an existing PostgreSQL installation, update the signup trigger's column
default during rollout; rebuilding an image does not change it. This leaves
saved user preferences intact:

```sql
ALTER TABLE public.user_profiles ALTER COLUMN tabular_model SET DEFAULT 'patron-helper';
```

Responses tool loops on gateways send the transcript, prior function calls and
their results immediately. Only `api.openai.com` uses `previous_response_id`,
with transcript replay if stored state has expired. On the Chat Completions
transport, only `openrouter.ai` receives the `usage.include` extension.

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
precedence. Fixed-family gateway routes use first-step estimates; `auto/thrifty`
has no single rate. These estimates cannot identify a fallback's actual cost.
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
