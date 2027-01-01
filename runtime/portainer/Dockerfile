# Only deployment inputs. The two Patron application images are used unchanged.
FROM golang:1.24.13-bookworm AS client
WORKDIR /src
RUN git init -q && git fetch -q --no-tags --depth=1 https://github.com/minio/mc.git 7394ce0dd2a80935aded936b09fa12cbb3cb8096 \
    && git checkout -q --detach FETCH_HEAD \
    && CGO_ENABLED=0 go build -trimpath -tags kqueue -ldflags "$(go run buildscripts/gen-ldflags.go)" -o /mc .

FROM docker/compose-bin:v5.8.1 AS compose
FROM node:22-bookworm
WORKDIR /opt/stack
COPY --from=client /mc /usr/local/bin/mc
COPY --from=compose /docker-compose /usr/local/bin/docker-compose
COPY supabase/ ./supabase/
COPY schema.sql initialize.sh connectors.mjs ./
COPY portainer/ ./
# Only the public Supabase anon/publishable key is bundled; PATRON_PUBLIC_URL is set at runtime.
RUN --mount=type=secret,id=web,required=true \
    cp /run/secrets/web public-key \
    && chmod 0444 public-key
ENTRYPOINT ["/bin/sh", "/opt/stack/prepare.sh"]
