FROM golang:1.24.13-bookworm@sha256:1a6d4452c65dea36aac2e2d606b01b4a029ec90cc1ae53890540ce6173ea77ac AS builder
ENV MINIO_REV=9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a
WORKDIR /src
RUN git init -q && git fetch -q --no-tags --depth=1 https://github.com/minio/minio.git "$MINIO_REV" \
    && git checkout -q --detach FETCH_HEAD && test "$(git rev-parse HEAD)" = "$MINIO_REV"
ENV CGO_ENABLED=0 GOTOOLCHAIN=local GOMAXPROCS=3
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    go build -mod=readonly -tags kqueue -trimpath -o /minio . && go mod verify && git diff --exit-code -- go.mod go.sum
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
COPY --from=builder /minio /usr/local/bin/minio
RUN install -d -o node -g node -m 0700 /data
USER node
ENTRYPOINT ["/usr/local/bin/minio"]
CMD ["server", "/data", "--console-address", ":9001"]
