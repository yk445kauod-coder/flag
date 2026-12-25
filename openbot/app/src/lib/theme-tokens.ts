/**
 * OpenDuet's colour tokens as data, for what cannot read the stylesheet: the interface a Bot writes
 * runs in a sandboxed frame with no access to `styles.css`, so the prompt that tells it how to look
 * (`lib/copilot/generative-ui.ts`) is built from these.
 *
 * The values are the stylesheet's own. `tests/visual-system.test.ts` reads `src/styles.css` and
 * fails when any value here differs from the `--duet-<name>` it stands for, so the two cannot drift.
 */
export type ThemeTokens = {
  surface: string;
  card: string;
  bubble: string;
  tile: string;
  ink: string;
  "ink-2": string;
  "ink-3": string;
  hair: string;
  accent: string;
  "accent-soft": string;
  "on-accent": string;
  "status-done": string;
  "status-needs": string;
  "status-working": string;
  "status-problem": string;
  black: string;
  "on-black": string;
};

export const LIGHT_TOKENS: ThemeTokens = {
  surface: "#f4f0e7",
  card: "#fcfaf5",
  bubble: "#ece5d6",
  tile: "#e9e2d3",
  ink: "#14110e",
  "ink-2": "#57514a",
  "ink-3": "#655d54",
  hair: "rgb(20 17 14 / 11%)",
  accent: "#ab380a",
  "accent-soft": "#f6e3d6",
  "on-accent": "#fff7ee",
  "status-done": "#1b6b3d",
  "status-needs": "#8a4f0d",
  "status-working": "#2b5fa8",
  "status-problem": "#b3261e",
  black: "#0a0c0b",
  "on-black": "#f3efe4",
};

export const DARK_TOKENS: ThemeTokens = {
  surface: "#12100e",
  card: "#1b1815",
  bubble: "#241f1a",
  tile: "#241f1a",
  ink: "#f5efe4",
  "ink-2": "#b4aa9b",
  "ink-3": "#9c9284",
  hair: "rgb(255 255 255 / 12%)",
  accent: "#ff8a5b",
  "accent-soft": "#3a2118",
  "on-accent": "#241005",
  "status-done": "#4ade80",
  "status-needs": "#fbbf24",
  "status-working": "#7aa2ff",
  "status-problem": "#f87171",
  black: "#f5efe4",
  "on-black": "#12100e",
};

/** The type scale in px (parity-spec 2.3), the sizes the app's `type-*` utilities draw at 16px. */
export const TYPE_SCALE = {
  display: { size: 24, line: 28, weight: 600 },
  nav: { size: 18, line: 22, weight: 500 },
  body: { size: 17, line: 23, weight: 400 },
  sub: { size: 15, line: 20, weight: 400 },
  caption: { size: 13, line: 16, weight: 400 },
} as const;

/** The radii (parity-spec 2.4), in px. Pills, chips and buttons are fully round. */
export const RADII = { bubble: 20, card: 20, field: 22, tile: 10 } as const;

/** The declarations for one theme, as `--duet-<name>: <value>;` lines. */
export function tokenDeclarations(tokens: ThemeTokens): string {
  return Object.entries(tokens)
    .map(([name, value]) => `--duet-${name}: ${value};`)
    .join(" ");
}
