import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DotView } from "@/components/dot-page";
import { headings } from "@/components/writing";
import { compile } from "@/lib/content/compile";
import { frontmatter } from "@/lib/content/frontmatter";
import { dotPageOf } from "@/lib/site/dot-page";
import { site } from "@/lib/site/source";
import { stageOf } from "@/lib/site/stage";
import { components } from "@/mdx/components";

// Every page is prerendered from what the build exported, so an address that
// is not a dot is a 404 without any code running (ARCHITECTURE.md §14.1).
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await site().ids()).map((id) => ({ id }));
}

/** The dot an address names, as the build checked it. */
async function load(id: string) {
  const entry = await site().entry(id);
  if (!entry) {
    notFound();
  }
  return entry;
}

export async function generateMetadata({
  params,
}: PageProps<"/[id]">): Promise<Metadata> {
  const { title } = frontmatter.parse(
    (await load((await params).id)).frontmatter
  );
  return { title };
}

export default async function DotPage({ params }: PageProps<"/[id]">) {
  const entry = await load((await params).id);
  const Content = await compile(entry.body, {
    bodyLine: entry.bodyLine,
    dots: await site().dots(),
    own: { bundle: entry.bundle, id: entry.id },
  });
  const dot = await dotPageOf(site(), entry.id);
  if (!dot) {
    notFound();
  }
  return (
    <DotView
      dot={dot}
      id={entry.id}
      stage={await stageOf(site(), entry.id, dot)}
    >
      <Content components={{ ...headings, ...components }} />
    </DotView>
  );
}
