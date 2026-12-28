import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { BackgroundWorkSection } from "@/components/settings/background-work";
import { settleReactWork } from "./settle-react-work";

/**
 * The one switch over everything that runs without a message. It lives in Settings, and what it
 * sends is a single boolean — the server decides what that holds.
 */

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

const writes: { request: string; body: unknown }[] = [];
function serving(paused: boolean) {
  writes.length = 0;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      writes.push({
        request: `${method} ${String(input)}`,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
      });
      return Response.json({ background: { paused: !paused } });
    }
    return Response.json({ background: { paused } });
  }) as unknown as typeof fetch;
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BackgroundWorkSection />
    </QueryClientProvider>,
  );
}

test("shows background work running, and pauses it when the switch is pressed", async () => {
  serving(false);
  const view = mount();
  const toggle = await view.findByRole("switch", {
    name: "Pause background work",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(await view.findByText("Running in the background")).toBeTruthy();

  toggle.click();
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toEqual({
    request: "PUT /api/proactive/background",
    body: { paused: true },
  });
});

test("shows a paused install, and resumes it when the switch is pressed again", async () => {
  serving(true);
  const view = mount();
  const toggle = await view.findByRole("switch", {
    name: "Pause background work",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(await view.findByText("Paused")).toBeTruthy();

  toggle.click();
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toEqual({
    request: "PUT /api/proactive/background",
    body: { paused: false },
  });
});
