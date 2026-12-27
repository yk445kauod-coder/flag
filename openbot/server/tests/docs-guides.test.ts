import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../src/app";
import { loadConfig } from "../src/config";
import { testEnvironment } from "./support/environment";

/**
 * The guides the setup checklist links to.
 *
 * The checklist builds `/docs/...` URLs (`server/src/openduet/setup.ts`), and a deployment has to
 * answer them itself: the reader is often on a machine with no route to the internet, and an address
 * belonging to somebody else is not the guide this build was tested with. The image fills
 * `app/dist/docs` from the repository's `docs/` tree; this fake root is that directory's stand-in.
 *
 * Markdown is asserted on its content type as well as its bytes. A static handler guesses
 * `application/octet-stream` for `.md`, which turns "read the guide" into a download prompt.
 */

const root = mkdtempSync(path.join(tmpdir(), "flag-docs-"));
mkdirSync(path.join(root, "docs", "plugins"), { recursive: true });
writeFileSync(path.join(root, "docs", "README.md"), "# Flag\n\nRead me.\n");
writeFileSync(path.join(root, "docs", "plugins", "google-workspace.md"), "# Gmail\n");
writeFileSync(path.join(root, "index.html"), "<html><body>app</body></html>");

const app = createApp(loadConfig(testEnvironment({ APP_DIST_DIR: root })));

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the guides served beside the app", () => {
  test("a guide is markdown at ?raw, and the text that was written", async () => {
    const response = await app.request("/docs/README.md?raw");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toBe("# Flag\n\nRead me.\n");
  });

  test("a guide in a subdirectory is served the same way", async () => {
    const response = await app.request("/docs/plugins/google-workspace.md?raw");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("# Gmail\n");
  });

  test("a guide that is not there is a 404, not the app's HTML", async () => {
    const response = await app.request("/docs/nothing-here.md?raw");
    expect(response.status).toBe(404);
  });

  /*
   * Percent-encoded, because an encoded separator is the shape that survives the router: a literal
   * `..` segment is normalised away before any handler sees it, and lands on the app shell.
   */
  test("a path that climbs out of docs is refused", async () => {
    for (const attempt of [
      "/docs/%2E%2E%2Findex.html?raw",
      "/docs/plugins/%2E%2E%2F%2E%2E%2Findex.html?raw",
    ]) {
      const response = await app.request(attempt);
      expect(response.status).toBe(404);
    }
  });

  test("a guide's address in a browser is the app, so its page can draw it", async () => {
    const response = await app.request("/docs/README.md", {
      headers: { accept: "text/html" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(await response.text()).toContain("app");
  });

  test("an app route still gets the app", async () => {
    const response = await app.request("/tasks");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("app");
  });
});
