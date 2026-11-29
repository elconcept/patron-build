# Historical Windows Patron maintenance verification — 2026-11-29

> **Superseded operating approach.** This report preserves the observations from
> the earlier, version-specific 1.4.0 maintenance deployment. Its compiled payload,
> environment location, model choices and local OCR configuration are historical.
> Use the [persistent Windows overlay](../overlay/windows/README.md) for current
> installation and automatic official updates. The
> [update-overlay verification report](update-hardgate-verification-2026-11-29.md)
> records the replacement design and its acceptance status; the observations below
> do not establish acceptance of that newer update path.

## Installed target

- Target: the existing Windows 11 desktop installation.
- Desktop release: PATRON 1.4.0, upstream updater `matematicsolutions/patron`.
- Program: `%LOCALAPPDATA%\Programs\PATRON\PATRON.exe`.
- Resources: program directory plus `resources`; backend JavaScript is in `backend\dist`, UI bundles in `frontend\.next`.
- User state: `%APPDATA%\patron-desktop`; the existing database, local storage and sessions were retained.

## Applied maintenance

The maintenance package contains ten backend files: five provider/model adapters, pricing, OCR runner, document ingestion, chat tool dispatch, and conversion routing. Eight installed UI chunks were updated. The script validates the desktop version, payload allowlist/checksums and both model-picker anchors before writing; it requires the application to be stopped and an explicit Patron profile directory. Only Electron `Cache` and `Code Cache` are removed to invalidate unchanged immutable chunk URLs. No backup files were created.

All four provider configurations use the existing OmniRoute LAN origin. OpenAI and OpenRouter use `/v1`; Anthropic and Google use the origin. Fresh, restricted integration keys were delivered encrypted and installed in `resources\backend\.env`; no credentials or private deployment addresses appear in this report. The obsolete model-map environment variable is absent. The local embedding model remains `Xenova/multilingual-e5-small`, dimension 384.

The native picker shows GPT-6.2 Astra, GPT-6 Astra, Gemini 4 Hydrogen, Neon, Carbon and Argon. Anthropic Opus/Sonnet 5.5 remain available. The five existing OpenRouter picker entries are unchanged. The main default is GPT-6.2 Astra; the tabular default and retired native Gemini Flash alias resolve to Hydrogen. Explicit Carbon and Neon choices remain distinct. GPT-6.2 Astra was selected through the actual desktop menu; the selection survived page reload and the final restart. The final operator tabular preference is Gemini 4 Hydrogen, saved and verified through the normal profile API. The main chat selection remains GPT-6.2 Astra.

## Verified behavior

| Check | Observed result |
| --- | --- |
| Backend health and frontend after final restart | HTTP 200 / 200 |
| Audit chain | HTTP 200, verdict `ok`, guard known, no pending acknowledgement |
| MCP security gateway | HTTP 200, active, mode `enforce` |
| Provider consent controls | Existing consent configuration retained |
| PNG upload and local OCR | HTTP 201; recognized contract term |
| Two-page raster PDF upload and OCR | HTTP 201; both pages recognized and indexed with page numbers |
| Local embedding and index | Three synthetic chunks stored with vectors; dimension 384 |
| Production vector retrieval | Term query returned page 1 with `14 dni` |
| Production BM25 retrieval | Exact amount query returned page 2 with `7300` |
| Blank image | HTTP 422, visible OCR error, status `error`, no version or index |
| GPT-6.2 simple chat through Patron | HTTP 200, exact requested marker, no stream error |
| Native Anthropic Sonnet chat | HTTP 200, exact requested marker |
| Native Gemini Hydrogen chat | HTTP 200, exact requested marker |
| OpenRouter Sonnet chat | HTTP 200, exact requested marker |
| Scanned PDF attachment with `read_document` | One document read, GPT-6.2 returned `14 dni` and `7 300 zł` with source references; no stream error |
| PNG attachment with `read_document` | Same correct term and amount with source references; no stream error |

The first live scanned-document chat exposed a separate read path that bypassed OCR even though indexing succeeded. The final patch routes attached PDFs/images through the same local conversion policy, before the existing input-security guard. OCR failures, blank output and page-marker-only results provide no usable source. Short native PDF text is retained if an OCR enrichment attempt fails or returns no text, and the recovered text still passes the guard.

The final ingestion/retrieval smoke completed in 5.16 seconds. The scanned-PDF chat/tool roundtrip completed in 18.85 seconds; the PNG equivalent in 7.70 seconds. These timings describe synthetic fixtures on this machine, not general performance guarantees.

## Reproducibility and cleanup

- `scripts/configure-ocr.mjs` applies `patches/ocr-scanned-pdf.patch`; apply, repeat-apply and upstream-drift checks pass.
- OCR/chat regression tests: 45 passing tests across eight focused files, including security and log-masking checks. Failing baselines were recorded before the repairs.
- `scripts/windows-maintenance.test.mjs`: seven passing tests covering pristine and previously patched UI, model aliases, payload packaging and cache/state preservation.
- `scripts/smoke-windows-ingest.cjs`: real HTTP uploads plus packaged SQLite/vector retrieval; run using Electron's Node runtime to match the SQLite ABI.
- `scripts/smoke-windows-chat.cjs BACKEND_DIR [pdf|png]`: real HTTP attachment/tool roundtrip; run with Node.

All synthetic documents and chats were deleted through the application. A read-only database check found zero remaining documents with the maintenance fixture prefixes. Associated indexes were verified removed. The ephemeral RSA receiver was closed, and the temporary maintenance directory and staged credential material were deleted. The active gateway configuration remains installed.

## Limits of the superseded approach

Model availability also depends on the configured gateway accounts. Native choices remain explicit and are not silently substituted when an upstream account cannot serve a model. Existing OpenRouter picker entries are intentionally unchanged.

This maintenance patch was specific to desktop 1.4.0. An official update could replace its patched resources and backend environment file, so it did not satisfy the automatic-update requirement. The persistent overlay now keeps configuration outside those resources and regenerates compatible changes from each newly installed release. The old compiled payload must not be reapplied over a later official release. See the [current Windows guide](../overlay/windows/README.md) and [separate live acceptance record](update-hardgate-verification-2026-11-29.md).
