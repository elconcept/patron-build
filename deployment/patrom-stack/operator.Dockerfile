# Docker27 negotiates with the deployed Engine24/API1.43. The immutable Node22
# Bookworm image already contains flock; no host installs or floating APKs.
FROM docker@sha256:851f91d241214e7c6db86513b270d58776379aacc5eb9c4a87e5b47115e3065c AS docker_cli
FROM node@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb
COPY --from=docker_cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker_cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
COPY deployment/patrom-stack/stack.mjs /opt/patron/stack.mjs
RUN node -e 'if (Number(process.versions.node.split(".")[0]) !== 22) process.exit(1)' \
 && test -x /usr/bin/flock \
 && docker --version \
 && docker compose version
ENV HOME=/tmp
ENTRYPOINT ["node", "/opt/patron/stack.mjs"]
