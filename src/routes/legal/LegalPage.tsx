import { useEffect, useRef, type ReactNode } from "react";
import { Link, useNavigationType } from "react-router";
import { BrandMark } from "@/components/ui/brand-mark";

const projectContactEmail = "23-1-01457@vsu.edu.ph";

export function ProjectContactLink() {
  return <a href={`mailto:${projectContactEmail}`}>{projectContactEmail}</a>;
}

export function LegalPage({
  title,
  lastUpdated,
  children,
}: {
  title: string;
  lastUpdated: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const navigationType = useNavigationType();
  const updated = new Intl.DateTimeFormat("en-PH", {
    dateStyle: "long",
    timeZone: "Asia/Manila",
  }).format(new Date(lastUpdated));

  useEffect(() => {
    if (navigationType !== "PUSH") return;

    // Let the browser finish scrolling the previous page's focused link.
    const frame = window.requestAnimationFrame(() => {
      document.scrollingElement?.scrollTo({ top: 0, behavior: "instant" });
      heading.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [navigationType]);

  return (
    <div className="min-h-screen bg-background text-foreground [&_a]:rounded-sm [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-offset-4 [&_a]:focus-visible:outline-ring">
      <title>{`${title} | SAAIS`}</title>
      <header className="border-b border-border">
        <nav
          aria-label="SAAIS navigation"
          className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-8"
        >
          <Link to="/" aria-label="SAAIS home">
            <BrandMark />
          </Link>
          <Link
            to="/login"
            className="font-semibold text-primary underline underline-offset-4"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[72ch] px-4 pt-10 pb-16 sm:px-8 sm:pt-16">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-heading text-4xl font-bold sm:text-5xl"
        >
          {title}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Last updated <time dateTime={lastUpdated}>{updated}</time>
        </p>
        <p className="mt-6 rounded-md border border-notice-advisory-border bg-notice-advisory-bg px-4 py-3 text-sm text-notice-advisory">
          <strong>Draft for review.</strong> Approval from the project owner and
          the responsible privacy adviser is pending.
        </p>

        <div className="mt-8 space-y-7 text-base leading-7 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_a]:wrap-anywhere [&_h2]:font-heading [&_h2]:text-xl [&_h2]:font-bold [&_section]:space-y-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
      </main>
    </div>
  );
}
