import { describe, expect, test } from "bun:test";
import {
  messageId,
  messageRole,
  messageText,
  oneLine,
  snippetAround,
} from "../src/search/message-text";

describe("message text", () => {
  test("reads a plain string body", () => {
    expect(messageText({ role: "user", content: "Renew the lease" })).toBe(
      "Renew the lease",
    );
  });

  test("joins the text parts and ignores the rest", () => {
    expect(
      messageText({
        content: [
          { type: "text", text: "Renew" },
          { type: "image", url: "https://example.test/a.png" },
          { type: "text", text: "the lease" },
        ],
      }),
    ).toBe("Renew the lease");
  });

  test("a message with no words is empty rather than an object's string", () => {
    expect(messageText({ content: [{ type: "image" }] })).toBe("");
    expect(messageText({})).toBe("");
    expect(messageText(null)).toBe("");
    expect(messageText("Renew")).toBe("");
  });

  test("role and id are read only when they are strings", () => {
    expect(messageRole({ role: "assistant" })).toBe("assistant");
    expect(messageRole({ role: 7 })).toBeNull();
    expect(messageId({ id: "m1" })).toBe("m1");
    expect(messageId({})).toBeNull();
  });
});

describe("snippets", () => {
  test("collapses whitespace so a markdown reply reads as one line", () => {
    expect(oneLine("Line one\n\n  Line   two ")).toBe("Line one Line two");
  });

  test("opens the window before the match and marks both cuts", () => {
    const text = `${"a ".repeat(80)}renewal${" b".repeat(80)}`;
    const snippet = snippetAround(text, "renewal", 20);
    expect(snippet).toContain("renewal");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
  });

  test("matches regardless of case and keeps the original words", () => {
    expect(snippetAround("The RENEWAL is due", "renewal")).toBe(
      "The RENEWAL is due",
    );
  });

  test("a short text that does not match is returned whole", () => {
    expect(snippetAround("Nothing here", "renewal")).toBe("Nothing here");
  });

  test("a long text that does not match is cut from the start", () => {
    const snippet = snippetAround("x".repeat(500), "renewal", 20);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.length).toBe(41);
  });
});
