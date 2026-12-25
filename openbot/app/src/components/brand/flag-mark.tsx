/**
 * The mark: an orange plate, a cream flag, a near-black staff and arrow. The same four paths as
 * `public/favicon.svg`, which carries the supplied avatar for the tab; the colours here are read
 * from the theme tokens so the plate turns up the orange the deployment is actually set to.
 *
 * Inline rather than an `<img>`, because the app draws it at the size of a favicon in the rail and
 * at 72px on the first screen of onboarding, and an image tag would need the file twice.
 */
export function FlagMark({
  size = 28,
  className,
  plate = "var(--flag-orange, #ff5a1f)",
}: {
  size?: number;
  className?: string;
  /** The plate behind the flag. The brand's own is the orange; other Bots' faces tint it. */
  plate?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="flag"
      className={className}
    >
      <rect width="64" height="64" rx="14" fill={plate} />
      <path
        d="M17 12.5v39"
        fill="none"
        stroke="var(--flag-black, #0a0c0b)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M22 15.5h29l-8.2 10.25L51 36H22z"
        fill="var(--flag-cream, #f3efe4)"
      />
      <path
        d="m29.5 23.5 6.2 4.25-6.2 4.25"
        fill="none"
        stroke="var(--flag-black, #0a0c0b)"
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

/** The mark and the word, the way the rail and the sign-in page head a screen. */
export function FlagWordmark({
  size = 28,
  className,
  wordClassName,
}: {
  size?: number;
  className?: string;
  wordClassName?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <FlagMark size={size} />
      <span
        className={`font-display text-[1.35em] leading-none tracking-tight ${wordClassName ?? ""}`}
      >
        flag
      </span>
    </span>
  );
}
