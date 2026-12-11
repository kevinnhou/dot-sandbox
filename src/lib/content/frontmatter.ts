// The content schema (ARCHITECTURE.md §14.2): what a dot's frontmatter may
// say, checked at HEAD. History depends only on `parse`, the edges and
// `status` (VERSION_CONTROL.md §18), so this can change in either
// direction, with the dots at HEAD migrated in the same commit. The edge
// shapes must stay as VERSION_CONTROL.md §5 defines them.
import { z } from "zod";
import { ID } from "@/lib/history/text";

const WEB = /^https?$/u;
// A letter, number, punctuation mark or symbol: something to see.
const MARK = /[\p{L}\p{N}\p{P}\p{S}]/u;
// What is drawn as nothing, or breaks a line: control characters, line and
// paragraph separators and what Unicode says to leave undrawn. Text a page
// shows and an address it links to are judged by this one set.
const UNSEEN = /[\p{Cc}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
// Of those, what emoji and some scripts are spelt with, which text may hold.
const SPELLING =
  /[\p{Join_Control}\p{Variation_Selector}\p{Emoji_Component}]/gu;

const SPACE = /\s/u;

const seen = (value: string) =>
  [...value].some((c) => MARK.test(c) && !UNSEEN.test(c));
const hides = (value: string) => UNSEEN.test(value.replace(SPELLING, ""));
const id = z.string().regex(ID); // the id pattern (VERSION_CONTROL.md §5)
const date = z.iso.date(); // "YYYY-MM-DD"; a string under YAML 1.2 core
// Text a page shows: one line with something in it to see.
const text = z
  .string()
  .refine(seen, {
    abort: true,
    params: { says: "is blank" },
  })
  .refine((value) => !hides(value), {
    params: { says: "has a line break or a character that does not show" },
  });
// A link on the page, so only to the web: `javascript:` would run code. It is
// looked at as written first, because `z.url` trims a value and drops its
// tabs and line breaks before it judges it, while the page links to the text.
const address = z
  .string()
  .refine((value) => !(SPACE.test(value) || UNSEEN.test(value)), {
    abort: true,
    params: { says: "has a space or a character that does not show" },
  })
  .pipe(z.url({ protocol: WEB }));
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
  // The name of the investigation this dot starts (§4.2): any one line.
  investigates: text.optional(),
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
    source: z.strictObject({ title: text, url: address.optional() }),
  }),
]);

export type Frontmatter = z.output<typeof frontmatter>;
