import Link from "next/link";
import type { Ref } from "@/lib/site/dot-page";

/**
 * A dot another is related to: its title, linked. A dot taken off the site
 * has no page, so its id is shown as plain text (ARCHITECTURE.md §2.7).
 */
export function RefLink({ to }: { to: Ref }) {
  return to.title === null ? (
    <span className="label text-mid">{to.id}</span>
  ) : (
    <Link
      className="decoration-line hover:decoration-ink underline underline-offset-4"
      href={`/${to.id}`}
    >
      {to.title}
    </Link>
  );
}
