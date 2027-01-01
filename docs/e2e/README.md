# Wyniki E2E i zrzuty z Chromium (GitHub Actions)

- Data (UTC): 2027-01-01T17:12:06.504Z
- Commit: `c6f38d4f`
- Tag obrazów: `sha-eb57d923e99d81c20e98cb06`
- Przebieg Actions: [GitHub Actions run](https://github.com/elconcept/patron-build/actions/runs/53170382418)

Wszystkie testy uruchamiane są równolegle na osobnych maszynach VM (po jednej na scenariusz) na świeżym stosie `compose.yaml` z bind mountami w `PATRON_DATA_DIR`, bezpośrednim portem hosta i danymi syntetycznymi.

| Scenariusz | Opis | Wynik | Czas | Uwagi |
|---|---|---|---:|---|
| `bootstrap-auth` | Bind mounts, direct host port, auto-generated .env password, models.toml edit/persistence and restart | **PASS** | 69s | Bind mounts + direct port 28471 + auto password + models.toml edit survived recreate + /signup autoconfirm + zero 401s |
| `case-files` | Case create, PDF upload, preview, PDF delete and case delete | **PASS** | 14s | Create case, UI-I18N-PL + HIDE-MCP-WARNING-BANNER + CLOUD-CONSENT-UI, upload/preview/delete PDF, delete case OK |
| `pdf-download` | Real browser PDF download via MINIO-DOWNLOAD-PROXY + 403 negative checks | **PASS** | 6s | Negative 403 guards passed; Chromium downloaded 15039 bytes matching PDF |
| `chat-main` | OpenRouter inference on main /assistant screen | **PASS** | 20s | Main assistant OpenRouter chat 29b09996 returned 425; upstream: upstream 500 /backend/chat/:id/generate-title |
| `chat-case` | OpenRouter inference querying uploaded case PDF | **PASS** | 36s | Case OpenRouter chat 8c8b1a49 read uploaded PDF (76983, 4287); upstream: upstream 500 /backend/chat/:id/generate-title |
| `docx-skills` | DOCX create/edit/accept cycle and 3-stage draft refine skills | **FAIL** | 43s | Patron reported a failed or incomplete stream |
| `ocr-azure-embed` | Azure Document Intelligence OCR + E5 384D index and retrieval | **PASS** | 26s | Azure Document Intelligence (no fallback) + 384D E5 + semantic/BM25 retrieval after restart |
| `ocr-tesseract-embed` | Local Tesseract PL/EN OCR + Azure-unavailable fallback + E5 384D retrieval | **PASS** | 26s | Tesseract without credentials + unreachable-Azure fallback -> Tesseract + 384D E5 + retrieval after restart |
| `mcp-tools` | All 7 bundled MCP connectors + Repertorium live reads | **PASS (WARN)** | 78s | 5/7 bundled MCP OK + Repertorium=true; WARN (external outage): 2 |

## Szczegóły błędów (pełna, nieucięta diagnostyka)

### `docx-skills`

```text
Patron reported a failed or incomplete stream
```


## Ostrzeżenia (zewnętrzne awarie portali publicznych)

### `mcp-tools`

```text
nsa__get_judgment -> WARN (external outage): external_outage (after 3 attempts): [upstream_error] Blad komunikacji z CBOSA (orzeczenia.nsa.gov.pl): Client network socket disconnected before secure TLS connection was established. Sprobuj ponownie za chwile.
```

```text
isap__get_act -> WARN (external outage): external_outage (after 3 attempts): [upstream_unavailable] Sejm ELI nie odpowiedzial (fetch failed). Sprobuj ponownie za chwile.
```


## Zrzuty ekranu

### bootstrap-auth-after-restart

![bootstrap-auth-after-restart](screenshots/bootstrap-auth-after-restart.png)

### bootstrap-auth-assistant

![bootstrap-auth-assistant](screenshots/bootstrap-auth-assistant.png)

### case-files-after-remove

![case-files-after-remove](screenshots/case-files-after-remove.png)

### case-files-preview

![case-files-preview](screenshots/case-files-preview.png)

### case-files-upload

![case-files-upload](screenshots/case-files-upload.png)

### chat-case-assistant-case

![chat-case-assistant-case](screenshots/chat-case-assistant-case.png)

### chat-main-assistant-main

![chat-main-assistant-main](screenshots/chat-main-assistant-main.png)

### mcp-tools-connectors

![mcp-tools-connectors](screenshots/mcp-tools-connectors.png)

### ocr-azure-embed-ocr-azure

![ocr-azure-embed-ocr-azure](screenshots/ocr-azure-embed-ocr-azure.png)

### ocr-tesseract-embed-ocr-tesseract

![ocr-tesseract-embed-ocr-tesseract](screenshots/ocr-tesseract-embed-ocr-tesseract.png)

### pdf-download-after-download

![pdf-download-after-download](screenshots/pdf-download-after-download.png)

### pdf-download-before-download

![pdf-download-before-download](screenshots/pdf-download-before-download.png)

