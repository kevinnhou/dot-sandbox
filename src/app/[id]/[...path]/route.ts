import { site } from "@/lib/site/source";
import { mimeOf } from "@/lib/site/types";

// A file in a dot's bundle, served at `/<id>/<path>` (ARCHITECTURE.md §13.1).
// Only the files the build exported have an address; any other is a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await site().assets()).map(({ id, path }) => ({
    id,
    path: path.split("/"),
  }));
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[id]/[...path]">
) {
  const { id, path } = await params;
  const file = path.join("/");
  const bytes = await site().file(id, file);
  if (!bytes) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": mimeOf(file),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
