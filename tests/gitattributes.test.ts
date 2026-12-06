// P4 (VERSION_CONTROL.md §4.2): under dots/, this project's `.gitattributes`
// stores dot text and text assets with LF line endings and every other file
// byte for byte, whatever the author's own Git settings.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRepo, PROJECT } from "./helpers/repo";

/** A file that is not text but has no NUL byte, so Git could take it for text. */
const BINARY = "%PDF-1.7\r\n%\xe2\xe3\r\nstream\r\n";

test.each(["true", "false"])(
  "dots/ stores text with LF line endings and every other file as it is, with autocrlf %s",
  (autocrlf) => {
    using repo = createRepo();
    repo.write(".gitattributes", readFileSync(join(PROJECT, ".gitattributes")));
    repo.git(["config", "core.autocrlf", autocrlf]);
    const files = {
      "dots/a.mdx": "---\r\ntitle: A\r\n---\r\nText\r\n",
      "dots/b/index.mdx": "---\r\ntitle: B\r\n---\r\nText\r\n",
      "dots/b/paper.pdf": BINARY,
      "dots/b/sketch.svg": "<svg>\r\n</svg>\r\n",
    };
    for (const [path, content] of Object.entries(files)) {
      repo.write(path, Buffer.from(content, "latin1"));
    }
    repo.commit("chore: add files\n");
    const stored = (path: string) =>
      repo.gitBytes(["cat-file", "blob", `HEAD:${path}`]).toString("latin1");
    expect(stored("dots/a.mdx")).toBe("---\ntitle: A\n---\nText\n");
    expect(stored("dots/b/index.mdx")).toBe("---\ntitle: B\n---\nText\n");
    expect(stored("dots/b/sketch.svg")).toBe("<svg>\n</svg>\n");
    expect(stored("dots/b/paper.pdf")).toBe(BINARY);
  }
);
