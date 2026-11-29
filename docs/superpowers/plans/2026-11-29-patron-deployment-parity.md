# Historical Patron deployment parity and gateway routing implementation plan

> **Superseded plan.** The constraints, checklist and verification below record
> the earlier repair phase, including its version-specific Windows payload,
> unchanged OpenRouter list and local OCR configuration. They are retained as
> historical evidence. Use the [automatic update-overlay plan](2026-11-29-patron-update-overlay-hardgate.md)
> and [persistent Windows guide](../../../overlay/windows/README.md) for the
> current approach, with Business routing, one Free LLM choice and the external
> Azure OCR bridge. The [current verification report](../../update-hardgate-verification-2026-11-29.md)
> records implementation evidence and live acceptance status.

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development. The operator has explicitly authorized implementation without further confirmations. Track work with the checkboxes below.

**Goal:** Make the web and Windows deployments expose functioning operational controls, current native model choices, centralized gateway routing, and verified document OCR and retrieval.

**Architecture:** Keep the upstream application and its native OpenAI Responses, Anthropic Messages, and Google generateContent protocols. Apply reproducible build-time patches in this repository. Keep credentials and concrete deployment settings outside this public repository. Route provider traffic to the existing gateway; model-to-upstream mappings belong to the gateway. Retain local multilingual E5 embeddings.

**Tech Stack:** Node 22, TypeScript, Express, Next.js, Electron, Supabase/Postgres, SQLite, Docker Compose, OmniRoute, Tesseract, pdfjs, canvas.

**Spec:** The requirements and constraints below constitute the deployment repair specification.

## Requirements and global constraints

- Repair the existing test installations; backups and approval pauses are explicitly unnecessary.
- Leave the Windows OpenRouter model-list behavior unchanged.
- Preserve the gateway's existing `next-web` image channel.
- Native OpenAI choices must represent GPT-6.2 and GPT-6; resolve to verified live gateway targets, not guessed public IDs.
- Native Gemini choices: Hydrogen, Neon, Carbon, Argon, using the Gemini 4 IDs verified in official documentation.
- Preserve working Claude Opus 5.5 and Sonnet 5.5 choices.
- Authentication, audit logging, MCP decisions, and egress classification must remain functional.
- No provider credentials, private host paths, or deployment addresses in the public build repository.
- A configuration flag alone does not prove functionality: run actual synthetic calls and document ingestion.

## Review focus

- Authenticated server mode must send the current Bearer session token, including after refresh; SQLite mode continues to work.
- Gateway URL joining must not duplicate `/v1`; native streaming and tool continuation must work.
- A saved retired model must migrate to a supported choice from the same provider.
- A scanned PDF must be rendered before Tesseract, retain page markers, and fail visibly if OCR yields no usable text.
- Real embeddings must be finite and match the configured index dimensions; synthetic document retrieval must return the uploaded text.

## Task 1: Web authentication and operational controls

**Files:** create `scripts/configure-web-auth.mjs` and its verification script; patch upstream `frontend/src/lib/patronApi.ts`, raw backend fetch call sites, and the relevant perimeter/model controls.

**Interface:** an authenticated fetch helper with the normal fetch response contract, using the existing Supabase session resolver.

- [x] Reproduce the protected status, MCP, and audit endpoints returning 401 for the cookie-only requests currently issued by the web UI.
- [x] Add a regression test for Bearer header propagation and header merging.
- [x] Patch the affected frontend calls through the shared helper without loosening backend authorization.
- [x] Verify the audit page, MCP status, evidence button, model settings link, and US-provider status with an authenticated administrator.

## Task 2: Provider routing and native model catalog

**Files:** update `scripts/configure-provider-urls.mjs`, `scripts/verify-provider-routing.mjs`; create model catalog patch/verification scripts; update `docs/provider-configuration.md`.

**Interface:** runtime provider base URLs and gateway credentials, preserving native wire formats and provider classification. Model routing aliases are gateway configuration.

- [x] Reproduce hardcoded URLs and stale native catalogs in the installed/server source.
- [x] Test native URL joining, model choice resolution, and same-provider migration before implementing the patch.
- [x] Add configurable OpenAI Responses and OpenRouter chat URLs; set Anthropic and Google SDK origin overrides explicitly where required.
- [x] Synchronize backend and frontend native catalogs, default auxiliary models, and legacy aliases.
- [x] Configure and verify gateway aliases against available live upstream connections.
- [x] Exercise synthetic requests through all required native surfaces; include OpenAI tool continuation and streaming.

## Task 3: OCR and local embeddings

**Files:** create `scripts/configure-ocr.mjs` and verification; patch upstream OCR/conversion/ingestion files. Add necessary OCR runtime packages in generated Dockerfile recipes.

**Interface:** the existing OCR subprocess returns page-delimited text; the existing local embedding interface remains 384-dimensional multilingual E5.

