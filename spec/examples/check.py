"""Small, independent witnesses for the dot proposal. Only writes to a disposable Git repository."""
import argparse
import copy
import datetime as dt
import itertools
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent


def require(test, note):
    if not test:
        raise ValueError(note)


def unique(items):
    out = {}
    for key, val in items:
        require(key not in out, "Duplicate key " + key)
        out[key] = val
    return out


def day(text):
    return dt.date.fromisoformat(text)


def oid_source(doc):
    # JSON is a supported subset of the proposed header. Fixture bodies omit the final LF.
    header = {key: val for key, val in doc.items() if key != "body"}
    return "---\n" + json.dumps(header, ensure_ascii=False, sort_keys=True) + "\n---\n" + doc["body"] + "\n"


def message(event):
    trailers = [f"Dot: {name}" for name in event.get("dots", [])]
    trailers += ["Checked: " + " ".join(pair) for pair in event.get("checked", [])]
    trailers += ["Defer: " + " ".join(pair) for pair in event.get("defer", [])]
    return "\n\n".join(x for x in (event["subject"], event.get("why"), "\n".join(trailers)) if x) + "\n"


def graph(docs):
    by_start = {k: d["investigates"] for k, d in docs.items() if "investigates" in d}
    members = {k: [k] for k in by_start}
    scope, parents, joined = {}, {}, {}
    for x, d in docs.items():
        parents[x] = sorted(d.get("continues", []))
        joined[x] = [x] if x in members else []
        require(len(set(parents[x])) == len(parents[x]), "D12")
        for p in parents[x]:
            require(p in docs and x != p, "D12")
        for k in d.get("investigations", []):
            require(k in members and k not in joined[x], "D17")
            members[k].append(x)
            joined[x].append(k)
        joined[x].sort()
        for v in d.get("assumes", []):
            p, quote = (v, None) if isinstance(v, str) else (v["id"], norm(v["quote"]))
            require(p in docs and x != p and (x, p) not in scope, "D12")
            scope[x, p] = quote
    visited = set()

    def visit(x, path):
        require(x not in path, "D13")
        if x not in visited:
            for p in parents[x]:
                visit(p, path | {x})
            visited.add(x)

    for x in docs:
        visit(x, set())
    return by_start, {k: sorted(v) for k, v in members.items()}, parents, joined, scope


def norm(s):
    return re.sub(r"[ \t\n]+", " ", s).strip(" ")


def relevant(d, quote):
    # The fixtures contain no binary evidence. See README for the asset cases.
    value = d["body"] if quote is None else quote in norm(d["body"])
    return value, d.get("status") == "abandoned"


# One active instance. A new instance starts with the resulting state as baseline.
# State is (baseline position, baseline value, last value, first divergence, defer-until).
def advance(old, v, i, check=False, defer=None):
    if old is None or check:
        return i, v, v, None, None
    b, base, last, since, until = old
    if v == base:
        return b, base, v, None, None
    return b, base, v, i if since is None else since, defer or (until if last == v else None)


def definition(trace):
    # Read a surviving instance backwards from facts alone, without using advance().
    b = max(i for i, (_, start, checked, _) in enumerate(trace) if start or checked)
    values = [row[0] for row in trace]
    now = values[-1]
    last_equal = max(i for i in range(b, len(trace)) if values[i] == values[b])
    since = last_equal + 1 if now != values[b] else None
    dates = [row[3] for j, row in enumerate(trace)
             if j > b and row[3] and all(v == now for v in values[j:])]
    return b, values[b], now, since, dates[-1] if dates else None


def bounded():
    # Explore every legal history through five transitions after a fixed initial baseline.
    # R = redeclare a fresh instance. D = defer. C = check. E = no decision.
    count = 0

    def explore(trace, old):
        nonlocal count
        if len(trace) > 5:
            return
        i = len(trace)
        for value, action in itertools.product("ABC", "RECD"):
            if action == "D" and value == trace[definition(trace)[0]][0]:
                continue
            reset, checked, defer = action == "R", action == "C", i + 10 if action == "D" else None
            nxt = advance(None if reset else old, value, i, checked, defer)
            steps = trace + [(value, reset, checked, defer)]
            require(nxt == definition(steps), ("Review disagreement", steps, nxt, definition(steps)))
            count += 1
            explore(steps, nxt)

    explore([("A", True, False, None)], advance(None, "A", 0))
    return count


