import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

/** An address that is not a dot or a page: in the site's own look, and light. */
export default function NotFound() {
  return (
    <main className="page">
      <SiteHeader />
      <p className="label-caps text-mid mt-10">404</p>
      <h1 className="mt-3 text-[38px] leading-[1.1] max-sm:text-[30px]">
        There is nothing here
      </h1>
      <p className="text-mid mt-6">
        No dot has this address.{" "}
        <Link className="decoration-line underline underline-offset-4" href="/">
          Go to the start
        </Link>
        .
      </p>
    </main>
  );
}
