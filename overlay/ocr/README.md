# External Azure ADI OCR overlay

This adapter uses Patron's existing `PATRON_OCR_CMD` subprocess contract. It does not replace the backend converter or add an Azure SDK to Patron. The operator supplies a private, unmodified ADI converter and credentials; those files are **not included** in this repository.

## Runtime boundary

- `relay.cjs` is the external command. It sends a PDF/image to a private HTTP service and returns Markdown on stdout, including `[Page N]` markers used by Patron.
- `service.py` serializes conversion requests, preserves ADI raw results, shares a content-addressed cache across both deployments, and reserves pages before submission in a persistent monthly ledger.
- `bootstrap.py` supports a private Portainer deployment using an official Python image as user `1000:1000`, a read-only root filesystem and its own Docker volume mounted at `/tmp`. It imports the operator-provided payload only into that volume. No host bind or host configuration write is required.
- The optional `Dockerfile` packages only this generic adapter. The private skill and token must be supplied separately; never add them to a public build context.

The two supported deployment styles are alternatives. An application update cannot overwrite the service state. The runtime configuration must likewise live in the Windows external overlay directory or the private Docker/Portainer stack configuration.

## Patron configuration

```dotenv
PATRON_OCR_CMD="node /app/overlay/ocr/relay.cjs {input}"
PATRON_OCR_SERVICE_URL=http://PRIVATE-OCR-HOST:8097/v1/ocr
PATRON_OCR_SERVICE_TOKEN=PRIVATE_SERVICE_TOKEN
```

On Windows, quote the absolute Node and relay paths inside `PATRON_OCR_CMD`. The token authenticates the internal service; it is not the Azure subscription key. The Azure key stays with the private service.

This is **cloud OCR**. It sends source document pages to the operator-selected Azure account. Selecting a local language model does not make this independently configured OCR engine local. Operators requiring local-only conversion should select the existing Tesseract command instead. There is no silent fallback to another engine.

## Free-tier and caching behavior

The supplied converter physically splits PDFs into at most two pages and 4,000,000 bytes per request, keeps the complete Azure response, checks page coverage and rate-limits requests. The bridge keeps original image pixel resolution when embedding an image into a PDF. It rejects an oversized physical page rather than silently reducing image quality.

The default bridge budget is 500 pages per UTC calendar month. Reservations include failed/ambiguous submissions conservatively. This ledger counts only requests through this service; it cannot report Azure usage from other applications or the true remaining account quota. A failed or interrupted submission is not automatically resent. Identical successful input uses the cache, including after service restart. A corrupted output is reported instead of spending quota to regenerate it silently.

`GET /health` reports engine identity without credentials. Authenticated `GET /usage` reports the bridge ledger. The private raw JSON and original source remain in the service volume for inspection. Page-boundary ambiguity fails explicitly rather than inventing source citations.

## Verification

```sh
python -m unittest discover -s overlay/ocr -p 'test_*.py'
node --check overlay/ocr/relay.cjs
```

The tests cover cache persistence and integrity, failed-submission deduplication, the pre-submission budget gate, image pixel preservation, invalid input and page-boundary handling. Live acceptance uses synthetic three-page scans and an image to exercise the F0 split and repeated-content cache.

Official reference: [Azure limits](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/service-limits?view=doc-intel-4.0.0), [pricing](https://azure.microsoft.com/en-us/pricing/details/document-intelligence/), [Layout](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout?view=doc-intel-4.0.0).
