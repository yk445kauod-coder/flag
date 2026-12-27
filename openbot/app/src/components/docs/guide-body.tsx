import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { Streamdown } from "streamdown";
import { FlagWordmark } from "@/components/brand/flag-mark";
import { MakerLine } from "@/components/brand/maker";
import { Button } from "@/components/ui/button";

/**
 * A guide's links are documents, not citations.
 *
 * The transcript's renderer turns a relative link into a "document chip" with an icon and a type,
 * which is right for a citation a Bot wrote and wrong here: `[Google Drive](google-drive.md)` came
 * out as a chip reading "[blocked]". Guides get a plain link, underlined, which is also what makes
 * the link between two guides in the same tree look like a link.
 */
const guideComponents = {
  a: ({ href, children, ...rest }: ComponentProps<"a">) => (
    <a
      {...rest}
      className="text-primary underline underline-offset-2"
      href={href}
    >
      {children}
    </a>
  ),
};

/**
 * The guides this build ships, read inside this build.
 *
 * The setup checklist, the plugin pages and the routines catalogue all link to `/docs/...`. Those
 * links used to be GitHub addresses, which meant a person configuring an install on a machine with
 * no route to the internet was sent somewhere they could not go, and a reader on any machine was
 * reading a document about a different version of the software. The image carries `docs/` itself
 * now, and `GET /docs/<path>?raw` answers the markdown (`server/src/app.ts`).
 *
 * Drawn outside the authenticated shell on purpose: the first screen of setup links here, before
 * there is an account to be inside of.
 */

/**
 * A guide's links between guides, made absolute before the renderer sees them.
 *
 * Guides cite each other by file name — `[Google Drive](google-drive.md)` — which is what a reader
 * of the repository wants and what resolves on a hosting site. This renderer refuses a link it
 * cannot resolve to a path, and shows the refusal to the reader as "[blocked]", so the link is
 * rewritten here against the guide's own directory: `/docs/plugins/google-drive.md`.
 */
export function resolveGuideLinks(markdown: string, path: string): string {
  const directory = path.split("/").slice(0, -1);
  return markdown.replace(
    /\]\((?![a-z][a-z0-9+.-]*:|#|\/)([^)\s]+)\)/gi,
    (_match, target: string) => {
      const parts = [...directory, ...target.split("/")];
      const resolved: string[] = [];
      for (const part of parts) {
        if (part === "." || part === "") continue;
        if (part === "..") resolved.pop();
        else resolved.push(part);
      }
      return `](/docs/${resolved.join("/")})`;
    },
  );
}

async function fetchGuide(path: string): Promise<string> {
  const response = await fetch(`/docs/${path}?raw`);
  if (!response.ok) {
    throw new Error(
      response.status === 404 ? "missing" : `unreadable-${response.status}`,
    );
  }
  return response.text();
}

export function GuideBody({ path }: { path: string }) {
  const asked = path.trim();
  const guide = useQuery({
    queryKey: ["docs", asked],
    queryFn: async () => resolveGuideLinks(await fetchGuide(asked), asked),
    enabled: asked.length > 0,
    retry: false,
  });

  const missing = asked.length === 0 || guide.error?.message === "missing";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto w-full max-w-3xl px-6 py-12 sm:py-16">
        <header className="mb-10 flex items-center justify-between gap-4">
          <FlagWordmark size={24} />
          <Button
            render={<Link to="/" />}
            size="sm"
            variant="ghost"
          >
            Back to Flag
          </Button>
        </header>

        {guide.isPending ? (
          <p className="text-muted-foreground" role="status">
            Loading the guide…
          </p>
        ) : null}

        {guide.isError || asked.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6">
            <h1 className="font-heading text-xl">That guide isn’t here</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {missing
                ? `This build has no guide at “${path}”. The index is at the address below.`
                : "The guide could not be read from this deployment. Try again, or open the index."}
            </p>
            <p className="mt-4 text-sm">
              <a className="text-primary underline" href="/docs/README.md">
                All guides
              </a>
            </p>
          </div>
        ) : null}

        {guide.data ? (
          <article className="max-w-none text-[0.9375rem] leading-relaxed">
            <Streamdown components={guideComponents}>
              {guide.data}
            </Streamdown>
          </article>
        ) : null}

        <footer className="mt-16 border-t border-border pt-6">
          <MakerLine />
        </footer>
      </div>
    </div>
  );
}
