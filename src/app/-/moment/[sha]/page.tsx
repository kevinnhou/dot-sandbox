import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MomentView } from "@/components/moment-pages";
import { momentPageOf } from "@/lib/site/moment-pages";
import { site } from "@/lib/site/source";

// Every moment is prerendered from what the build exported; an address that
// is not one is a 404 without any code running (ARCHITECTURE.md §14.1).
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await site().history()).moments.map(({ sha }) => ({ sha }));
}

async function load(sha: string) {
  const moment = await momentPageOf(site(), sha);
  if (!moment) {
    notFound();
  }
  return moment;
}

export async function generateMetadata({
  params,
}: PageProps<"/-/moment/[sha]">): Promise<Metadata> {
  const moment = await load((await params).sha);
  return { title: moment.reason ?? `${moment.day}` };
}

export default async function MomentPage({
  params,
}: PageProps<"/-/moment/[sha]">) {
  return <MomentView moment={await load((await params).sha)} />;
}