- [x] Preserve the reproduced failing scanned-PDF fixture as a regression test.
- [x] Render PDF pages through bundled pdfjs/canvas before Tesseract, preserving page numbers.
- [x] Surface OCR/conversion failures instead of storing a ready document with empty text.
- [x] Include Tesseract and Polish/English language data in Docker and configure its command.
- [x] Run real synthetic image/PDF OCR and embedding/retrieval tests on both installations.

## Task 4: Build, deploy, and verify

**Files:** integrate all patches and checks in `scripts/build.sh`; update build documentation. Windows modifications must have a reproducible patch record.

- [x] Run focused regression checks and required build/type checks; report any pre-existing failing gate accurately.
- [x] Publish the paired backend/frontend images through the existing build workflow.
- [x] Deploy the image pair and runtime settings through Portainer; apply equivalent Windows release patches and restart Patron.
- [x] Recheck authenticated API behavior, current model choices, gateway request logs, and OCR/index/search paths.
- [x] Record the exact successful tests and any remaining external-provider blockers in the completion report.

## Decisions

- Native protocol adapters are retained, avoiding a wholesale provider rewrite.
- OCR and embeddings stay local because the request asks to verify them and the installed local embedder already works.
- Implementation proceeds in independent web, Windows/OCR, and gateway/provider work streams, with a final integrated review.
- Split the internal S3 endpoint used for I/O from the public endpoint used to sign browser downloads. Synthetic Put/Get and public proxy signatures were verified.
- Persist the local retrieval database in server mode, report its metadata in health, and discard document indexes in both metadata backends. Deletion tombstones prevent an in-flight embedding job from recreating removed text.
- Replay the complete native Responses transcript only for the observed missing-response-state error; never rerun tools as part of that retry. Count completed response token usage.
- Add verified standard prices for the new native models so measured usage remains included in existing case budgets.
- Invalidate only Electron HTTP/code caches after changing immutable model-picker chunks; preserve profile state.
- Run the synthetic two-page OCR check against the packaged Docker backend before publication.
- Route attached-scan reads through the same local converter as ingestion; preserve a short, meaningful native PDF text layer when attempted OCR fails, and keep the input-security guard after conversion.
- Use verified live defaults (GPT-6.2 main chat, Hydrogen tabular review, Argon titles). Migrate the retired native Flash alias to Hydrogen so persisted schema defaults also resolve to the working model; preserve explicit Carbon and Neon choices.
- Reuse precise audit row-hash timestamp handling for the chain verifier. PostgreSQL's equivalent UTC representation must not create false mismatches, and meaningful microsecond changes must remain detectable.

## Pre-deployment validation

- Upstream source: `66055857db5316735c7e970daa75e24ed50a1104`.
- Backend TypeScript build passed. Final full backend suite: 188 files, 2265 tests passed; one skipped and five todo.
- Frontend suite: 43 files and 306 tests passed after authentication/catalog changes.
- Fresh-checkout recipe and repeat application passed, including 18 origin cases, eight authenticated-fetch cases, ten protected call sites, native model resolution, native HTTP routing and tool-state recovery.
- Windows maintenance tests passed; the final compiled payload contains ten backend files and validates both model-picker bundles before applying.
- Real local Tesseract read synthetic PNG and two-page raster PDF fixtures, preserving both page markers.
- External deployment tests were completed after restart on both targets. Provider account availability was checked separately from catalog and protocol compatibility.
- The final Windows maintenance passed real image/PDF ingest, vector/BM25 retrieval, empty-scan failure handling, and a GPT-6.2 `read_document` roundtrip that recovered both facts from a two-page scan. Audit chain status was `ok`; synthetic fixtures were deleted.


## Completed container deployment verification

- Recipe commit: `704c8cea9f9700fff3ea3c68ebe3ae5444f6f5c7`.
- Paired image version: `sha-cb35f6464d04b4c5b96b`; both runtime source labels match tested upstream `66055857db5316735c7e970daa75e24ed50a1104`.
- [Final image build and publication](https://github.com/elconcept/patron-build/actions/runs/46212707375) passed, including real packaged PNG/two-page PDF OCR.
- Running backend/frontend manifests matched the published pair. Existing latest-tag update policy and the dedicated persistent retrieval volume were retained.
- Authenticated browser governance requests returned 200 with Bearer headers. The consent banner, MCP status, evidence action, model-settings link and audit page were visible.
- Final audit verification returned `ok` with zero findings; original audit rows and hashes were preserved.
- Real text PDF, PNG and scanned PDF uploads, exact-byte downloads, 384-dimensional local embeddings and scoped retrieval passed. The index survived a backend restart, and normal deletion left zero test chunks.
- Final GPT-6.2 tool calls read both a two-page scan and PNG, recovered the synthetic contract term and amount with citations, and finished without stream errors. The actual title route generated and persisted a title with its configured 64-token Argon request.
- Native model selection persisted across reload in an isolated test browser; the saved tabular preference resolved to Hydrogen.
- Synthetic documents/chats and temporary sessions were removed. No credential values, host addresses or operator screenshot content are included in this repository.

See [Windows verification](../../windows-verification-2026-11-29.md) for the desktop maintenance and its reproducible live checks.
