# Client compatibility verification, 2026-12-01

This change addresses two reproduced request-contract failures against Patron upstream `66055857db5316735c7e970daa75e24ed50a1104`. It does not change gateway source, provider pools or connector approval policy.

## Custom Chat Completions endpoints

The OpenRouter adapter previously sent `usage: {include:true}` to every configured base URL. A strict compatible gateway rejected that nonstandard field with HTTP400 in both title generation and streaming conversation requests.

The provider compatibility overlay now retains the OpenRouter flag on the official HTTPS OpenRouter origin. For custom bases it sends standard `stream_options: {include_usage:true}` only when streaming, and no usage request flag for nonstreaming completions. Existing response usage parsing stays active.

The regression test uses a real local HTTP endpoint that rejects `usage`. It checks title completion, a full document-tool call/result/final-answer cycle, standard usage reporting, and preservation of official OpenRouter behavior. The lightweight build verifier also rejects that field and verifies streamed usage.

## Authenticated HTTP MCP

The upstream Streamable HTTP client previously received only its URL. The independent `mcp-http-auth` overlay accepts literal `headers` and `headerEnv` references through SDK `requestInit.headers`. Missing environment values stop before any network request; connection logs report error classes/codes instead of possibly secret-bearing error bodies.

The integration test uses the real MCP SDK against a local JSON-RPC HTTP server. Both auth modes authenticate discovery and tool execution. Unknown thirdparty definitions remain blocked until the unchanged gateway produces a matching hash/origin approval; the test then completes `tools/call` through the unchanged runtime Ring2 check. The connector REST response uses an explicit public field list and does not expose authentication fields.

See [operator configuration](mcp-decisions-and-servers.md#wariant-a-streamable-http).

## Verification result

- Before implementation: six of the seven new cases failed for the reproduced request/header defects; official OpenRouter behavior already passed.
- After implementation: all seven new cases pass.
- Provider, MCP, MCP-security and chat-message regression selection: **34 files, 412 tests passed**.
- Backend TypeScript build: passed.
- Existing builder/updater/maintenance tests: **104 passed**.
- Both source overlays applied to a pristine upstream checkout; a second application returned `already-satisfied` with zero changed files.
- Full backend suite: **181 files passed; 2 files failed**. There were 2,229 passing tests, 11 failures, one skip and five todos. All failures were subprocess CLI cases in `audit-chain-scripts.test.ts` and `rodo-delete-sqlite.test.ts`; the execution sandbox rejected the `tsx` CLI's Unix IPC socket with `listen EPERM`. Direct reproduction confirmed this environment restriction. It is not reported as a successful full-suite run.

Initial dependency installation failed while downloading the optional ONNX GPU artifact. Dependencies were installed without lifecycle scripts, and the SQLite native addon was rebuilt separately before the full suite. Production build/runtime dependency installation is unchanged.

These are source and contract verification results. Production deployment, authenticated UI flows and live provider/MCP availability require separate acceptance evidence.

## Project document-viewer error rendering

The project viewer passed the error flag to `AssistantMessage` but omitted the actual `errorMessage` prop. The shared hook already received backend error events correctly. As a result, a concrete egress-policy or provider explanation was replaced by the generic Polish error message. The independent `project-chat-errors` overlay forwards the existing message, matching standalone chat behavior. It does not change policy or consent.

Two tests render the actual project page and actual `AssistantMessage` component. Before the fix they reproduce the generic error; afterward both show the supplied backend reason. The source overlay applies and reruns idempotently.
