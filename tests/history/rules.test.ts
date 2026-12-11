// The commit rules (VERSION_CONTROL.md §8.1–8.3): each accepts and rejects.
// A history is a list of commits, each with its message and whole tree;
// problems read as "<commit number> <rule> <problem>".
import { describe, expect, test } from "bun:test";
import { check } from "@/lib/history/check";
import { renderProblems } from "@/lib/history/problems";
import { isCalendarDate } from "@/lib/history/rules";
import type { File, Tree } from "../helpers/import";
import { appendHistory, importHistory } from "../helpers/import";
import { extractFrom } from "../helpers/oracle";
import { createRepo } from "../helpers/repo";

type Commit = [message: string, files: Tree];

const text = (title: string, extra = "", body = "Text.\n") =>
  `---\ntitle: ${title}\n${extra}---\n${body}`;

/** A dot B that assumes A, quoting it. */
const assumesA = (quote = "is *not*") =>
  text("B", `assumes:\n  - id: a\n    quote: "${quote}"\n`);

const A = text("A", "", "Attention   is *not*\nscarce.\n");
const START: Tree = { "README.md": "Hello\n", "dots/a.mdx": A };
const WITH_B: Tree = {
  ...START,
  "dots/x/b/index.mdx": assumesA(),
  "dots/x/b/p.png": "png",
};

const without = (tree: Tree, ...paths: string[]): Tree =>
  Object.fromEntries(Object.entries(tree).filter(([p]) => !paths.includes(p)));

const moved = (tree: Tree, from: string, to: string): Tree => ({
  ...without(tree, from),
  [to]: tree[from] as File,
});

const born = (id: string, files: Tree): Commit => [
  `dot: ${id}\n\nDot: ${id}\n`,
  files,
];

/** The first two commits of most histories: the start, then `a`. */
const FIRST: Commit[] = [
  ["chore: start\n", { "README.md": "Hello\n" }],
  born("a", START),
];

/** Each commit's problems, numbered from 0, oldest first. */
async function problemsIn(...commits: Commit[]): Promise<string[]> {
  using repo = importHistory(
    commits.map(([message, files]) => ({ files, message }))
  );
  const shas = repo.git(["rev-list", "--reverse", "HEAD"]).trim().split("\n");
  return check(await extractFrom(repo)).problems.map(
    (p) => `${shas.indexOf(p.commit)} ${p.rule} ${p.problem}`
  );
}

test("a history that keeps every rule has no problems", async () => {
  const revised = {
    ...WITH_B,
    "dots/a.mdx": text("A", "", "Attention is *not*  scarce, really.\n"),
  };
  expect(
    await problemsIn(
      ...FIRST,
      born("b", WITH_B),
      ["chore: move a\n", moved(WITH_B, "dots/a.mdx", "dots/y/a.mdx")],
      [
        "fix: site code\n",
        { ...moved(WITH_B, "dots/a.mdx", "dots/y/a.mdx"), "README.md": "Hi\n" },
      ],
      [
        "revise: A, really\n\nIt is.\n\nDot: a\n",
        {
          ...moved(revised, "dots/a.mdx", "dots/y/a.mdx"),
          "README.md": "Hi\n",
        },
      ],
      [
        "revisit: B still holds\n\nDot: b\nChecked: a\n",
        {
          ...moved(revised, "dots/a.mdx", "dots/y/a.mdx"),
          "README.md": "Hi\n",
        },
      ],
      [
        "revisit: B, later\n\nDot: b\nDefer: a 2028-02-29\n",
        {
          ...moved(revised, "dots/a.mdx", "dots/y/a.mdx"),
          "README.md": "Hi\n",
        },
      ]
    )
  ).toEqual([]);
});

describe("G1", () => {
  test("accepts a line of commits", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects a merge commit", async () => {
    using repo = createRepo();
    repo.write("README.md", "Hello\n");
    repo.commit("chore: start\n");
    repo.git(["switch", "--quiet", "-c", "side"]);
    repo.write("side.txt", "side\n");
    repo.commit("chore: on the side\n");
    repo.git(["switch", "--quiet", "main"]);
    repo.write("main.txt", "main\n");
    repo.commit("chore: on main\n");
    repo.git(["merge", "--quiet", "--no-ff", "--no-edit", "side"]);
    const { problems } = check(await extractFrom(repo));
    expect(problems.map((p) => [p.commit, p.rule])).toEqual([
      [repo.sha(), "G1"],
    ]);
  });
});

