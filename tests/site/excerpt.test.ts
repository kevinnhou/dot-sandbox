// A long diff shows the change and a little around it (ARCHITECTURE.md §13.3).
import { expect, test } from "bun:test";
import { excerpt } from "@/lib/site/excerpt";

const words = (count: number, word: string) =>
  Array.from({ length: count }, () => `${word} `).join("");

test("keeps a short body whole, and cuts the long unchanged stretches around a change", () => {
  const short = [
    { op: "same", text: "a b c " },
    { op: "ins", text: "d " },
  ] as const;
  expect(excerpt([...short])).toEqual([...short]);
  const [start, change, middle, other, end] = excerpt([
    { op: "same", text: words(40, "s") },
    { op: "ins", text: "new " },
    { op: "same", text: words(40, "m") },
    { op: "del", text: "old " },
    { op: "same", text: words(40, "e") },
  ]);
  // The start keeps its last words, the end its first, the middle both.
  expect(start?.text).toBe(`…${words(12, "s")}`);
  expect(change?.text).toBe("new ");
  expect(middle?.text).toBe(`${words(12, "m")}…${words(12, "m")}`);
  expect(other?.op).toBe("del");
  expect(end?.text).toBe(`${words(12, "e")}…`);
});
