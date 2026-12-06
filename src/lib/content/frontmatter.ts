// The content schema (ARCHITECTURE.md §14.2): what a dot's frontmatter may
// say, checked at HEAD. History depends only on `parse`, the edges and
// `status` (VERSION_CONTROL.md §18), so this can change in either
// direction, with the dots at HEAD migrated in the same commit. The edge
// shapes must stay as VERSION_CONTROL.md §5 defines them.
import { z } from "zod";
import { ID, norm } from "@/lib/history/text";

const WEB = /^https?$/u;

const id = z.string().regex(ID); // the id pattern (VERSION_CONTROL.md §5)
const date = z.iso.date(); // "YYYY-MM-DD"; a string under YAML 1.2 core
// Not empty, nor only whitespace as VERSION_CONTROL.md §5 lists it.
const text = z
  .string()
  .refine((value) => norm(value) !== "", { params: { says: "is blank" } });
const confidence = z.number().int().min(0).max(100).optional();
const quote = z.string().min(1);
const edge = z.union([
  id,
  z.strictObject({
    id,
    quote: z.union([quote, z.array(quote).min(1)]).optional(),
  }),
]);

const base = {
  title: text,
  born: date,
  continues: z.array(edge).optional(),
  assumes: z.array(edge).optional(),
};

export const frontmatter = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("thought"),
    confidence,
    status: z.enum(["held", "abandoned"]).default("held"),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("question"),
    status: z.enum(["open", "resolved", "abandoned"]).default("open"),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("note"),
    confidence,
    status: z.enum(["held", "abandoned"]).default("held"),
    // A link on the page, so only to the web: `javascript:` would run code.
    source: z.strictObject({
      title: text,
      url: z.url({ protocol: WEB }).optional(),
    }),
  }),
]);

export type Frontmatter = z.output<typeof frontmatter>;
