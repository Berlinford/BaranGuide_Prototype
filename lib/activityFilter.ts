// Pure date logic for the Activity screen. No React or Supabase imports, so it is easy to test.
// All comparisons use the phone's local time, so "Today" means the user's own day.

export const ACTIVITY_FILTERS = ["all", "year", "month", "today", "date"] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export type Stamped = { at: string };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Local calendar day key like "2026-11-29" (month is zero-padded). */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);

/**
 * Does this timestamp fall inside the chosen filter?
 * `picked` is only used by the "date" filter. With no date picked yet, that filter shows everything.
 */
export function matchesFilter(
  iso: string,
  filter: ActivityFilter,
  picked: Date | null,
  now: Date = new Date()
): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;

  switch (filter) {
    case "all":
      return true;
    case "year":
      return d.getFullYear() === now.getFullYear();
    case "month":
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    case "today":
      return sameDay(d, now);
    case "date":
      return picked ? sameDay(d, picked) : true;
  }
}

/** Newest first. Items with an unreadable date go last. */
export function sortNewestFirst<T extends Stamped>(items: T[]): T[] {
  const t = (i: T) => {
    const n = new Date(i.at).getTime();
    return Number.isNaN(n) ? -Infinity : n;
  };
  return [...items].sort((a, b) => t(b) - t(a));
}

export function applyFilter<T extends Stamped>(
  items: T[],
  filter: ActivityFilter,
  picked: Date | null,
  now: Date = new Date()
): T[] {
  return sortNewestFirst(items.filter((i) => matchesFilter(i.at, filter, picked, now)));
}

/** The set of local days that have activity. Lets the calendar mark busy days. */
export function activeDays(items: Stamped[]): Set<string> {
  const s = new Set<string>();
  for (const i of items) {
    const d = new Date(i.at);
    if (!Number.isNaN(d.getTime())) s.add(dayKey(d));
  }
  return s;
}

/** Cards are grouped under day headings. Returns the day (at midnight) for a timestamp. */
export const dayOf = (iso: string) => startOfDay(new Date(iso));

export type DayGroup<T> = { key: string; day: Date; items: T[] };

/** Assumes `items` is already sorted newest first. */
export function groupByDay<T extends Stamped>(items: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const day = dayOf(item.at);
    const key = dayKey(day);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, day, items: [item] });
  }
  return groups;
}

/** Day heading: "Today", "Yesterday", otherwise "Nov 27, 2026" (month and day names follow the app language). */
export function dayHeading(
  day: Date,
  now: Date,
  labels: { today: string; yesterday: string },
  locale: string
): string {
  if (sameDay(day, now)) return labels.today;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(day, yesterday)) return labels.yesterday;
  return day.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
}
