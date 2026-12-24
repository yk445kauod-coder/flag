import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import { MicOrb } from "@/components/duet/mic-orb";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => cleanup());
afterAll(() => GlobalRegistrator.unregister());

const wrapper = (view: ReturnType<typeof render>) =>
  view.container.querySelector("[data-state]") as HTMLElement;

test("it is the flag mark on its plate, at the footprint it was given", () => {
  const view = render(<MicOrb size={40} still />);
  const face = wrapper(view);
  expect(face.style.width).toBe("40px");
  expect(face.style.height).toBe("40px");
  expect(face.getAttribute("data-colour")).toBe("ocean");
  const mark = face.querySelector("svg");
  expect(mark?.getAttribute("aria-label")).toBe("flag");
  // The brand's own plate is the orange token, not a colour of its own.
  expect(face.querySelector("rect")?.getAttribute("fill")).toBe(
    "var(--flag-orange, #ff5a1f)",
  );
});

test("it is hidden from assistive tech: it is a face, not a control", () => {
  const view = render(<MicOrb size={24} still />);
  expect(wrapper(view).getAttribute("aria-hidden")).toBe("true");
});

test("working puts a ring round the plate, and still does not", () => {
  const working = render(<MicOrb size={32} state="thinking" />);
  expect(wrapper(working).querySelector("[data-ring]")).toBeTruthy();
  cleanup();
  const still = render(<MicOrb size={32} state="thinking" still />);
  expect(wrapper(still).querySelector("[data-ring]")).toBeNull();
});

test("finished lands a check over the mark", () => {
  const view = render(<MicOrb size={32} state="finished" />);
  const face = wrapper(view);
  expect(face.getAttribute("data-state")).toBe("finished");
  const check = face.querySelector("path[d^='m5 12.5']");
  expect(check).toBeTruthy();
});

test("another Bot's colour tints the plate, and the brand's own stays orange", () => {
  const other = render(<MicOrb size={32} colour="graphite" still />);
  expect(wrapper(other).querySelector("rect")?.getAttribute("fill")).toBe(
    "#3b3a38",
  );
  cleanup();
  const own = render(<MicOrb size={32} colour="ocean" still />);
  expect(wrapper(own).querySelector("rect")?.getAttribute("fill")).toBe(
    "var(--flag-orange, #ff5a1f)",
  );
});
