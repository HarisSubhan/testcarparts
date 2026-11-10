export type Money = number | string | null | undefined;

export function num(value: Money): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "string" ? Number.parseFloat(value) : value;
  return Number.isFinite(n) ? n : 0;
}

let currencySymbol = "Rs.";
export function setCurrencySymbol(symbol: string) {
  currencySymbol = symbol || "Rs.";
}
export function getCurrencySymbol() {
  return currencySymbol;
}

export function money(value: Money, opts: { decimals?: boolean; symbol?: boolean } = {}) {
  const { decimals = false, symbol = true } = opts;
  const n = num(value);
  const formatted = n.toLocaleString("en-PK", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
  return symbol ? `${currencySymbol} ${formatted}` : formatted;
}

export function compactMoney(value: Money) {
  const n = num(value);
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${currencySymbol} ${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${currencySymbol} ${(n / 1_000).toFixed(1)}K`;
  return `${currencySymbol} ${n.toFixed(0)}`;
}

export function qty(value: Money) {
  const n = num(value);
  return Number.isInteger(n) ? n.toString() : n.toFixed(2);
}

export function formatDate(value?: string | Date | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value?: string | Date | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} ${d.toLocaleTimeString(
    "en-GB",
    { hour: "2-digit", minute: "2-digit" },
  )}`;
}

export function toISODate(d: Date) {
  const tz = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return tz.toISOString().slice(0, 10);
}

export function initials(name?: string | null) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
