# Pinned upstream mirrors

`homelab/upstreams.json` records explicit public source digests and the exact
Linux/amd64 image configuration. The mirror workflow copies manifests and layers
to the existing private `concept5400/patron` repository. It does not rebuild
applications. Skopeo's `--all --preserve-digests` keeps the upstream manifests,
and the workflow checks the destination digest and runtime configuration digest.

Run **Mirror pinned public upstream images** manually, or commit an explicit
digest change to the manifest. There is no floating source tag, schedule,
deployment hook or automatic NAS deployment. App version changes require a
reviewable manifest edit and a separate stack update.

Runtime tags are `homelab-upstream-<name>-latest`. Each mirrored upstream digest
also has an immutable `homelab-upstream-<name>-sha-<digest>` tag.

MinIO is recorded as `mode: imported` and is excluded from the mirror jobs.
Its former official registry is no longer anonymously readable. The exact
existing official image was exported and pushed without a rebuild, preserving
the recorded configuration digest. This is a frozen import, with no claim of
future public upstream availability or automatic updates.

Tool reference:
https://github.com/podman-container-tools/skopeo/blob/main/docs/skopeo-copy.1.md
