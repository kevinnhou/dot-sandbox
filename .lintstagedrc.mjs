// Files under dots/ are the author's writing. No tool rewrites them as a side
// effect of committing (VERSION_CONTROL.md P5), so the pattern leaves out
// the top-level dots/ folder entirely: lint-staged then never stashes or
// restores a dot either, which would rewrite a partly staged one. A pattern
// with a slash matches whole paths, from the repository's root.
const EXTENSIONS =
  "{js,jsx,mjs,cjs,ts,tsx,mts,cts,json,jsonc,css,scss,less,vue,svelte,astro,html,md,mdx,yaml,yml,graphql,gql}";

export default {
  // lint-staged adds the staged paths as arguments, without a shell.
  [`{*,!(dots)/**/*}.${EXTENSIONS}`]: "ultracite fix",
};
