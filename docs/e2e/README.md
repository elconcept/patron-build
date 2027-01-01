# Wyniki E2E i zrzuty z Chromium (GitHub Actions)

- Data (UTC): 2027-01-01T12:29:25.798Z
- Commit: `6af229ea`
- Tag obrazów: `compose.yaml defaults`
- Przebieg Actions: [GitHub Actions run](https://github.com/elconcept/patron-build/actions/runs/53137050847)

Wszystkie testy uruchamiane są równolegle na osobnych maszynach VM (po jednej na scenariusz) na świeżym stosie `compose.yaml` z danymi syntetycznymi.

| Scenariusz | Opis | Wynik | Czas | Uwagi |
|---|---|---|---:|---|
| `bootstrap-auth` | Auto-generated .env password, login and restart persistence | **PASS** | 66s | Auto-generated password in /state/.env verified; survived restart with changed env; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress |
| `case-files` | Case create, PDF upload, preview, PDF delete and case delete | **PASS** | 16s | Create case, upload PDF, preview, delete PDF and delete case passed; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress, upstream 401  |
| `pdf-download` | Real browser PDF download from case storage | **FAIL** | 37s | Signed URL points to http://minio:9000; page.waitForEvent: Timeout 30000ms exceeded while waiting for event "download" =========================== logs ===========================  |
| `chat-main` | OpenRouter inference on main /assistant screen | **PASS** | 13s | Main assistant OpenRouter chat 05fb4ccd returned 425; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress, upstream 401 /backend/api/pa |
| `chat-case` | OpenRouter inference querying uploaded case PDF | **PASS** | 43s | Case OpenRouter chat acd10d8d read uploaded PDF (76983, 4287); upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress, upstream 401 /backe |
| `docx-skills` | DOCX create/edit/accept cycle and 3-stage draft refine skills | **PASS** | 496s | DOCX Protokol najmu 60819f.docx V1->V2 tracked edit accepted; 3 skills verified; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress, u |
| `ocr-azure-embed` | Azure Document Intelligence OCR + E5 384D index and retrieval | **PASS** | 27s | azure OCR + 384D E5 + semantic/BM25 retrieval verified after backend restart; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress, upst |
| `ocr-tesseract-embed` | Local Tesseract PL/EN OCR + E5 384D index and retrieval | **PASS** | 23s | tesseract OCR + 384D E5 + semantic/BM25 retrieval verified after backend restart; upstream: upstream 401 /backend/api/security/mcp-status, upstream 401 /backend/api/config/egress,  |
| `mcp-tools` | All 7 bundled MCP connectors live reads (+ Repertorium status) | **FAIL** | 36s | Bundled MCP connector read failed: nsa__get_judgment: AssertionError: The expression evaluated to a falsy value:    assert.ok(Object.hasOwn(operations,name) && result && !result.is |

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

### docx-skills-docx-case

![docx-skills-docx-case](screenshots/docx-skills-docx-case.png)

### docx-skills-skills

![docx-skills-skills](screenshots/docx-skills-skills.png)

### mcp-tools-connectors

![mcp-tools-connectors](screenshots/mcp-tools-connectors.png)

### ocr-azure-embed-ocr-azure

![ocr-azure-embed-ocr-azure](screenshots/ocr-azure-embed-ocr-azure.png)

### ocr-tesseract-embed-ocr-tesseract

![ocr-tesseract-embed-ocr-tesseract](screenshots/ocr-tesseract-embed-ocr-tesseract.png)

### pdf-download-before-download

![pdf-download-before-download](screenshots/pdf-download-before-download.png)

