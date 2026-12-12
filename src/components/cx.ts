/** A class name from the names that are set: `cx("row", gone && "gone")` is `"row gone"`. */
export const cx = (...names: (string | false | null | undefined)[]): string =>
  names.filter(Boolean).join(" ");
