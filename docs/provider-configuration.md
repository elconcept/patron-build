# Runtime provider configuration

The images use Patron's provider adapters. No JavaScript bind mount is required.

| Logical choice / adapter | Environment variable | Example base | Appended endpoint |
| --- | --- | --- | --- |
| GPT / Responses | `OPENAI_BASE_URL` | `https://gateway.example/v1` | `/responses` |
| Gemini / Responses | `GOOGLE_GEMINI_BASE_URL` or `GEMINI_BASE_URL` | `https://gateway.example/tenant/v1beta` | normalized `/tenant/v1/responses` |
| Claude / Messages | `ANTHROPIC_BASE_URL` | `https://gateway.example` | SDK: `/v1/messages` |
| Automatic and OpenLLM / Chat Completions | `OPENROUTER_BASE_URL` | `https://gateway.example/v1` | `/chat/completions`; optional `/credits` |

Protocol and credential family are separate. Gemini uses `GEMINI_API_KEY` through
Responses; it never falls back to an OpenAI key. Its Responses route requires an
explicit compatible custom gateway. An absent base or a public native Google /
OpenAI endpoint fails before the request. Only an exact terminal `/v1beta` is
changed to `/v1`; deployment prefixes remain intact. An origin or prefix without
a version receives `/v1`. `GOOGLE_GEMINI_BASE_URL` takes precedence over
`GEMINI_BASE_URL`. Query strings, fragments and URL-embedded credentials are not
accepted as a Gemini gateway base.

The native Google SDK adapter remains available for native model paths outside
the curated Auto contract. Its base and native `/v1beta/models/...` behavior are
unchanged. Other adapters preserve their existing default endpoints and remove
trailing slashes where needed; the curated Auto catalog requires a gateway that
implements the listed native routes.

Configured bases apply to all requests for that provider. Set the matching
`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, and, when enabled,
`OPENROUTER_API_KEY` to credentials issued by the gateway. Upstream Patron gives
these server keys precedence over encrypted per-user keys. Provider-issued
credentials belong at the gateway, not in a client configured for the gateway.

## Model choices and routing

Configure the following IDs and key grants at the gateway before deploying the
Docker or Windows overlay. Both send the resolved ID unchanged.

| Native gateway ID | Picker label / purpose | Credential family | API |
| --- | --- | --- | --- |
| `auto/subscription` | Automatyczny (abonamenty), default and first | OpenRouter | Chat Completions |
| `auto/gpt` | GPT | OpenAI | Responses |
| `auto/claude-sonnet` | Claude | Anthropic | Messages |
| `auto/gemini` | Gemini | Gemini | Responses |
| `auto/best-free` | OpenLLM; also the titles and tabular default | OpenRouter | Chat Completions |

The five choices name logical model families/policies, not a fabricated fixed
model version. Automatic uses the subscription policy; no metered fallback is
promised by that label. Both pickers use the same contract and family-specific
key availability. Legacy `patron-gpt`/`patron-gpt-deep` map to GPT,
`patron-gemini` to Gemini, `patron-claude` to Claude, `auto/thrifty` and the old
prefixed subscription ID to Automatic, and `patron-helper`/old free IDs to
OpenLLM. Historical version and effort-suffixed choices migrate to their
families. These aliases never synthesize an effort; the adapter forwards an
explicit `reasoningEffort` if provided and otherwise leaves effort unspecified.

Saved IDs resolve to gateway IDs on read. `ollama/*` remains a local transport
outside the cloud catalog. Case consent and egress rules still apply.

For an existing PostgreSQL installation, update the signup trigger's column
default during rollout; rebuilding an image does not change it. This leaves
saved user preferences intact:

```sql
ALTER TABLE public.user_profiles ALTER COLUMN tabular_model SET DEFAULT 'auto/best-free';
```

Responses tool loops on gateways send the transcript, prior function calls and
their results immediately. Only `api.openai.com` uses `previous_response_id`,
with transcript replay if stored state has expired. On the Chat Completions
transport, only `openrouter.ai` receives the `usage.include` extension.

Both Responses and Chat Completions reject failed or truncated streams before
queued tools execute, even after HTTP 200. Recognized terminal boundaries stop
late frames from creating work; readers are cancelled/released on completion or
failure. Failure text is static and excludes private upstream error details.
Gateway availability remains a separate condition; an explicit error is not a
successful fallback.

Dynamic Auto routes and retired logical route names have no fixed price entry.
A real returned cost takes precedence; otherwise usage is explicitly unpriced.
Responses aggregates `usage.cost` only when every iteration reports a finite,
nonnegative cost; an unknown iteration does not become a fabricated zero.
Historical actual-model price entries remain available for old usage records.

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