describe("G2", () => {
  test("accepts writing and maintenance", async () => {
    expect(
      await problemsIn(...FIRST, [
        "Update README.md\n",
        { ...START, "README.md": "Hi\n" },
      ])
    ).toEqual([]);
  });

  test("rejects a message that looks like writing but is not", async () => {
    expect(
      await problemsIn(...FIRST, [
        "Revise: A\n\nDot: a\n",
        { ...START, "README.md": "Hi\n" },
      ])
    ).toEqual([
      "2 G2 The message looks like a writing commit but is not one: the subject starts with `revise: ` exactly, in lowercase with one space, then the title.",
    ]);
  });
});

describe("G3", () => {
  test("accepts a well-formed tree", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects a commit whose tree is not well-formed, until it is", async () => {
    const stray = { ...START, "dots/notes.txt": "" };
    expect(
      await problemsIn(
        ...FIRST,
        ["chore: a stray file\n", stray],
        ["chore: still there\n", { ...stray, "README.md": "Hi\n" }],
        ["chore: gone\n", { ...START, "README.md": "Hi\n" }]
      )
    ).toEqual([
      "2 W3 `dots/notes.txt` is neither a dot nor inside a bundle.",
      "3 W3 `dots/notes.txt` is neither a dot nor inside a bundle.",
    ]);
  });
});

describe("G4", () => {
  test("accepts moving a dot or turning it into a bundle", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        ["chore: move a\n", moved(START, "dots/a.mdx", "dots/x/a.mdx")],
        [
          "revise: A with a picture\n\nIt helps.\n\nDot: a\n",
          {
            ...moved(START, "dots/a.mdx", "dots/x/a/index.mdx"),
            "dots/x/a/p.png": "png",
          },
        ]
      )
    ).toEqual([]);
  });

  test("rejects deleting or renaming a dot", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        ["chore: rename a\n", moved(START, "dots/a.mdx", "dots/c.mdx")],
        ["chore: delete it\n", without(START, "dots/a.mdx")]
      )
    ).toEqual([
      "2 G4 The dot `a`, at `dots/a.mdx`, is gone.",
      "2 G5 `c` appears outside a `dot:` commit.",
      "3 G4 The dot `c`, at `dots/c.mdx`, is gone.",
    ]);
  });
});

describe("G5", () => {
  test("accepts a dot in its dot commit", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects a dot that appears in any other commit", async () => {
    expect(
      await problemsIn(
        ["chore: two dots\n", { "dots/a.mdx": A, "dots/c.mdx": text("C") }],
        [
          "revise: A\n\nAnd D.\n\nDot: a\n",
          {
            "dots/a.mdx": text("A2"),
            "dots/c.mdx": text("C"),
            "dots/d.mdx": text("D"),
          },
        ]
      )
    ).toEqual([
      "0 G5 `a` and `c` appear outside a `dot:` commit.",
      "1 G5 `d` appears outside a `dot:` commit.",
      "1 R3 This commit changes `d` without naming it.",
    ]);
  });
});

