import { feedOf } from "@/lib/site/feed";
import { originOf } from "@/lib/site/origin";
import { site } from "@/lib/site/source";

// Written once, at build, from the history the build exported.
export const dynamic = "force-static";

export async function GET() {
  return new Response(await feedOf(site(), originOf()), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
