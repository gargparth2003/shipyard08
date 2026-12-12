FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS node-runtime
FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
RUN apk add --no-cache libstdc++ ca-certificates \
  && addgroup -S -g 10001 shipyard \
  && adduser -S -D -H -u 10001 -G shipyard shipyard
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
WORKDIR /srv
ARG APP_VERSION=v1
ARG FIXTURE=healthy
ENV NODE_ENV=production APP_VERSION=${APP_VERSION} FIXTURE=${FIXTURE}
COPY --chown=10001:10001 sample-app/server.mjs ./
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=2s --start-period=2s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8080/readyz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server.mjs"]