describe("G6", () => {
  test("accepts a quote as written, with any whitespace, Markdown included", async () => {
    expect(await problemsIn(...FIRST, born("b", WITH_B))).toEqual([]);
  });

  test("rejects a new quote that is not in its target", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        born("b", { ...WITH_B, "dots/x/b/index.mdx": assumesA("is not") }),
        [
          "chore: requote\n",
          { ...WITH_B, "dots/x/b/index.mdx": assumesA("Attention is") },
        ]
      )
    ).toEqual(["2 G6 `b` quotes `a`, but its text does not contain “is not”."]);
  });

  test("accepts a quote whose whitespace differs from its target's", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        born("b", {
          ...WITH_B,
          "dots/x/b/index.mdx": assumesA("Attention \\t is\\n *not*"),
        })
      )
    ).toEqual([]);
  });

  test("rejects a new set of quotes that only joins the old ones", async () => {
    const quoting = (quote: string) =>
      text("B", `assumes:\n  - id: a\n    quote: ${quote}\n`);
    expect(
      await problemsIn(
        ...FIRST,
        born("b", {
          ...WITH_B,
          "dots/x/b/index.mdx": quoting('["Attention", "scarce."]'),
        }),
        [
          "chore: requote\n",
          { ...WITH_B, "dots/x/b/index.mdx": quoting('"Attention\\0scarce."') },
        ]
      )
    ).toEqual([
      "3 G6 `b` quotes `a`, but its text does not contain “Attention\0scarce.”.",
    ]);
  });

  test("checks a quote only when it is written", async () => {
    const changed = {
      ...WITH_B,
      "dots/a.mdx": text("A", "", "Attention is scarce.\n"),
    };
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        ["revise: A\n\nI changed my mind.\n\nDot: a\n", changed],
        [
          "chore: retitle b\n",
          {
            ...changed,
            "dots/x/b/index.mdx": assumesA().replace("title: B", "title: B2"),
          },
        ]
      )
    ).toEqual([]);
  });

  test("accepts rewrapping a quote, which keeps the edge it was", async () => {
    const changed = {
      ...WITH_B,
      "dots/a.mdx": text("A", "", "Attention is scarce.\n"),
    };
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        ["revise: A\n\nI changed my mind.\n\nDot: a\n", changed],
        [
          "chore: rewrap the quote in b\n",
          { ...changed, "dots/x/b/index.mdx": assumesA("is\\n  *not*") },
        ]
      )
    ).toEqual([]);
  });
});

describe("G7", () => {
  const written = (extra = "") => text("B", extra);
  const C = text("C");
  const start = {
    ...START,
    "dots/b.mdx": written("continues: [a]\n"),
    "dots/c.mdx": C,
  };
  const history: Commit[] = [
    ...FIRST,
    ["dot: B and C\n\nDot: b\nDot: c\n", start],
  ];
  test("accepts adding a link, quoting or unquoting one, and dropping `assumes`", async () => {
    const states = [
      "continues: [c, a]\nassumes: [a]\n",
      'continues:\n  - c\n  - id: a\n    quote: "scarce"\n',
      "continues: [a, c]\n",
    ];
    expect(
      await problemsIn(
        ...history,
        ...states.map((extra): Commit => {
          const files = { ...start, "dots/b.mdx": written(extra) };
          return ["revise: B\n\nMore.\n\nDot: b\n", files];
        })
      )
    ).toEqual([]);
  });

  test("rejects removing one in any commit, or turning it into `assumes`", async () => {
    expect(
      await problemsIn(
        ...history,
        [
          "revise: B\n\nOn its own.\n\nDot: b\n",
          { ...start, "dots/b.mdx": written() },
        ],
        ["chore: put it back\n", start],
        ["chore: tidy\n", { ...start, "dots/b.mdx": written("assumes: [a]\n") }]
      )
    ).toEqual([
      "3 G7 `b` no longer continues `a`, though both are still dots.",
      "5 G7 `b` no longer continues `a`, though both are still dots.",
    ]);
  });

  test("accepts dropping it when the continued dot is taken off the site", async () => {
    expect(
      await problemsIn(...history, [
        "chore: take a off the site\n",
        without({ ...start, "dots/b.mdx": written() }, "dots/a.mdx"),
      ])
    ).toEqual(["3 G4 The dot `a`, at `dots/a.mdx`, is gone."]);
  });

  test("is exempted by an override without a message, and by no other", async () => {
    const unlinked = { ...start, "dots/b.mdx": written() };
    const commits: Commit[] = [
      ...history,
      ["revise: B\n\nWrong link.\n\nDot: b\n", unlinked],
    ];
    using repo = importHistory(
      commits.map(([message, files]) => ({ files, message }))
    );
    const commit = repo.sha();
    const rules = async (override: object) => {
      const overrides = [{ commit, note: "A wrong link.", ...override }];
      const files = {
        ...unlinked,
        "vcs/overrides.json": JSON.stringify(overrides),
      };
      appendHistory(repo, [{ files, message: "chore: override\n" }]);
      return check(await extractFrom(repo)).problems.map((p) => p.rule);
    };
    expect(
      await rules({ message: "revise: B\n\nStill wrong.\n\nDot: b\n" })
    ).toEqual(["G7"]);
    expect(await rules({})).toEqual([]);
  });

  test("says nothing of edges it cannot read, which W6 reports", async () => {
    expect(
      await problemsIn(...history, [
        "chore: break b\n",
        { ...start, "dots/b.mdx": written("continues: a\n") },
      ])
    ).toEqual(["3 W6 In `dots/b.mdx`, `continues` is not a list."]);
  });
});

