# Runtime provider configuration

The images use Patron's provider adapters. No JavaScript bind mount is required.

OpenAI-compatible gateways can be configured with `OPENAI_BASE_URL` (including
`/v1`) and `OPENAI_MODEL_MAP_JSON` (a JSON object from Patron model IDs to
gateway model IDs). These settings apply only when a request uses the same key
as `OPENAI_API_KEY`. Requests with a different user key retain OpenAI's normal
endpoint and model ID. Unmapped models keep their original ID.

`ANTHROPIC_BASE_URL` uses the server root, without `/v1/messages`, and applies
only to the configured `ANTHROPIC_API_KEY`. Other user keys retain Anthropic's
normal endpoint.

All endpoint values, model aliases and provider credentials belong in runtime
configuration. The recipe contains no deployment-specific values.
