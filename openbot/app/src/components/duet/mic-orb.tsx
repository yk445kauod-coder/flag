import { useReducedMotion } from "motion/react";
import { FlagMark } from "@/components/brand/flag-mark";
import { cn } from "@/lib/utils";
import { FINISH_S, type OrbColour } from "./mic-orb-draw";

/**
 * What the presence is doing: resting, listening to you type, working, or landing a finished thing.
 * `finished` is a moment rather than a state: something the person allowed is done, and the mark
 * plays a check once, over whatever it was doing, which carries on under it. Hold it for
 * `FINISH_MS`, then pass the state it was in before.
 */
export type MicOrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "done"
  | "finished";

/** How long a finish plays: the check and the ring coming off it. */
export const FINISH_MS = FINISH_S * 1000;

/**
 * A Bot's face: the flag mark on its plate.
 *
 * It was a canvas-drawn orb — a blue sphere with headphones — which was another product's face on
 * this one's screens, in thirty-seven places. The mark is the whole identity, so the face is the
 * mark: it breathes while idle, a ring comes off the plate while it listens or works, and a check
 * lands on it when a finished thing is acknowledged.
 *
 * `colour` still picks a plate for the other Bots in a roster (`AbstractAvatar` hands each one its
 * own), because two portraits in a list have to be told apart. The deployment's own Bot — `ocean`,
 * which is what every call site that does not pass a colour gets — is always the brand's orange.
 *
 * With reduced motion, or `still`, it is the mark and nothing else: no ring, no check, no breath.
 * `still` is for a portrait among portraits, cheap enough to repeat down a list.
 */
export function MicOrb({
  className,
  colour = "ocean",
  keystrokes: _keystrokes,
  size,
  state = "idle",
  still = false,
}: {
  className?: string;
  colour?: OrbColour;
  /** Kept for the call sites that light the grilles as somebody types; the mark does not. */
  keystrokes?: number;
  size: number;
  state?: MicOrbState;
  still?: boolean;
}) {
  const reduced = (useReducedMotion() ?? false) || still;
  const working = state === "listening" || state === "thinking";
  const finishing = state === "finished" && !reduced;
  const plate =
    colour === "ocean"
      ? "var(--flag-orange, #ff5a1f)"
      : (BOT_PLATES[colour] ?? "var(--flag-orange, #ff5a1f)");

  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none relative inline-block shrink-0",
        className,
      )}
      data-colour={colour}
      data-state={state}
      style={{ width: size, height: size }}
    >
      {working && !reduced ? (
        <span
          data-ring
          className="absolute inset-0 rounded-[22%] ring-2 ring-[var(--duet-accent)] motion-safe:animate-[flag-ping_1.6s_cubic-bezier(0.23,1,0.32,1)_infinite]"
        />
      ) : null}
      <span
        className={cn(
          "absolute inset-0 block",
          !reduced &&
            state === "idle" &&
            "motion-safe:animate-[flag-breathe_5.5s_ease-in-out_infinite]",
          !reduced &&
            state === "thinking" &&
            "motion-safe:animate-[flag-tilt_2.4s_ease-in-out_infinite]",
        )}
      >
        <FlagMark size={size} plate={plate} />
      </span>
      {finishing ? (
        <span className="absolute inset-0 grid place-items-center motion-safe:animate-[flag-check_900ms_cubic-bezier(0.23,1,0.32,1)_forwards]">
          <svg
            viewBox="0 0 24 24"
            width={size * 0.5}
            height={size * 0.5}
            aria-hidden
          >
            <path
              d="m5 12.5 4.5 4.5L19 7.5"
              fill="none"
              stroke="var(--flag-cream, #f3efe4)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : null}
    </span>
  );
}

/**
 * The other Bots' plates. Warm, desaturated and close in value to the brand orange, so a roster
 * reads as one family rather than a box of crayons, and each is dark enough for the cream flag to
 * sit on it at the same contrast the orange does.
 */
const BOT_PLATES: Partial<Record<OrbColour, string>> = {
  ember: "#ab380a",
  lime: "#4f7042",
  graphite: "#3b3a38",
};
