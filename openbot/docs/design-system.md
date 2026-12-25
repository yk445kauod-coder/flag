# The flag design system

The brand is one mark, one orange, warm paper, and two typefaces. Everything else in the interface
is spacing and restraint. This file is the contract; `app/src/styles.css` is the implementation.

## The mark

The supplied avatar: an orange plate, a cream flag, a near-black staff and arrow. The app carries it
as `app/public/favicon.svg` and draws it inline as `components/brand/flag-mark.tsx`; the two hold the
same four paths; the inline one takes its plate colour from `--flag-orange`, so a deployment's
orange is the one on screen.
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
| `--flag-ink` | `#14110E` | The ink a screen is actually set in |
| `--flag-ink-2` | `#57514A` | Secondary text |
| `--flag-ink-3` | `#655D54` | Hints, captions, placeholders |
| `--flag-ember` | `#AB380A` | Orange as text: links, the current tab's label, focus rings on paper |

`--flag-ember` exists because `#FF5A1F` as text is 2.9:1 on paper. The plate stays the brand orange;
anything set *in* orange uses the ember.

## The floor: 4.5:1, in both themes

Every ink clears 4.5:1 against every ground it is set on (`--duet-surface`, `--duet-card`,
`--duet-tile`) in light and dark, and each status word clears it on its own soft fill.
`app/tests/visual-system.test.ts` reads this stylesheet and fails on any pair that does not, so a
colour cannot be lightened for taste. Two values were darkened to reach it: the tertiary grey
(`#6F675D` → `#655D54`) and the ember (`#B83C0B` → `#AB380A`).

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
- The product is `flag`. Nothing else is named anywhere in the interface but its maker.

## The maker line

`Egytronic` makes flag and appears exactly one way: `by Egytronic`, in
`components/brand/maker.tsx` (`MakerLine`), mono, uppercase, `0.6875rem`, tracked `0.14em`, in
`--muted-foreground`. Three placements and no others:

| Where | Why there |
| --- | --- |
| Under the sign-in form | The screen that signs the whole product |
| Under the name in the menu sheet | The one place a person looks for "what is this" |
| Settings → About, with the product name | Where a version or a support address would live |

It never sits beside the mark as a second logo, never takes the display face, and never appears in
a chat, a task, an email a Bot writes or a component a Bot generates. A deployment that shows
another company's product name in these three places is a different product, not a theme.

## The empty screen

Two components carry a screen with nothing in it, and they are the only two:

- `components/brand/empty-state.tsx` — the mark, what will land here, how to make it land, and
  whatever can be pressed instead of waiting. Tasks, Make and every list use it.
- `components/brand/first-day.tsx` — the time of day in the display face, one line, and (where the
  caller can send) three starters. Chat draws it on the first day, and a conversation that opens
  with no message draws it in place of a blank transcript.

An empty screen is a sentence, not a form. It never shows a spinner where a sentence would do.

## Where the tokens live

`app/src/styles.css` defines the flag palette and maps it onto the component tokens (`--duet-*`,
shadcn's `--background`/`--primary`/…). A tenant package may override the shadcn subset through
`theme.css`; nothing may introduce a colour outside this table.
