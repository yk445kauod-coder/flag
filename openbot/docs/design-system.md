# The flag design system

The brand is one mark, one orange, warm paper, and two typefaces. Everything else in the interface
is spacing and restraint. This file is the contract; `app/src/styles.css` is the implementation.

## The mark

`assets/brand/flag-mark.svg` — an orange plate, a cream flag, a near-black staff and arrow.
Never redrawn, never re-coloured, never stretched.

| Use | Size |
| --- | --- |
| Rail, header, avatars | 24–32 px |
| Onboarding hero | 72 px |
| App icon / favicon | 64 px |
| Social banner | 1280 × 640 |

In the app it is drawn by `components/brand/flag-mark.tsx` (`FlagMark`, `FlagWordmark`), which reads
the colours from the theme tokens so a deployment's orange is the one on the plate. A Bot's face is
the mark (`components/duet/mic-orb.tsx`); the other Bots in a roster get a tinted plate from the same
family, so a list reads as one brand rather than a box of crayons.

## Colour

One accent. There is no second brand colour, no gradient, no glass.

| Token | Value | Used for |
| --- | --- | --- |
| `--flag-orange` | `#FF5A1F` | The mark's plate, the one primary action per screen, focus rings, the current tab |
| `--flag-cream` | `#F3EFE4` | Page paper |
| `--flag-paper-2` | `#EBE5D7` | A card or an illustration frame lifted off the paper |
| `--flag-card` | `#FBF8F0` | Inputs, sheets, anything that must read as a surface |
| `--flag-black` | `#0A0C0B` | Ink: body text, the staff of the mark, the primary button |
| `--flag-ink-2` | `#4A4741` | Secondary text |
| `--flag-ink-3` | `#7A756B` | Hints, captions, placeholders |

Rules that follow from "one accent":

- Orange is a signal, not decoration. If two things on a screen are orange, one of them is wrong.
- Danger is `--destructive`, and it is not orange — a destructive action must never read as the
  brand's call to action.
- Charts use ink at four steps of opacity plus the single orange. No rainbow palettes.
- Borders are `#0A0C0B` at 12% (`--border`), not grey-blue. Shadows are warm, never neutral black.

## Type

| Role | Face | Where |
| --- | --- | --- |
| Display | Instrument Serif | Page titles, onboarding headings, the wordmark |
| Body | Inter | Everything you read |
| Data | JetBrains Mono | Counts, timestamps, IDs, keyboard hints, the step counter |

- Display is 400 weight only, `-0.01em` tracking, line height `1.04` at display sizes. It is set
  large and used sparingly — one display line per screen.
- Body is 400/500; 600 is for a row title, never for a paragraph.
- Mono is uppercase with `0.08em` tracking when it labels something (`STEP 2 OF 6`), and plain
  otherwise.

## Shape and space

- Radius: `--radius: 0.75rem`. Cards `1rem`, sheets `1.25rem`, pills fully round, the mark's plate
  22%.
- Space is a 4px scale; screens breathe at 24–32px padding, never below 16.
- Hairline borders, no heavy outlines. Depth comes from paper vs card, not from shadow.
- Every control in the shell is a 44px target (`duet-touch`).

## Motion

- 150ms for state changes, 250ms for entrances, `cubic-bezier(0.23, 1, 0.32, 1)`.
- The presence breathes at rest (`flag-breathe`), rings while it works (`flag-ping`), leans while
  thinking (`flag-tilt`), lands a check when done (`flag-check`).
- `prefers-reduced-motion` removes all four, and the mark is then simply the mark.

## Voice

- Second person, present tense, no exclamation marks.
- Name the thing and the outcome: "Deploy it for your organization", not "Enterprise-grade
  solutions".
- The product is `flag`. Nothing else is named anywhere in the interface.

## Where the tokens live

`app/src/styles.css` defines the flag palette and maps it onto the component tokens (`--duet-*`,
shadcn's `--background`/`--primary`/…). A tenant package may override the shadcn subset through
`theme.css`; nothing may introduce a colour outside this table.
