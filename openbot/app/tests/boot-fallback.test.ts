import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

describe("the boot fallback in index.html", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

  test("the root holds something to read before the bundle runs", () => {
    expect(html).toContain('<div id="root">');
    expect(html).toContain('id="flag-boot"');
  });

  test("the fallback is styled in both themes, so a failure is never a black page", () => {
    expect(html).toContain("#flag-boot {");
    expect(html).toContain(".dark #flag-boot");
  });

  test("the two newer APIs the bundle calls are filled in before it runs", () => {
    expect(html).toContain("Object.hasOwn");
    expect(html).toContain("String.prototype.replaceAll");
    expect(html.indexOf("Object.hasOwn")).toBeLessThan(
      html.indexOf('<script type="module"'),
    );
  });

  test("a watchdog and an error listener report the failure", () => {
    const inline = [
      ...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
    ].map((match) => match[1] ?? "");
    const watchdog = inline.find((code) => code.includes("flag-boot")) ?? "";
    expect(watchdog).toContain("addEventListener");
    expect(watchdog).toContain("unhandledrejection");
    expect(watchdog).toContain("could not start");
    // An empty root after mounting is React unmounting a tree that threw: caught by polling, not by
    // an error event.
    expect(watchdog).toContain("childElementCount");
    expect(watchdog).toContain("setInterval");
  });

  test("the report carries the screen and the browser, so a screenshot is enough", () => {
    expect(html).toContain("innerWidth");
    expect(html).toContain("navigator.userAgent");
    expect(html).toContain("#flag-error");
  });

  test("the inline scripts stay parseable on the browsers they serve", () => {
    const inline = [
      ...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
    ].map((match) => match[1] ?? "");
    for (const code of inline) {
      expect(code).not.toContain("?.");
      expect(code).not.toContain("??");
    }
  });
});

describe("the watchdog's behaviour", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script =
    [
      ...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((match) => match[1] ?? "")
      .find((code) => code.includes("flag-boot")) ?? "";

  /** Runs the watchdog against a page that has (or has not) been taken over by the app. */
  function run(options: { mounted: boolean }) {
    const boot = { textContent: "Flag" };
    let removed = false;
    const banner = {
      textContent: "",
      remove: () => {
        removed = true;
        banner.textContent = "";
      },
      addEventListener: () => {},
    };
    const timers: Array<() => void> = [];
    const listeners: Record<string, (event: unknown) => void> = {};
    const root = { childElementCount: 1 };
    runInNewContext(script, {
      window: {
        innerWidth: 390,
        innerHeight: 844,
        addEventListener: (name: string, handler: (event: unknown) => void) => {
          listeners[name] = handler;
        },
      },
      navigator: { userAgent: "TestPhone/1.0" },
      document: {
        getElementById: (id: string) => {
          if (id === "root") return root;
          if (id === "flag-boot") return options.mounted ? null : boot;
          return banner.textContent ? banner : null;
        },
        createElement: () => banner,
        body: { appendChild: () => {} },
      },
      setTimeout: (handler: () => void) => timers.push(handler),
      setInterval: (handler: () => void) => timers.push(handler),
      clearInterval: () => {},
    });
    const tick = () => timers.at(-1)?.();
    return {
      boot,
      banner,
      timers,
      listeners,
      root,
      tick,
      removed: () => removed,
    };
  }

  test("a module that never mounts is explained where it stood", () => {
    const page = run({ mounted: false });
    page.timers[0]?.();
    expect(page.boot.textContent).toContain("could not start");
  });

  test("an error over a mounted app is shown as a banner with the screen and browser", () => {
    const page = run({ mounted: true });
    page.listeners.error?.({ message: "Cannot read properties of undefined" });
    expect(page.banner.textContent).toContain("Cannot read properties of undefined");
    expect(page.banner.textContent).toContain("390×844");
    expect(page.banner.textContent).toContain("TestPhone/1.0");
  });

  test("a route chunk arriving late is not an alarm", () => {
    const page = run({ mounted: true });
    page.tick();
    page.root.childElementCount = 0;
    page.tick();
    expect(page.banner.textContent).toBe("");
    page.root.childElementCount = 1;
    page.tick();
    expect(page.banner.textContent).toBe("");
  });

  test("a root that stays empty after mounting is caught without any error event", () => {
    const page = run({ mounted: true });
    page.tick();
    page.root.childElementCount = 0;
    for (let sample = 0; sample < 6; sample += 1) page.tick();
    expect(page.banner.textContent).toContain("emptied itself");
  });

  test("the message goes away when the app comes back", () => {
    const page = run({ mounted: true });
    page.listeners.error?.({ message: "boom" });
    expect(page.banner.textContent).toContain("boom");
    page.root.childElementCount = 1;
    page.tick();
    expect(page.removed()).toBe(true);
  });
});
