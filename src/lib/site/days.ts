// A place on a line of days (ARCHITECTURE.md §13.2). A day is a moment's `day`,
// the committer's own, and is never worked out from a time: this only counts
// the days between two of them, so a drawing can space them truly.
const DAY_MS = 86_400_000;

/** The days from 1 January 1970 to a `YYYY-MM-DD` day (or to the first of a `YYYY-MM` month). */
export function dayNumber(day: string): number {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date) / DAY_MS;
}

/** The `YYYY-MM` months from the one a day is in to the one another is in, each first of the month. */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year = 1970, month = 1] = first.split("-").map(Number);
  const [lastYear = 1970, lastMonth = 1] = last.split("-").map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** `2026-03-08` as "8 Mar", from the text alone. */
export function shortDay(day: string): string {
  const [, month = "1", date = "1"] = day.split("-");
  return `${Number(date)} ${MONTH_NAMES[Number(month) - 1] ?? ""}`;
}

/** `2026-03-08` as "8 Mar 2026", from the text alone. */
export function longDay(day: string): string {
  return `${shortDay(day)} ${day.slice(0, 4)}`;
}

/** The month name that opens a `YYYY-MM` month, or its year for January. */
export function monthLabel(month: string): string {
  return month.endsWith("-01")
    ? month.slice(0, 4)
    : (MONTH_NAMES[Number(month.slice(5)) - 1] ?? "");
}

/** The `YYYY-MM-DD` day a count of days from 1 January 1970 is: the inverse of `dayNumber`. */
export function dayName(n: number): string {
  return new Date(Math.round(n) * DAY_MS).toISOString().slice(0, 10);
}
