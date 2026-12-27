import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { GuideBody, resolveGuideLinks } from "@/components/docs/guide-body";

/**
 * The guide page, read from the deployment that serves it.
 *
 * The address matters as much as the words: the page asks for `/docs/<path>?raw`, which is the one
 * answer the server gives as markdown (`server/tests/docs-guides.test.ts` holds that half). Asking
 * for the page's own address instead would fetch this HTML back and draw it inside itself.
 */

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());
const originalFetch = global.fetch;
afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
});

function page(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const rootRoute = createRootRoute({
    component: () => <GuideBody path={path} />,
  });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/docs/x.md"] }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("a guide is drawn where it is asked for, and its heading is readable", async () => {
  const asked: string[] = [];
  global.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      asked.push(String(input));
      return new Response("# Gmail and Google Calendar\n\nThe connector.\n", {
        headers: { "content-type": "text/markdown; charset=utf-8" },
      });
    },
    { preconnect: originalFetch.preconnect },
  );

  const view = page("plugins/google-workspace.md");
  await view.findByText("Gmail and Google Calendar", { exact: false });
  expect(asked).toEqual(["/docs/plugins/google-workspace.md?raw"]);
  expect(view.queryByText("Loading the guide…")).toBeNull();
});

test("a guide this build does not have says so, and names the index", async () => {
  global.fetch = Object.assign(
    async () => new Response("not found", { status: 404 }),
    { preconnect: originalFetch.preconnect },
  );

  const view = page("nothing-here.md");
  await view.findByText("That guide isn’t here");
  expect(
    view.queryByText("This build has no guide at “nothing-here.md”", {
      exact: false,
    }),
  ).not.toBeNull();
  const index = view.getByText("All guides");
  expect(index.getAttribute("href")).toBe("/docs/README.md");
});

test("a guide's link to another guide is resolved against its own directory", () => {
  const written = [
    "[Google Drive](google-drive.md) and [up one](../configuration.md).",
    "[ours](/README.md), [external](https://example.com/x), [section](#troubleshooting).",
  ].join("\n");

  expect(resolveGuideLinks(written, "plugins/google-workspace.md")).toBe(
    [
      "[Google Drive](/docs/plugins/google-drive.md) and [up one](/docs/configuration.md).",
      "[ours](/README.md), [external](https://example.com/x), [section](#troubleshooting).",
    ].join("\n"),
  );
});
