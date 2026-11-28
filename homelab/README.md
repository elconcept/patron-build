# Public-source homelab images
This build lane reads only this public repository and the public repositories in
`targets.json`. It has no private-repository token or private source checkout.
Publishing uses the Docker Hub credentials already configured for Patron.

The workflow runs on GitHub-hosted Ubuntu every six hours, on changes under
`homelab/`, or manually for one target or `all`. A source SHA already present
in Docker Hub is skipped. Images use the existing private repository:
`concept5400/patron:homelab-<target>-latest` and
`concept5400/patron:homelab-<target>-sha-<source-commit>`.

## Generic cloud MCP
`cloud-mcp/` installs the official Azure and Google Cloud MCP packages plus
Supergateway. Python and gcloud are present in the final image.
Routes: `/azure/mcp` and `/gcp/mcp` on port 8000.

Supply `SUPERGATEWAY_API_KEY` and the Azure credential environment variables
at runtime. Mount an existing gcloud CLI profile at `/config/gcloud`.
The container does not download npm packages at startup.

Upstream packages:
- https://github.com/supercorp-ai/supergateway
- https://github.com/microsoft/mcp
- https://github.com/googleapis/gcloud-mcp
