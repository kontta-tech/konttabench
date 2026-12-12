# KonttaBench CLI image.
#
# Build from the repository root:
#   docker build -f docker/Dockerfile -t konttabench:1.0.0 .
# Tag with the version in package.json; never rely on "latest" (the Python wrapper refuses it).
# Run (the current directory is the working directory inside the container):
#   docker run --rm -v "$PWD:/work" -w /work konttabench:1.0.0 validate --manifest /opt/konttabench/manifests/v1.0/public.json
#
# Only public material is copied: the hidden splits (cases/test, cases/live, expected/test, expected/live) and
# private reports are excluded by Dockerfile.dockerignore and are never in the image.

FROM node:24-slim AS build
WORKDIR /src
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
RUN npm ci --no-audit --no-fund
COPY scripts ./scripts
COPY src ./src
RUN node scripts/build.mjs

FROM node:24-slim

LABEL org.opencontainers.image.title="konttabench" \
      org.opencontainers.image.version="1.0.0" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.source="https://github.com/kontta-tech/konttabench"

ENV NODE_ENV=production \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

WORKDIR /opt/konttabench

# Runtime dependencies only (yaml, zod), pinned by the lockfile.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

COPY --from=build /src/dist ./dist
COPY bin ./bin
COPY src/weights.v1.json ./src/weights.v1.json
COPY manifests ./manifests
COPY cases ./cases
COPY expected ./expected
COPY environments ./environments
COPY fixtures ./fixtures
COPY runs ./runs
COPY coverage.json LICENSE README.md dataset_card.md GOVERNANCE.md ./

# The CLI writes per-attempt traces under <package>/reports/dev/private (never into --out).
# Writable by any uid, because the Python wrapper runs the container as the calling user.
# Those traces stay inside the container and are discarded with it (--rm).
RUN mkdir -p reports && chmod 1777 reports

USER node
WORKDIR /work

ENTRYPOINT ["node", "/opt/konttabench/bin/konttabench.mjs"]
