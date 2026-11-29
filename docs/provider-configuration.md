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

Patron forwards native model IDs unchanged. Configure aliases and account/model
routing at the gateway; the old `OPENAI_MODEL_MAP_JSON` setting is no longer used.
The refreshed native catalog contains GPT-6.2 Astra, GPT-6 Astra, and all four
Gemini 4 variants. Saved retired native choices migrate within the same provider.
Claude 5.5 and the existing OpenRouter list remain unchanged. The initial chat
selection is GPT-6.2 Astra; auxiliary defaults use Gemini 4 Argon for titles and
Hydrogen for tabular review. Defaults must be verified with the active gateway
accounts: a model's presence in a catalog does not establish account access.

Responses tool loops first use the provider's normal `previous_response_id`.
If the gateway explicitly returns `previous_response_not_found` with HTTP 400 or
404, the adapter resends the complete native transcript, including completed
output items and tool results, and continues without stored response state.
It does not execute the tools a second time or retry unrelated provider errors.
Streamed token usage is accumulated across successful iterations.

The new native IDs have standard text-token estimates from the
[OpenAI price list](https://developers.openai.com/api/docs/pricing) and
[Google price list](https://aistudio.google.com/docs/pricing), checked on
2026-11-29. The GPT long-context multiplier and Google's published December 1
Carbon/Argon price transition are represented. These are current-rate estimates,
not historical invoices or negotiated gateway prices; reported actual costs take
precedence. The existing case budget includes measured usage of the new models.
The upstream audit records a tool loop's aggregate tokens, so the long-context
threshold is evaluated against that aggregate and can overestimate a long loop
whose individual requests each remain below the threshold.

The web frontend forwards the authenticated Supabase Bearer session to protected
operational APIs. The backend's authorization and audit controls are unchanged.
Document OCR and multilingual E5 embeddings run locally. Docker includes Polish
and English Tesseract data; scanned PDFs are rendered to images before Tesseract.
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

For the PATRON 1.4.0 Windows release, `scripts/windows-maintenance.mjs` packages
the compiled backend changes and updates the two existing model-picker bundles.
Apply it with the application stopped and the explicit Electron profile path.
Only the HTTP and code caches are invalidated so immutable chunk URLs reload;
the database, cookies, sessions and local storage are preserved. An official
desktop application update can replace these installed maintenance files, so
recheck compatibility before reapplying the recipe to a later release.

`scripts/smoke-windows-ingest.cjs` exercises synthetic image/PDF ingestion,
vector retrieval and deletion against a running desktop installation.
`scripts/smoke-windows-chat.cjs` exercises an actual GPT-6.2 tool roundtrip over
an attached two-page scan. Both remove the document/chat fixtures they create.
