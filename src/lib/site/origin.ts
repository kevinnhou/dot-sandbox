// The address the site is served from, for the places an address has to be
// whole: a feed item is read away from the site. `DOT_SITE_URL` says it; on
// Vercel the production address does; and a machine with neither is local.
const TRAILING_SLASHES = /\/+$/u;

export function originOf(
  env: Readonly<Record<string, string | undefined>> = process.env
): string {
  const given = env.DOT_SITE_URL;
  if (given) {
    return given.replace(TRAILING_SLASHES, "");
  }
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}
