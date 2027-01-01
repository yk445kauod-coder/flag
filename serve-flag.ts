/**
 * Serves the built Flag app (openbot/app/dist) on :12000 and proxies /api to the server on :12002,
 * including WebSocket upgrades. Vite's dev server requests hundreds of modules one by one, which is
 * unusably slow through the sandbox's public proxy; the built bundle is a handful of files.
 */
import { appendFileSync } from "node:fs";

const DIST = `${import.meta.dir}/openbot/app/dist`;
/**
 * Where a page that failed on someone else's phone leaves what it saw. A blank screen cannot be
 * copied out of a screenshot, and the browser that showed it is not this machine.
 */
const REPORT_LOG = "/tmp/flag-client-report.log";

async function recordReport(request: Request): Promise<Response> {
  const body = (await request.text()).slice(0, 1500).replace(/\s+/g, " ");
  const line = `${new Date().toISOString()} ${request.headers.get("user-agent") ?? "no-ua"} :: ${body}\n`;
  try {
    appendFileSync(REPORT_LOG, line);
  } catch {}
  return new Response(null, { status: 204 });
}
const BOOT_DIAGNOSTICS = `<script>
(() => {
  const report = (text) => {
    try {
      fetch("/__report", { method: "POST", body: text, keepalive: true });
    } catch {}
  };
  const show = (text) => {
    report(text);
    const box = document.createElement("div");
    box.id = "flag-boot-diagnostic";
    box.style.cssText = "position:fixed;inset:auto 0 0 0;z-index:99999;padding:16px 20px;background:#1c1c1f;color:#fff;font:14px/1.5 ui-sans-serif,system-ui,sans-serif;border-top:1px solid #444";
    box.textContent = text;
    document.body.appendChild(box);
  };
  addEventListener("error", (event) => {
    const target = event.target;
    const where = target && target.src ? " (failed to load " + target.src + ")" : "";
    show("Flag hit an error while starting: " + (event.message || "unknown error") + where);
  }, true);
  addEventListener("unhandledrejection", (event) => {
    show("Flag hit an error while starting: " + String(event.reason));
  });
  setTimeout(() => {
    const root = document.getElementById("root");
    if (root && !root.hasChildNodes()) {
      show("Flag loaded but nothing rendered. This usually means a request to the server failed — check " +
        location.origin + "/api/me in another tab.");
    }
  }, 12000);
  // Whether it rendered or not, say what this browser is: a phone that shows nothing still reports.
  setTimeout(() => {
    const root = document.getElementById("root");
    report("state: children=" + (root ? root.childElementCount : -1) +
      " boot=" + (document.getElementById("flag-boot") ? "yes" : "no") +
      " viewport=" + innerWidth + "x" + innerHeight +
      " dark=" + document.documentElement.classList.contains("dark"));
  }, 5000);
})();
</script>`;
/*
 * Keyed by modification time, not cached once. A rebuild replaces the hashed bundle name inside
 * index.html, and an index held from before the rebuild points at a file that no longer exists: the
 * page then dies on a 404 for its own script, which reads as a broken site rather than a stale cache.
 */
let indexCache: { html: string; modified: number } | null = null;

/** The built index.html, with the boot diagnostics above so a blank page explains itself. */
async function indexHtml(): Promise<string> {
  const file = Bun.file(`${DIST}/index.html`);
  const modified = file.lastModified;
  if (indexCache === null || indexCache.modified !== modified) {
    const html = await file.text();
    indexCache = { html: html.replace("</body>", `${BOOT_DIAGNOSTICS}\n  </body>`), modified };
  }
  return indexCache.html;
}
const API = "http://127.0.0.1:12002";
const WS_API = "ws://127.0.0.1:12002";
/** The computer's desktop (noVNC), published on loopback by docker-compose. */
const DESKTOP = "http://127.0.0.1:6080";
const WS_DESKTOP = "ws://127.0.0.1:6080";
/**
 * Both public ports serve the app. The sandbox exposes two, and the one that answered nothing read
 * as a black page rather than as the wrong door, so neither is left empty. The server itself moves
 * to 12002 to leave 12001 free.
 */
