# Self-hosted storage and retrieval

Patron's document metadata can live in Supabase while its retrieval index still
uses local SQLite. Persist that index independently of the backend container and
of the embedding model cache.

```dotenv
PATRON_DB_BACKEND=supabase
PATRON_DB_PATH=/app/data/patron.db
PATRON_STORAGE=r2
R2_ENDPOINT_URL=http://minio:9000
R2_PUBLIC_ENDPOINT_URL=https://patron.example.invalid
R2_BUCKET_NAME=patron
```

The S3 access and secret keys remain private runtime configuration. The internal
endpoint handles uploads, downloads, listing and deletion. The optional public
endpoint is used **only to sign browser downloads**. If it is absent, signing
continues to use `R2_ENDPOINT_URL`, preserving the upstream behavior.

The public proxy must preserve the original request host and the path
`/<bucket>/<object key>` when forwarding to MinIO. Changing a signed URL's host
or path after signing invalidates the signature. Keep server-to-server S3 I/O
off a public login gateway: an HTML redirect is not an S3 response.

The current backend image runs as UID/GID `1100:1100`. Create a dedicated private
data directory owned by that user and mount it at `/app/data`:

```yaml
services:
  backend:
    volumes:
      - ./data:/app/data
      - ./model-cache:/app/node_modules/@huggingface/transformers/.cache
```

Use the deployment's existing absolute volume paths where appropriate. The
SQLite database, WAL and shared-memory files must remain in the same persistent
directory. Model weights live in the separate cache; multilingual E5 embeddings
remain local.

OCR is independently configured through `PATRON_OCR_CMD`. The selected Azure ADI
bridge sends source pages to the operator's Azure account and stores its cache,
raw results and page ledger in a separate persistent service volume. Docker
runtime settings and the Windows external `overlay.env` hold the relay URL and
service token; the Azure key stays in the service. Application replacement must
preserve those runtime settings and the service volume.

```dotenv
PATRON_OCR_CMD="node /app/overlay/ocr/relay.cjs {input}"
PATRON_OCR_SERVICE_URL=http://PRIVATE-OCR-HOST:8097/v1/ocr
PATRON_OCR_SERVICE_TOKEN=PRIVATE_SERVICE_TOKEN
```

See the [external OCR guide](../overlay/ocr/README.md) for Windows path quoting,
cache behavior and quota accounting. For an explicitly local OCR deployment,
`PATRON_OCR_CMD=tesseract {input} stdout -l pol+eng` remains an alternative when
the Tesseract runtime is installed; scanned PDF pages are rendered before OCR.
There is no silent fallback between engines.

`configure-server-retrieval.mjs` makes the authenticated admin status endpoint
read this local index in Supabase mode. Document and case deletion clear the
retrieval artifacts in both metadata modes. A discarded document UUID is marked
for the process lifetime so queued, running and late indexing jobs cannot restore
deleted content. Ordinary reindexing retains its existing behavior.

## Verification

The backend regression tests exercise actual HTTP routes and local SQLite, with
synthetic identity/database boundaries and a deterministic embedding fixture.
They cover authorization, index reopening at the configured path, metadata
reporting, document/case cleanup, and deletion while jobs are running or queued.
Storage tests use a local HTTP receiver for real S3 SDK I/O and verify the signed
public host, bucket path and download filename.

```sh
npm test --prefix backend -- --run src/lib/storage-endpoints.test.ts src/routes/server-retrieval.test.ts
```

Deployment verification also needs a synthetic document upload, a retrieval hit,
a browser download with a valid public signature, removal through the application
API, and confirmation that no fixture fragments remain. A successful standalone
embedding call does not prove the document upload and indexing path.
