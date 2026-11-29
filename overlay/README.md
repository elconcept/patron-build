# Patron overlay package

The [package index](package.json) lists the public runtime files, entry points, health signals and operator inputs for the Docker, Windows, OCR and free-pool modules. File paths and source commands in the index are relative to the repository root. A `#` suffix identifies a JavaScript module export. Use the full repository checkout when building images so the build entry points can resolve their source transformation scripts and patches.

| Module | How it runs | Health evidence |
| --- | --- | --- |
| [`docker`](docker/README.md) | GitHub Actions builds from current official upstream and publishes the completed pair. Scoped WUD reconciliation deploys the two matched digests. | Backend and frontend health checks plus the updater’s scoped `state.json`. |
| [`windows`](windows/README.md) | The external overlay integrates with the official updater and checks compatibility against the installed resources. | `node controller.cjs status` from the installed overlay directory. |
| [`ocr`](ocr/README.md) | A Python service runs the operator-supplied Azure ADI converter. Patron uses the Node relay from Docker or Windows. | `GET /health` identifies the service. Authenticated `GET /usage` reports the retained bridge ledger. |
| `free-pool` | The existing Node watcher refreshes the strict zero-price pool through the gateway management API. | `free-pool-status.json` contains the last successful verification timestamp and eligible model count. |

In `patrom-stack`, the OCR service and free-pool watcher run as separate Compose services with their own resources and writable state. Mount public runtime files read-only from the deployed recipe revision. Supply the OCR skill, service token and gateway routing inputs through operator-managed files or environment configuration. Keep the OCR cache and ledger and the free-pool manifest and status in their respective persistent state directories.

The Docker updater continues to reconcile only the Patron backend and frontend image pair. Apply a new deployment recipe to refresh the explicitly mounted OCR and free-pool runtime files. The Windows module continues to work with the official desktop installation and shared OCR endpoint.
