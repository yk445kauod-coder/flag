import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchScreen } from "@/components/shell/search-screen";

/*
 * The search screen, rendered against a stubbed answer.
 *
 * What is being checked is the part a unit test of the store cannot see: that a person's typing
 * reaches the endpoint as a query, that the matches are drawn under the conversation they came from,
 * and that an answer of nothing is drawn as an answer rather than as an empty screen.
 */

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

/** The endpoint's answer, and every query string it was asked for. */
function stubSearch(answer: (query: string) => unknown): string[] {
  const asked: string[] = [];
  global.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://x");
    if (url.pathname !== "/api/search") {
      return new Response("{}", { status: 200 });
    }
    asked.push(url.searchParams.get("q") ?? "");
    return new Response(
      JSON.stringify({ search: answer(asked.at(-1) ?? "") }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  }) as unknown as typeof fetch;
  return asked;
}

function renderSearch() {
  const rootRoute = createRootRoute({ component: Outlet });
  const authedRoute = createRoute({
    id: "/_authed",
    getParentRoute: () => rootRoute,
    component: Outlet,
  });
  const appRoute = createRoute({
    id: "/_authed/_app",
    getParentRoute: () => authedRoute,
    component: Outlet,
  });
  const channelRoute = createRoute({
    path: "/channels/$channelId",
    getParentRoute: () => appRoute,
    component: () => <p>a conversation</p>,
  });
  const searchRoute = createRoute({
    path: "/search",
    getParentRoute: () => appRoute,
    component: SearchScreen,
  });
  const tree = rootRoute.addChildren([
    authedRoute.addChildren([
      appRoute.addChildren([channelRoute, searchRoute]),
    ]),
  ]);
  const router = createRouter({
    routeTree: tree,
    history: createMemoryHistory({ initialEntries: ["/search"] }),
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

const result = (query: string, matches: unknown[]) => ({
  query,
  matches,
  considered: 1,
  read: 1,
  truncated: false,
});

test("the matches are drawn under the conversation they came from", async () => {
  stubSearch((query) =>
    result(query, [
      {
        channelId: "lease",
        channelName: "Lease",
        threadId: "thread-lease",
        messageId: "m1",
        role: "assistant",
        snippet: "The lease renews on 1 March.",
      },
      {
        channelId: "lease",
        channelName: "Lease",
        threadId: "thread-lease",
        messageId: "m2",
        role: "user",
        snippet: "When does the lease renew?",
      },
    ]),
  );
  const view = renderSearch();

  await userEvent.type(
    await view.findByLabelText("Search your conversations"),
    "renew",
  );

  expect(await view.findByText("The lease renews on 1 March.")).toBeTruthy();
  expect(view.getByText("When does the lease renew?")).toBeTruthy();
  // One heading for the conversation, not one per match, and each row says who said it.
  expect(view.getAllByText("Lease")).toHaveLength(1);
  expect(view.getByText("You")).toBeTruthy();
  expect(view.getByText("Bot")).toBeTruthy();
});

test("nothing said is answered as an answer, naming the words and the count", async () => {
  const asked = stubSearch((query) => result(query, []));
  const view = renderSearch();

  await userEvent.type(
    await view.findByLabelText("Search your conversations"),
    "renewal",
  );

  expect(
    await view.findByText(
      'Nothing said "renewal" in the 1 conversation searched.',
    ),
  ).toBeTruthy();
  expect(asked).toEqual(["renewal"]);
});

test("an account with no conversations is told so, not told to try again", async () => {
  stubSearch((query) => ({
    ...result(query, []),
    considered: 0,
    read: 0,
  }));
  const view = renderSearch();

  await userEvent.type(
    await view.findByLabelText("Search your conversations"),
    "renewal",
  );

  expect(
    await view.findByText(
      "There is nothing to search yet. Start a conversation and its words will be here.",
    ),
  ).toBeTruthy();
});

test("a conversation that could not be read is not reported as a miss", async () => {
  stubSearch((query) => ({ ...result(query, []), read: 0 }));
  const view = renderSearch();

  await userEvent.type(
    await view.findByLabelText("Search your conversations"),
    "renewal",
  );

  expect(
    await view.findByText(
      "No conversation could be read just now. Try again in a moment.",
    ),
  ).toBeTruthy();
});

test("one letter asks the server nothing", async () => {
  const asked = stubSearch((query) => result(query, []));
  const view = renderSearch();

  await userEvent.type(
    await view.findByLabelText("Search your conversations"),
    "r",
  );

  expect(
    await view.findByText("Keep going — 2 characters at least."),
  ).toBeTruthy();
  expect(asked).toEqual([]);
});
