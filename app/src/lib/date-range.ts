import { toISODate } from "./format";

export type RangeKey =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "last_year"
  | "all"
  | "custom";

export interface DateRange {
  from: string;
  to: string;
  key: RangeKey;
  label: string;
}

export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "this_year", label: "This Year" },
  { key: "last_year", label: "Last Year" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom Range" },
];

export function resolveRange(key: RangeKey, custom?: { from?: string; to?: string }): DateRange {
  const now = new Date();
  const label = RANGE_OPTIONS.find((r) => r.key === key)?.label ?? "Today";
  const day = (d: Date) => toISODate(d);
  const start = new Date(now);
  const end = new Date(now);

  switch (key) {
    case "yesterday":
      start.setDate(now.getDate() - 1);
      end.setDate(now.getDate() - 1);
      break;
    case "this_week": {
      const dow = (now.getDay() + 6) % 7; // Monday start
      start.setDate(now.getDate() - dow);
      break;
    }
    case "this_month":
      start.setDate(1);
      break;
    case "last_month":
      start.setMonth(now.getMonth() - 1, 1);
      end.setMonth(now.getMonth(), 0);
      break;
    case "this_year":
      start.setMonth(0, 1);
      break;
    case "last_year":
      start.setFullYear(now.getFullYear() - 1, 0, 1);
      end.setFullYear(now.getFullYear() - 1, 11, 31);
      break;
    case "all":
      return { from: "1970-01-01", to: day(end), key, label };
    case "custom":
      return {
        from: custom?.from || day(start),
        to: custom?.to || day(end),
        key,
        label,
      };
    default:
      break;
  }
  return { from: day(start), to: day(end), key, label };
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  let guard = 0;
  while (d <= end && guard < 400) {
    out.push(toISODate(d));
    d.setDate(d.getDate() + 1);
    guard += 1;
  }
  return out;
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}