describe("E1", () => {
  test("accepts each dot named once", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects a dot named twice", async () => {
    expect(
      await problemsIn(["dot: A\n\nDot: a\nDot: a\n", { "dots/a.mdx": A }])
    ).toEqual(["0 E1 `Dot: a` appears more than once."]);
  });
});

describe("E2", () => {
  test("accepts a writing commit that changes only dots", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects a writing commit that changes anything else", async () => {
    expect(
      await problemsIn(
        ["chore: start\n", { "README.md": "Hello\n" }],
        born("a", { ...START, "README.md": "Hi\n" })
      )
    ).toEqual(["1 E2 A writing commit also changes files outside dots/."]);
  });
});

describe("D1", () => {
  test("accepts a new id that is in the tree", async () => {
    expect(await problemsIn(...FIRST)).toEqual([]);
  });

  test("rejects an id that existed before, or is not in the tree", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        ["chore: remove a\n", without(START, "dots/a.mdx")],
        born("a", START),
        born("c", START)
      )
    ).toEqual([
      "2 G4 The dot `a`, at `dots/a.mdx`, is gone.",
      "3 D1 `a` existed before this commit.",
      "4 D1 `c` is not a dot in this commit.",
      "4 D2 This commit names `c` but does not change it.",
    ]);
  });
});

describe("D2", () => {
  test("accepts several new dots, each named", async () => {
    expect(
      await problemsIn([
        "dot: A and C\n\nDot: a\nDot: c\n",
        { "dots/a.mdx": A, "dots/c.mdx": text("C") },
      ])
    ).toEqual([]);
  });

  test("rejects changing a dot it does not name, or naming one it does not change", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        [
          "dot: C\n\nDot: c\n",
          { ...START, "dots/a.mdx": text("A2"), "dots/c.mdx": text("C") },
        ],
        [
          "dot: D\n\nDot: d\nDot: a\n",
          {
            ...START,
            "dots/a.mdx": text("A2"),
            "dots/c.mdx": text("C"),
            "dots/d.mdx": text("D"),
          },
        ]
      )
    ).toEqual([
      "2 D2 This commit changes `a` without naming it.",
      "3 D1 `a` existed before this commit.",
      "3 D2 This commit names `a` but does not change it.",
    ]);
  });
});

describe("R1", () => {
  test("accepts revising a dot that exists", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revise: A\n\nBetter.\n\nDot: a\n",
        { ...START, "dots/a.mdx": text("A2") },
      ])
    ).toEqual([]);
  });

  test("rejects revising a dot that did not exist", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revise: C\n\nNew.\n\nDot: c\n",
        { ...START, "dots/c.mdx": text("C") },
      ])
    ).toEqual([
      "2 G5 `c` appears outside a `dot:` commit.",
      "2 R1 `c` is not a dot before this commit.",
    ]);
  });
});

describe("R2", () => {
  test("accepts any change of text, frontmatter or assets", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        [
          "revise: retire A\n\nNo longer held.\n\nDot: a\n",
          {
            ...WITH_B,
            "dots/a.mdx": A.replace("title: A", "title: A\nstatus: abandoned"),
          },
        ],
        [
          "revise: B's picture\n\nRedrawn.\n\nDot: b\n",
          {
            ...WITH_B,
            "dots/a.mdx": A.replace("title: A", "title: A\nstatus: abandoned"),
            "dots/x/b/p.png": "png2",
          },
        ]
      )
    ).toEqual([]);
  });

  test("rejects a revise that only moves a dot or changes its whitespace", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        [
          "revise: move A\n\nTidier.\n\nDot: a\n",
          moved(START, "dots/a.mdx", "dots/x/a.mdx"),
        ],
        [
          "revise: A\n\nTidier.\n\nDot: a\n",
          moved(
            {
              ...START,
              "dots/a.mdx": A.replaceAll("\n", "\r\n").replace("   ", " "),
            },
            "dots/a.mdx",
            "dots/x/a.mdx"
          ),
        ]
      )
    ).toEqual([
      "2 R2 `a`'s content is unchanged; it only moved.",
      "3 R2 `a`'s content is unchanged: only whitespace or line endings differ.",
    ]);
  });
});

