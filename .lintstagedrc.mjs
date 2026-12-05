// Files under dots/ are the author's writing. No tool rewrites them as a side
// effect of committing (VERSION_CONTROL.md P5), so every task here skips them.
import { relative, sep } from "node:path";

const root = import.meta.dirname;
const isDot = (file) => relative(root, file).split(sep)[0] === "dots";
const quote = (file) => JSON.stringify(file);

const run = (command) => (files) => {
  const kept = files.filter((file) => !isDot(file));
  return kept.length > 0 ? `${command} ${kept.map(quote).join(" ")}` : [];
};

export default {
  "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,json,jsonc,css,scss,less,vue,svelte,astro,html,md,mdx,yaml,yml,graphql,gql}":
    run("bun run fix --"),
};
