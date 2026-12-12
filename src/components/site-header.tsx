import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The mark and what sits beside it. The front page centres it over a line of
 * what the site is; every other page keeps it small in the corner, with a way
 * back on the other side (ARCHITECTURE.md §13.7).
 */
export function SiteHeader({
  aside,
  tagline,
}: {
  aside?: ReactNode;
  tagline?: string;
}) {
  const mark = (
    <Link className="mark" href="/">
      [ dot ]
    </Link>
  );
  return (
    <header className={tagline === undefined ? "masthead" : "masthead front"}>
      {tagline === undefined ? mark : <h1 className="mark-line">{mark}</h1>}
      {tagline === undefined ? null : <p className="tag">{tagline}</p>}
      {aside ? <div className="aside label">{aside}</div> : null}
    </header>
  );
}