describe("R3", () => {
  test("accepts a revise that changes exactly the dots it names", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revise: A\n\nBetter.\n\nDot: a\n",
        { ...START, "dots/a.mdx": text("A2") },
      ])
    ).toEqual([]);
  });

  test("rejects a revise that changes a dot it does not name", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revise: A\n\nBetter.\n\nDot: b\n",
        { ...WITH_B, "dots/a.mdx": text("A2") },
      ])
    ).toEqual([
      "3 R2 `b` is unchanged.",
      "3 R3 This commit changes `a` without naming it.",
      "3 R3 This commit names `b` but does not change it.",
    ]);
  });
});

describe("R4", () => {
  test("accepts a revise with a reason", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revise: A\n\nBetter.\n\nDot: a\n",
        { ...START, "dots/a.mdx": text("A2") },
      ])
    ).toEqual([]);
  });

  test("rejects a revise without one", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revise: A\n\nDot: a\n",
        { ...START, "dots/a.mdx": text("A2") },
      ])
    ).toEqual(["2 R4 This revise gives no reason."]);
  });
});

describe("V1", () => {
  test("accepts a revisit that changes nothing", async () => {
    expect(
      await problemsIn(...FIRST, ["revisit: A\n\nDot: a\n", START])
    ).toEqual([]);
  });

  test("rejects a revisit that changes files", async () => {
    expect(
      await problemsIn(...FIRST, [
        "revisit: A\n\nDot: a\n",
        { ...START, "README.md": "Hi\n" },
      ])
    ).toEqual([
      "2 E2 A writing commit also changes files outside dots/.",
      "2 V1 This revisit changes files.",
    ]);
  });
});

describe("V2", () => {
  test("accepts revisiting a dot that exists", async () => {
    expect(
      await problemsIn(...FIRST, ["revisit: A\n\nDot: a\n", START])
    ).toEqual([]);
  });

  test("rejects revisiting one that does not", async () => {
    expect(
      await problemsIn(...FIRST, ["revisit: C\n\nDot: c\n", START])
    ).toEqual(["2 V2 `c` is not a dot in this commit."]);
  });
});

describe("K1", () => {
  test("accepts review trailers in a revise or revisit", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revisit: B\n\nDot: b\nChecked: a\n",
        WITH_B,
      ])
    ).toEqual([]);
  });

  test("rejects them in a dot commit", async () => {
    expect(
      await problemsIn(...FIRST, ["dot: B\n\nDot: b\nChecked: a\n", WITH_B])
    ).toEqual(["2 K1 A `dot:` commit has `Checked:` or `Defer:` trailers."]);
  });
});

describe("K2", () => {
  test("accepts checking a dot that a named dot relies on", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revisit: B\n\nDot: b\nChecked: a\n",
        WITH_B,
      ])
    ).toEqual([]);
  });

  test("rejects checking one twice, or one no named dot relies on", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        ["revisit: B\n\nDot: b\nChecked: a\nChecked: a\n", WITH_B],
        ["revisit: A\n\nDot: a\nChecked: b\nChecked: b\n", WITH_B],
        // `b` relies on `a`, but this commit names only `a`.
        ["revisit: A\n\nDot: a\nChecked: a\n", WITH_B]
      )
    ).toEqual([
      "3 K2 `Checked: a` appears more than once.",
      "4 K2 No dot this commit names continues or assumes `b`.",
      "4 K2 `Checked: b` appears more than once.",
      "5 K2 No dot this commit names continues or assumes `a`.",
    ]);
  });
});

