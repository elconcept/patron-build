# Remaining upstream mirrors

Only the UniFi MCP mirror remains in this manifest pending direct upstream migration. Homepage is deployed from ghcr.io/gethomepage/homepage:latest. Basic Memory is built from upstream main by elconcept/basic-memory-docker with UID=1029 and GID=100. MinIO is selected in the deployment image lock from the verified public mirror ghcr.io/projekt-manager-org/minio. No new MinIO binary or local fork is introduced.