const PORTS = [12000, 12001];
/** The origin the server knows itself by; a public page's origin is swapped for this one. */
const INTERNAL_ORIGIN = "http://127.0.0.1:12000";

/** The public page's origin, when the request came from this proxy's own host. */
function ownPageOrigin(req: Request, url: URL): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  try {
    return new URL(origin).host === url.host ? origin : null;
  } catch {
    return null;
  }
}

type Data = { target: string; headers: Record<string, string>; socket?: WebSocket };

const serve = (port: number) =>
  Bun.serve<Data, never>({
    port,
    hostname: "::",
    idleTimeout: 120,
    async fetch(req, srv) {
      const url = new URL(req.url);

      if (url.pathname === "/__report" && req.method === "POST") return recordReport(req);

      if (url.pathname === "/vnc") {
        return Response.redirect(`${url.origin}/vnc/vnc.html?autoconnect=1&resize=scale&path=vnc/websockify`, 302);
      }

      const upstreamBase = url.pathname.startsWith("/api/")
        ? { http: API, ws: WS_API, host: "127.0.0.1:12002", strip: 0 }
        : url.pathname.startsWith("/vnc/")
          ? { http: DESKTOP, ws: WS_DESKTOP, host: "127.0.0.1:6080", strip: "/vnc".length }
          : null;

      if (upstreamBase) {
        const rest = url.pathname.slice(upstreamBase.strip) + url.search;
        if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
          const headers: Record<string, string> = {};
          for (const name of ["cookie", "origin", "authorization"]) {
            const value = req.headers.get(name);
            if (value) headers[name] = value;
          }
          if (ownPageOrigin(req, url)) headers.origin = INTERNAL_ORIGIN;
          const target = upstreamBase.ws + rest;
          if (srv.upgrade(req, { data: { target, headers } })) return;
          return new Response("WebSocket upgrade failed", { status: 400 });
        }
        const target = upstreamBase.http + rest;
        const headers = new Headers(req.headers);
        headers.set("host", upstreamBase.host);
        headers.delete("accept-encoding");
        /*
         * The browser names the proxy's public host; the server trusts only the addresses it was
         * configured with, and refuses a public one beside single-user mode. A page on this proxy is
         * this deployment's, so it is handed the server's own origin; anything else is left alone and
         * still refused there.
         */
        if (ownPageOrigin(req, url)) headers.set("origin", INTERNAL_ORIGIN);
        let upstream: Response;
        try {
          upstream = await fetch(target, {
            method: req.method,
            headers,
            body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
            redirect: "manual",
            signal: AbortSignal.timeout(60_000),
          });
        } catch (error) {
          return new Response(
            JSON.stringify({ error: "server-unreachable", detail: String(error) }),
            { status: 502, headers: { "content-type": "application/json" } },
          );
        }
        const out = new Headers(upstream.headers);
        out.delete("content-encoding");
        out.delete("content-length");
        return new Response(upstream.body, { status: upstream.status, headers: out });
      }

      const path = url.pathname === "/" ? "/index.html" : url.pathname;
      const isIndex = path === "/index.html";
      if (isIndex) {
        return new Response(await indexHtml(), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        });
      }
      const file = Bun.file(DIST + path);
      if (!(await file.exists())) {
        if (path.includes(".")) return new Response("Not found", { status: 404 });
        return new Response(await indexHtml(), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        });
      }
      return new Response(file, {
        headers: {
          "cache-control": path.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-store",
        },
      });
    },
    websocket: {
      open(ws) {
        const target = new WebSocket(ws.data.target, { headers: ws.data.headers } as never);
        target.binaryType = "arraybuffer";
        target.onmessage = (event) => ws.send(event.data as string | ArrayBuffer);
        target.onclose = () => ws.close();
        target.onerror = () => ws.close();
        ws.data.socket = target;
      },
      message(ws, message) {
        ws.data.socket?.send(message as string);
      },
      close(ws) {
        ws.data.socket?.close();
      },
    },
  });

for (const port of PORTS) serve(port);
console.log(
  `Flag app on ${PORTS.map((port) => `http://0.0.0.0:${port}`).join(" and ")} (dist: ${DIST}, api: ${API})`,
);
