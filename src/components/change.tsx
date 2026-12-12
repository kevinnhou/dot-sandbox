import type { Json } from "@/lib/history/parse";
import type { Change, Occasion } from "@/lib/site/dot-page";
import { RefLink } from "./ref";

const ASSETS = { add: "added", del: "removed", mod: "changed" };

/** What a kind of moment is called. */
export const MOMENTS = { dot: "New", revise: "Revised", revisit: "Revisited" };

/** A value of a field as a line shows it. */
function show(value: Json | undefined): string {
  if (value === undefined) {
    return "none";
  }
  return typeof value === "string" ? `“${value}”` : JSON.stringify(value);
}

export function Changes({ version }: { version: Change }) {
  const lines = [
    ...version.fields.map(
      ({ from, name, to }) => `${name}: ${show(from)} → ${show(to)}`
    ),
    ...version.assets.map(({ op, path }) => `${ASSETS[op]} ${path}`),
    ...(version.moved ? [`moved to ${version.moved.to}`] : []),
  ];
  if (lines.length === 0 || version.birth) {
    return null;
  }
  return (
    <ul className="label text-mid m-0 mt-2 list-none p-0">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** What a moment looked at again and put off, which is not about one dot. */
export function Attention({ moment }: { moment: Occasion }) {
  return (
    <>
      {moment.checked.length > 0 && (
        <p className="text-mid mt-2 text-[16px]">
          Looked again at{" "}
          {moment.checked.map((to, at) => (
            <span key={to.id}>
              {at > 0 && ", "}
              <RefLink to={to} />
            </span>
          ))}
        </p>
      )}
      {moment.deferred.map(({ ref, until }) => (
        <p className="text-mid mt-2 text-[16px]" key={ref.id}>
          Put off looking again at <RefLink to={ref} /> until {until}
        </p>
      ))}
    </>
  );
}