describe("K3", () => {
  test("accepts checking a target whose quoted passage is still there", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revisit: B\n\nDot: b\nChecked: a\n",
        WITH_B,
      ])
    ).toEqual([]);
  });

  test("rejects checking one whose quoted passage has gone", async () => {
    const changed = {
      ...WITH_B,
      "dots/a.mdx": text("A", "", "Attention is scarce.\n"),
    };
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        ["revise: A\n\nI changed my mind.\n\nDot: a\n", changed],
        ["revisit: B\n\nDot: b\nChecked: a\n", changed]
      )
    ).toEqual([
      "4 K3 `b` quotes `a`, but its text does not contain “is *not*”.",
    ]);
  });

  test("rejects checking one whose quoted passage goes in the same commit", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revise: A and B\n\nBoth changed.\n\nDot: a\nDot: b\nChecked: a\n",
        {
          ...WITH_B,
          "dots/a.mdx": text("A", "", "Attention is scarce.\n"),
          "dots/x/b/index.mdx": assumesA().replace("title: B", "title: B2"),
        },
      ])
    ).toEqual([
      "3 K3 `b` quotes `a`, but its text does not contain “is *not*”.",
    ]);
  });
});

describe("K4", () => {
  test("accepts deferring a relied-on target to a real date", async () => {
    expect(
      await problemsIn(...FIRST, born("b", WITH_B), [
        "revisit: B\n\nDot: b\nDefer: a 2028-02-29\n",
        WITH_B,
      ])
    ).toEqual([]);
  });

  test("rejects a date that does not exist, a checked target, a repeat or no reliance", async () => {
    expect(
      await problemsIn(
        ...FIRST,
        born("b", WITH_B),
        ["revisit: B\n\nDot: b\nDefer: a 2027-02-29\n", WITH_B],
        ["revisit: B\n\nDot: b\nChecked: a\nDefer: a 2027-03-01\n", WITH_B],
        [
          "revisit: B\n\nDot: b\nDefer: a 2027-03-01\nDefer: a 2027-04-01\n",
          WITH_B,
        ],
        ["revisit: A\n\nDot: a\nDefer: b 2027-03-01\n", WITH_B],
        [
          "revisit: A\n\nDot: a\nDefer: b 2027-03-01\nDefer: b 2027-04-01\n",
          WITH_B,
        ],
        // `b` relies on `a`, but this commit names only `a`.
        ["revisit: A\n\nDot: a\nDefer: a 2027-03-01\n", WITH_B]
      )
    ).toEqual([
      "3 K4 `Defer: a 2027-02-29` is not a real date.",
      "4 K4 `a` is both checked and deferred.",
      "5 K4 `a` is deferred more than once.",
      "6 K4 No dot this commit names continues or assumes `b`.",
      "7 K4 No dot this commit names continues or assumes `b`.",
      "7 K4 `b` is deferred more than once.",
      "8 K4 No dot this commit names continues or assumes `a`.",
    ]);
  });
});

test("calendar dates follow the Gregorian leap years", () => {
  expect(
    ["2028-02-29", "2000-02-29", "2027-12-31", "2027-01-01"].every(
      isCalendarDate
    )
  ).toBe(true);
  expect(
    [
      "2027-02-29",
      "1900-02-29",
      "2027-04-31",
      "2027-13-01",
      "2027-00-10",
      "2027-01-00",
    ].some(isCalendarDate)
  ).toBe(false);
});

test("problems render as one block per commit, with each rule's section and fix", async () => {
  using repo = importHistory([
    { files: { "dots/a.mdx": A }, message: "dot: A\n\nDot: a\n" },
    {
      files: { "dots/a.mdx": text("A2"), "dots/notes.txt": "" },
      message: "revise: A\n\nDot: a\n",
    },
  ]);
  const head = repo.sha();
  expect(renderProblems(check(await extractFrom(repo)).problems)).toBe(
    [
      `${head.slice(0, 7)} revise: A`,
      "  W3 (§6)  `dots/notes.txt` is neither a dot nor inside a bundle.",
      "      Fix: Move it into the bundle that uses it, or out of dots/. A dot's text is named `<id>.mdx`.",
      "  R4 (§8.2)  This revise gives no reason.",
      "      Fix: Say why, in a paragraph between the subject and the trailers.",
    ].join("\n")
  );
});
