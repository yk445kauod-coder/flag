/**
 * A conversation before anything is said: the time of day in the display face, one line on what the
 * Bot is for, and — where the caller can send — three things a person can press instead of thinking
 * of a first sentence. A press sends that line, which is what typing it and pressing return does.
 *
 * Two callers. Chat draws it on the very first day, over the composer that will create the
 * conversation; a conversation that opens with no message draws it in place of a transcript that
 * would otherwise be blank, so an install that cannot answer yet still looks like a product.
 */
export function FirstDayHero({
  botName,
  onPick,
}: {
  botName: string;
  onPick?: (text: string) => void;
}) {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const starters = [
    "What's on my calendar today?",
    "Draft a reply to the last email",
    "Plan my week",
  ];
  return (
    <div className="flex w-full flex-col items-center gap-3 px-6 pt-[14vh] text-center">
      <p className="font-display text-[2.25rem] leading-[1.1] text-duet-ink">
        {greeting}
      </p>
      <p className="type-sub max-w-[38ch] text-balance text-duet-ink-2">
        {onPick
          ? `${botName} is here. Ask for something, or start with one of these.`
          : `${botName} is here. Ask for anything below.`}
      </p>
      {onPick ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {starters.map((text) => (
            <button
              className="type-sub rounded-full border border-duet-hair bg-duet-card px-3.5 py-2 text-duet-ink-2 transition-colors hover:text-duet-ink"
              key={text}
              onClick={() => onPick(text)}
              type="button"
            >
              {text}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