def perform(history, event):
    prior = history[-1] if history else {}
    before, paths = prior.get("docs", {}), dict(prior.get("path", {}))
    docs = copy.deepcopy(before)
    for x, fields in event.get("edit", {}).items():
        d = docs.setdefault(x, {"born": event["day"]})
        paths.setdefault(x, f"dots/{x}.mdx")
        for k, v in fields.items():
            if v is None:
                d.pop(k, None)
            else:
                d[k] = v
    for x, folder in event.get("moves", {}).items():
        require(x in docs and re.fullmatch(r"[a-z][a-z0-9-]*", folder), "D04")
        paths[x] = f"dots/{folder}/{x}.mdx"
    for x, d in docs.items():
        require(re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", x) and x != "index", "D01")
        require(d.get("title") and d.get("body") and day(d["born"]), "D09")
    named = set(event.get("dots", []))
    require(len(named) == len(event.get("dots", [])), "M02")
    kind, _, headline = event["subject"].partition(": ")
    require(headline and kind in ("dot", "revise", "revisit", "chore", "fix"), "M04")
    new = set(docs) - set(before)
    changed = {k for k in before if before[k] != docs[k]}
    moved = {k for k in before if paths[k] != prior["path"][k]}
    maintenance = kind in ("chore", "fix")
    if maintenance:
        require(not new and not changed, "M08")
        require(moved and not named, "M06")
    elif kind == "revisit":
        require(not (new or changed or moved) and named and named <= set(docs), "M06")
    else:
        require(named == new | changed and moved <= changed, "M05")
        require((kind == "dot" and new and not changed) or
                (kind == "revise" and changed and event.get("why")), "M06")
    groups, members, parents, joined, scopes = graph(docs)
    checks, defers = set(), {}
    for action, n in (("checked", 2), ("defer", 3)):
        for parts in event.get(action, []):
            require(len(parts) == n, "M02")
            pair = tuple(parts[:2])
            require(pair not in checks and pair not in defers, "M02")
            require(kind in ("revise", "revisit") and pair[0] in named and pair in scopes, "M07")
            if action == "checked":
                checks.add(pair)
            else:
                require(day(parts[2]) > day(event["day"]), "M07")
                defers[pair] = parts[2]
    layers = dict(prior.get("layers", {}))
    for x in new:
        layers[x] = 1
    def meaning(d):
        kind = d.get("kind", "thought")
        status = d.get("status", "open" if kind == "question" else "held")
        assumptions = [(v, None) if isinstance(v, str) else (v["id"], norm(v["quote"]))
                       for v in d.get("assumes", [])]
        return (d["title"], kind, status, d["body"], d.get("confidence"), d.get("source"),
                sorted(d.get("continues", [])), sorted(assumptions))

    for x in changed:
        if meaning(docs[x]) != meaning(before[x]):
            layers[x] += 1
    i = len(history)
    reviews, facts = {}, {}
    out = dict(docs=docs, path=paths, groups=groups, members=members, parents=parents, joined=joined,
               scopes=scopes, layers=layers, event=event, reviews=reviews, facts=facts,
               baseline={}, since={}, deferred={}, open=[])
    for pair, quote in sorted(scopes.items()):
        last = prior.get("scopes", {})
        start = pair not in last or last[pair] != quote
        v = relevant(docs[pair[1]], quote)
        checking = pair in checks
        until = defers.get(pair)
        require(not start or not (checking or until), "M07")
        if quote is not None and (start or checking):
            require(v[0], "D15" if start else "M07")
        old = None if start else prior["reviews"][pair]
        require(not until or old[1] != v, "M07")
        facts[pair] = v, start, checking, until
        reviews[pair] = advance(old, v, i, checking, until)
        trace = [h["facts"].get(pair, (None, False, False, None)) for h in history] + [facts[pair]]
        require(reviews[pair] == definition(trace), ("Review model disagreement", pair))
        b, _, _, since, deferred = reviews[pair]
        name = "/".join(pair)
        out["baseline"][name] = (history + [out])[b]["event"]["key"]
        if since is not None:
            out["open"].append(name)
            out["since"][name] = (history + [out])[since]["event"]["key"]
        if deferred:
            out["deferred"][name] = deferred
    return out


def validate_expectations(history):
    known, count = {}, 0
    for state in history:
        event = state["event"]
        for path, wanted in event.get("expect", {}).items():
            if path.startswith("same."):
                x = path.split(".")[1]
                require(oid_source(state["docs"][x]) == oid_source(known[wanted]["docs"][x]), path)
            else:
                val = state
                for part in path.split("."):
                    val = val[part]
                require(val == wanted, (event["key"], path, wanted, val))
            count += 1
        require(event["key"] not in known, "Repeated event key")
        known[event["key"]] = state
    return count


def reject_cases(history, cases):
    for case in cases:
        end = next(i for i, h in enumerate(history) if h["event"]["key"] == case["after"])
        try:
            perform(history[:end + 1], dict(case["try"], day="2026-12-12", key="invalid"))
        except ValueError as exc:
            require(str(exc) == case["rule"], (case["name"], exc))
        else:
            raise ValueError("Accepted invalid case " + case["name"])


def git_replay(history):
    """Materialise the positive examples as real commits, then read every tree independently."""
    with tempfile.TemporaryDirectory(prefix="dot-spec-") as temp:
        env = {k: os.environ[k] for k in ("PATH", "SYSTEMROOT") if k in os.environ}
        env.update(HOME=temp, TMPDIR=temp, XDG_CONFIG_HOME=temp, GIT_CONFIG_NOSYSTEM="1",
                   GIT_CONFIG_GLOBAL=os.devnull, LC_ALL="C", TZ="UTC")

        def git(*args, data=b""):
            return subprocess.run(["git", "-c", "core.hooksPath=" + os.devnull, *args], check=True,
                                  cwd=temp, input=data, stdout=subprocess.PIPE, env=env).stdout

        git("init", "--bare", "--quiet", "--initial-branch=main", "--object-format=sha1")
        stream = bytearray()

        def line(s):
            stream.extend((s + "\n").encode())

        def payload(s):
            line("data " + str(len(s.encode())))
            line(s)

        base = dict(docs={}, path={}, event={"day": "2026-01-01", "subject": "chore: activate dot format 1"})
        snapshots, previous = [base] + history, {}
        for i, snap in enumerate(snapshots):
            event = snap["event"]
            listing = {"protocol/version": "1\n"}
            listing.update({snap["path"][k]: oid_source(d) for k, d in snap["docs"].items()})
            stamp = int(dt.datetime.fromisoformat(event["day"] + "T12:00:00+00:00").timestamp()) + i
            line("commit refs/heads/main")
            line(f"committer Example <fixture@example.invalid> {stamp} +0000")
            payload(message(event))
            for path in sorted(set(previous) - set(listing)):
                line("D " + path)
            for path, content in sorted(listing.items()):
                if previous.get(path) != content:
                    line("M 100644 inline " + path)
                    payload(content)
            line("")
            previous = listing
        line("done")
        git("fast-import", "--quiet", "--done", data=bytes(stream))
        chain = git("rev-list", "--reverse", "main").decode().splitlines()
        require(len(chain) == len(snapshots), "Git lost an occurrence")
        blobs, previous_oid = {}, None
        for oid, snap in zip(chain, snapshots):
            snap["commit"] = oid
            raw = git("cat-file", "commit", oid).decode()
            headers, body = raw.split("\n\n", 1)
            require(body == message(snap["event"]), "Message drift")
            parents = [s[7:] for s in headers.splitlines() if s.startswith("parent ")]
            require(parents == ([previous_oid] if previous_oid else []), "Git parent mismatch")
            previous_oid = oid
            actual = {}
            for record in git("ls-tree", "-r", "-z", oid).decode().split("\x00")[:-1]:
                left, path = record.split("\t")
                mode, kind, blob = left.split()
                require(mode == "100644" and kind == "blob", "Tree shape")
                if blob not in blobs:
                    blobs[blob] = git("cat-file", "blob", blob).decode()
                actual[path] = blobs[blob]
            require(actual.pop("protocol/version") == "1\n", "Wrong marker")
            require(set(actual) == set(snap["path"].values()), "Tree paths differ")
            for name, path in snap["path"].items():
                head, text = actual[path][4:].split("\n---\n", 1)
                parsed = json.loads(head, object_pairs_hook=unique)
                parsed["body"] = text[:-1]
                require(parsed == snap["docs"][name] and actual[path] == oid_source(parsed), path)
        return len(chain), chain[-1]


def show(history, key):
    """Inspect one stop without displaying future titles, names or memberships."""
    i = next((i for i, s in enumerate(history) if s["event"]["key"] == key), None)
    require(i is not None, "Unknown position " + key)
    state = history[i]
    prior = history[i-1] if i else {"docs": {}, "open": [], "layers": {}}
    event = state["event"]
    print("\n" + key, event["day"], state["commit"])
    print(message(event))
    for x in event.get("dots", []) + list(event.get("moves", {})):
        d = state["docs"][x]
        old = prior["docs"].get(x)
        print(state["path"][x], "·", state["layers"][x], "writing layer(s)")
        if old:
            for field in sorted(set(old) | set(d)):
                if old.get(field) != d.get(field):
                    print(" ", field, "·", old.get(field, "∅"), "→", d.get(field, "∅"))
        else:
            print(" ", d["title"], "·", d["body"])
        print("  Continues", ", ".join(state["parents"][x]) or "—")
        print("  Investigations", ", ".join(state["groups"][k] for k in state["joined"][x]) or "—")
    print("\nOpen findings", len(state["open"]))
    for pair in state["open"]:
        print(" ", pair, "· baseline", state["baseline"][pair], "· since", state["since"][pair],
              "· deferred until " + state["deferred"][pair] if pair in state["deferred"] else "")
    for pair in sorted(set(prior["open"]) - set(state["open"])):
        print("  Cleared", pair)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--show", nargs="+", metavar="KEY", help="Inspect selected positions, e.g. M08 M09")
    args = parser.parse_args()
    history = []
    for event in json.loads((HERE / "collection.json").read_text(encoding="utf8"), object_pairs_hook=unique):
        history.append(perform(history, event))
    examples = validate_expectations(history)
    cases = json.loads((HERE / "reject.json").read_text(encoding="utf8"), object_pairs_hook=unique)
    reject_cases(history, cases)
    commits, tip = git_replay(history)
    print(f"{commits} Git commits including activation, {len(history[-1]['docs'])} dots, "
          f"{len(history[-1]['groups'])} investigations, {examples} assertions, {len(cases)} expected rejections")
    print("Disposable history tip", tip)
    print(f"{bounded():,} bounded single-assumption transitions agree with the prefix definition")
    for key in args.show or []:
        show(history, key)
