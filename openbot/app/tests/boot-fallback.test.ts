import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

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
    expect(watchdog).toContain("setTimeout");
    expect(watchdog).toContain("could not start");
  });
});
