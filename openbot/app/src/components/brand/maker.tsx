import { cn } from "@/lib/utils";

/** Who makes flag. The one name that sits beside the product's own, and only ever as this line. */
export const MAKER = "Egytronic";

/**
 * "by Egytronic", in the data face and quiet: a maker's line signs a product, it does not compete
 * with it. Drawn on the sign-in screen, under the menu's title and at the foot of Settings.
 */
export function MakerLine({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground",
        className,
      )}
    >
      by {MAKER}
    </p>
  );
}
