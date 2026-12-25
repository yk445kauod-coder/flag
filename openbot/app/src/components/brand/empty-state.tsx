import type { ReactNode } from "react";
import { FlagMark } from "./flag-mark";

/**
 * What a screen shows before it holds anything: the mark, one line saying what will land here, a
 * second saying how to make it land, and whatever the person can press instead of waiting.
 *
 * Centred and narrow on purpose. An empty tab is the one screen with nothing to read, so the mark
 * carries it and the line under it is a sentence, not a form.
 */
export function EmptyState({
  title,
  children,
  actions,
  mark = 44,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  /** The mark's plate size. Smaller where the empty state sits inside a card. */
  mark?: number;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <FlagMark size={mark} className="opacity-90" />
      <p className="font-display text-[1.625rem] leading-8 text-duet-ink">
        {title}
      </p>
      {children ? (
        <p className="type-sub max-w-[30ch] text-pretty text-duet-ink-2">
          {children}
        </p>
      ) : null}
      {actions ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
