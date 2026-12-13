FROM gcr.io/google.com/cloudsdktool/google-cloud-cli:stable AS gcloud
FROM node:26.15.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3 && rm -rf /var/lib/apt/lists/* && npm install --global pnpm@12.26.0
COPY --from=gcloud /usr/lib/google-cloud-sdk /usr/lib/google-cloud-sdk
ENV PATH=/usr/lib/google-cloud-sdk/bin:$PATH NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN MONGODB_URI=mongodb://build.invalid/goc pnpm build && mkdir .photos && chown node:node .photos
USER node
ENTRYPOINT ["node", "deploy/app.mjs"]
