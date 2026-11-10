import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RANGE_OPTIONS, resolveRange, type DateRange, type RangeKey } from "@/lib/date-range";
import { ChevronDown, Filter, X } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Date range filter (presets + custom from/to)                        */
/* ------------------------------------------------------------------ */
export function useDateRange(initial: RangeKey = "this_month") {
  const [key, setKey] = useState<RangeKey>(initial);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const range = useMemo(() => resolveRange(key, { from, to }), [key, from, to]);
  return { key, setKey, from, setFrom, to, setTo, range };
}

export type DateRangeState = ReturnType<typeof useDateRange>;

export function DateRangeFilter({ state, className }: { state: DateRangeState; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className ?? ""}`}>
      <Select value={state.key} onValueChange={(v) => state.setKey(v as RangeKey)}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {RANGE_OPTIONS.map((o) => (
            <SelectItem key={o.key} value={o.key}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {state.key === "custom" ? (
        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            className="w-[9.5rem]"
            value={state.from || state.range.from}
            onChange={(e) => state.setFrom(e.target.value)}
          />
          <span className="text-xs text-muted-foreground">→</span>
          <Input
            type="date"
            className="w-[9.5rem]"
            value={state.to || state.range.to}
            onChange={(e) => state.setTo(e.target.value)}
          />
        </div>
      ) : null}
    </div>
  );
}

export function inRange(date: string | null | undefined, range: DateRange) {
  if (!date) return false;
  const d = date.slice(0, 10);
  return d >= range.from && d <= range.to;
}

/* ------------------------------------------------------------------ */
/* Multi select filter (all / single / multiple)                       */
/* ------------------------------------------------------------------ */
export interface Option {
  value: string;
  label: string;
  hint?: string;
}

export function MultiSelect({
  label,
  options,
  selected,
  onChange,
  placeholder = "All",
  searchPlaceholder = "Search…",
  width = "w-56",
}: {
  label: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  width?: string;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s) || (o.hint ?? "").toLowerCase().includes(s));
  }, [options, q]);

  const text =
    selected.length === 0
      ? placeholder
      : selected.length === 1
        ? (options.find((o) => o.value === selected[0])?.label ?? "1 selected")
        : `${selected.length} selected`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={`${width} justify-between font-normal`}>
          <span className="truncate">
            <span className="text-muted-foreground">{label}: </span>
            {text}
          </span>
          <ChevronDown className="ml-2 size-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="border-b border-border p-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="h-8" />
        </div>
        <ScrollArea className="max-h-64">
          <div className="p-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">No matches</p>
            ) : (
              filtered.map((o) => {
                const checked = selected.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                    onClick={() => onChange(checked ? selected.filter((s) => s !== o.value) : [...selected, o.value])}
                  >
                    <Checkbox checked={checked} className="pointer-events-none" />
                    <span className="min-w-0 flex-1 truncate">
                      {o.label}
                      {o.hint ? <span className="ml-1 text-xs text-muted-foreground">{o.hint}</span> : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between border-t border-border p-2">
          <Button variant="ghost" size="sm" onClick={() => onChange([])}>
            All / clear
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onChange(filtered.map((o) => o.value))}>
            Select all
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------------ */
/* Filter bar shell                                                    */
/* ------------------------------------------------------------------ */
export function FilterBar({
  children,
  activeCount = 0,
  onReset,
}: {
  children: React.ReactNode;
  activeCount?: number;
  onReset?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-gradient-to-r from-secondary/60 to-transparent p-3">
      <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Filter className="size-3.5" /> Filters
      </span>
      {children}
      {activeCount > 0 ? (
        <Badge variant="secondary" className="num">
          {activeCount} active
        </Badge>
      ) : null}
      {onReset && activeCount > 0 ? (
        <Button variant="ghost" size="sm" onClick={onReset}>
          <X className="mr-1 size-3.5" /> Reset
        </Button>
      ) : null}
    </div>
  );
}

export { Label };
