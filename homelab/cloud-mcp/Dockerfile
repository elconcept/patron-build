# Public packages only. Credentials and gcloud profiles are runtime inputs.
FROM gcr.io/google.com/cloudsdktool/google-cloud-cli:stable AS google_cli
FROM node:22-trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 libicu76 libssl3t64 ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=google_cli /usr/lib/google-cloud-sdk /opt/google-cloud-sdk
ENV PATH="/opt/google-cloud-sdk/bin:$PATH" \
    CLOUDSDK_PYTHON="/usr/bin/python3" \
    CLOUDSDK_CONFIG="/config/gcloud" \
    CLOUDSDK_CORE_DISABLE_PROMPTS="1" \
    AZURE_TOKEN_CREDENTIALS="prod"
RUN npm install -g supergateway@4.2.2 @azure/mcp@4.0.0-beta.10 @google-cloud/gcloud-mcp@0.5.3 \
 && npm cache clean --force
WORKDIR /app
COPY config.json /app/config.json
COPY --chmod=755 start.sh /app/start.sh
RUN python3 --version && gcloud --version && azmcp --version \
 && supergateway --config /app/config.json --checkConfig
EXPOSE 8000
ENTRYPOINT ["/app/start.sh"]
