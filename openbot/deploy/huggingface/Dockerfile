# flag for Hugging Face Spaces.
#
# The repository's own Dockerfile, rebuilt for a runtime that starts the container as user ID 1000
# and never as root. What that costs, and why each piece is missing:
#
#   s6          needs root to drop each service to a different user. Replaced by one shell that
#               starts three processes as the same uid and exits when one of them does.
#   postgres    a Space's disk is erased on restart. `DATABASE_URL` points at Neon.
#   sudo        a Bot may install packages in the s6 image because it runs as its own user there.
#               Here root is one CVE away from the database credentials in this process's environment.
#   the desktop no X server survives without root-owned sockets; the browser window is still there.
#
# Everything else — the app build, the Bun tree, Playwright's Chromium — is the same as the parent
# image, and the versions below must stay matched to it.

FROM node:24.18.1-bookworm-slim AS node-toolchain
FROM oven/bun:1.4.3@sha256:ec06c3b6cea04192ae6770c434f668ca41d343ad19fa6472216c7b48be39c598 AS bun-toolchain

FROM ubuntu:24.04 AS base

ARG PLAYWRIGHT_VERSION=1.62.1
ENV BUN_INSTALL=/usr/local
ENV PATH="/usr/local/bin:${PATH}"
ENV DEBIAN_FRONTEND=noninteractive
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=node-toolchain /usr/local /usr/local
COPY --from=bun-toolchain /usr/local/bin/bun /usr/local/bin/bun
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl unzip xz-utils \
  && ln -s bun /usr/local/bin/bunx \
  && bunx --bun "playwright@${PLAYWRIGHT_VERSION}" install --with-deps chromium \
  && rm -rf /root/.cache /tmp/* /var/lib/apt/lists/*


FROM base AS deps

WORKDIR /src

COPY package.json bun.lock ./
COPY tsconfig.base.json bunfig.toml ./
COPY app/package.json app/package.json
COPY server/package.json server/package.json
COPY worker/package.json worker/package.json
COPY shared/package.json shared/package.json
COPY toolkit/package.json toolkit/package.json
RUN bun install --frozen-lockfile

COPY agent-computer/package.json agent-computer/package.json
COPY agent-computer/bun.lock agent-computer/bun.lock
RUN cd agent-computer && bun install --frozen-lockfile

RUN mkdir -p /prod && cp package.json bun.lock /prod/ \
  && cd /prod && mkdir -p app server worker shared toolkit \
  && cp /src/app/package.json app/package.json \
  && cp /src/server/package.json server/package.json \
  && cp /src/worker/package.json worker/package.json \
  && cp /src/shared/package.json shared/package.json \
  && cp /src/toolkit/package.json toolkit/package.json \
  && bun install --frozen-lockfile --production


FROM deps AS app-build

COPY app app
COPY scripts scripts
COPY shared shared
COPY toolkit toolkit
COPY server server
COPY examples examples
RUN bun run --cwd app build


FROM base AS runtime

WORKDIR /app

COPY --from=deps /prod/node_modules node_modules
COPY --from=deps /prod/server/node_modules server/node_modules
COPY --from=deps /prod/toolkit/node_modules toolkit/node_modules
COPY --from=deps /src/package.json package.json
COPY --from=deps /src/bun.lock bun.lock
COPY --from=deps /src/agent-computer/node_modules agent-computer/node_modules

COPY server server
COPY shared shared
COPY toolkit toolkit
COPY examples examples
COPY agent-computer/src agent-computer/src
COPY agent-computer/package.json agent-computer/package.json
COPY scripts/composio-smoke.ts scripts/composio-smoke.ts

COPY --from=app-build /src/app/dist app/dist
ENV APP_DIST_DIR=/app/app/dist

COPY docker/shim/gemini-shim.ts shim/gemini-shim.ts
COPY --chmod=0755 docker/huggingface-entrypoint.sh /entrypoint.sh

ENV NODE_ENV=production
ENV PORT=7860
ENV OPENBOT_HOST=0.0.0.0
ENV AGENT_COMPUTER_URL=http://127.0.0.1:4100
ENV WORKSPACE_DIR=/workspace
ENV PROFILES_DIR=/profiles

# 1000 is the user Hugging Face runs the container as. Everything the app writes has to belong to it
# before it starts, because nothing inside the container can chown anything afterwards.
RUN mkdir -p /workspace /profiles \
  && chown -R 1000:1000 /workspace /profiles /app \
  && chmod 0755 /entrypoint.sh

USER 1000
EXPOSE 7860
ENTRYPOINT ["/entrypoint.sh"]
