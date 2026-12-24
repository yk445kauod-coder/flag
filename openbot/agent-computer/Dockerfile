# The Bot's computer installs only the Playwright browser it launches.
#
# The image tag and Playwright dependency must be pinned to the same exact version. Bump both or
# neither.
FROM node:24.18.1-bookworm-slim AS node-toolchain
FROM oven/bun:1.4.3@sha256:ec06c3b6cea04192ae6770c434f668ca41d343ad19fa6472216c7b48be39c598 AS bun-toolchain

FROM ubuntu:24.04

# The Bun image digest pins the amd64/arm64 release bytes, including if its tag changes.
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

# A desktop someone can watch and drive, not only a browser window: a window manager, a terminal, a
# file manager, and VNC behind noVNC. The Bot's own tools reach this same display, because DISPLAY is
# passed through to its shell, so what the Bot opens shows up where a person can see it.
RUN apt-get update && apt-get install -y --no-install-recommends \
      icewm xterm pcmanfm x11vnc novnc websockify xdotool scrot python3 \
      dbus-x11 x11-utils fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

COPY agent-computer/desktop/desktop.sh /usr/local/share/yono-desktop/desktop.sh
COPY agent-computer/desktop/yono-browser /usr/local/bin/yono-browser
COPY agent-computer/desktop/yono-browser.desktop /usr/share/applications/yono-browser.desktop
RUN chmod +x /usr/local/share/yono-desktop/desktop.sh /usr/local/bin/yono-browser

WORKDIR /app
# The lockfile as well as the manifest: `--frozen-lockfile` with no lockfile present resolves afresh
# and exits 0, so the file has to be here for the flag to mean anything.
COPY agent-computer/package.json agent-computer/bun.lock ./
RUN bun install --frozen-lockfile

COPY agent-computer/src ./src
# index.ts imports ../../shared/file-download at runtime (the other shared imports are type-only and
# erased), so the one file it needs goes where that path resolves from /app/src.
COPY shared/file-download.ts /shared/file-download.ts

# Durable working directory. Bot-produced files that must survive replacement live here.
RUN mkdir -p /workspace
ENV WORKSPACE_DIR=/workspace

ENV PORT=4100
EXPOSE 4100
# noVNC: the desktop, for whoever is watching this computer.
EXPOSE 6080
# Readiness is exposed through Docker health so the supervisor need not know the network route.
HEALTHCHECK --interval=2s --timeout=3s --start-period=2s --retries=30 \
  CMD bun -e "const r = await fetch('http://localhost:4100/health'); process.exit(r.ok ? 0 : 1)"

# The desktop starts beside the app and re-execs nothing: bun stays PID 1 so signals still reach it.
CMD ["sh", "-c", "sh /usr/local/share/yono-desktop/desktop.sh & exec bun src/index.ts"]
