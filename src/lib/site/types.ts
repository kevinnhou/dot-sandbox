// The media type a bundle's file is served with, from its name. Only what a
// dot is likely to hold is listed; anything else is served as plain bytes,
// which a browser downloads rather than guesses at (`nosniff`).
const TYPES: Record<string, string> = {
  avif: "image/avif",
  csv: "text/csv; charset=utf-8",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  json: "application/json",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  ogg: "audio/ogg",
  pdf: "application/pdf",
  png: "image/png",
  svg: "image/svg+xml",
  txt: "text/plain; charset=utf-8",
  wav: "audio/wav",
  webm: "video/webm",
  webp: "image/webp",
};

export function mimeOf(path: string): string {
  const dot = path.lastIndexOf(".");
  const extension = dot === -1 ? "" : path.slice(dot + 1).toLowerCase();
  return Object.hasOwn(TYPES, extension)
    ? (TYPES[extension] as string)
    : "application/octet-stream";
}
