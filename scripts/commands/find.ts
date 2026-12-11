// `bun dot find` (ARCHITECTURE.md §18.2): looks up a dot by what it says, to
// give a link or an id to paste. The full query language comes after the
// first release (§9).
import { find, linkTo } from "@/lib/authoring/find";
import { defineCommand, misuse, OK } from "../cli";

/** More than this many are counted but not listed. */
const LIMIT = 20;

export default defineCommand({
  name: "find",
  options: {},
  summary: "Look up a dot by its title or text, and print links to paste",
  usage: `Usage: bun dot find <word>…

Lists the dots at HEAD whose id, title or text hold every word, ignoring
case. Each is a Markdown link to paste into another dot, such as
\`[On attention](/on-attention)\`, and its id is the one \`--continues\`,
\`continues:\` and \`Dot:\` take. Dots whose id or title match come first; for
the others, a passage from the text shows why.`,
  async run(context, { positionals }) {
    if (positionals.length === 0) {
      throw misuse("Give a word to look for: bun dot find <word>");
    }
    const { extraction, history } = await context.check();
    const query = positionals.join(" ");
    const found = find(extraction, history.snapshot, query);
    if (found.length === 0) {
      console.log(`No dot has all of: ${query}`);
      return OK;
    }
    for (const match of found.slice(0, LIMIT)) {
      const note = [match.kind, ...(match.abandoned ? ["abandoned"] : [])];
      console.log(`${linkTo(match)}  (${note.join(", ")})`);
      if (match.snippet) {
        console.log(`    ${match.snippet}`);
      }
    }
    if (found.length > LIMIT) {
      console.log(
        `…and ${found.length - LIMIT} more. Add a word to narrow it.`
      );
    }
    return OK;
  },
});
