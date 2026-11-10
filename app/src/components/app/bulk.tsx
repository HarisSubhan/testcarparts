import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

export interface HasId {
  id: string;
}

export interface Selection<T extends HasId> {
  ids: string[];
  set: Set<string>;
  count: number;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  clear: () => void;
  /** select / deselect the given rows (current page or all filtered) */
  toggleMany: (rows: T[], value: boolean) => void;
  allSelected: (rows: T[]) => boolean;
  someSelected: (rows: T[]) => boolean;
  selectedRows: T[];
}

/** Shared record-selection state used by every list module. */
export function useSelection<T extends HasId>(rows: T[]): Selection<T> {
  const [set, setSet] = useState<Set<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleMany = useCallback((list: T[], value: boolean) => {
    setSet((prev) => {
      const next = new Set(prev);
      list.forEach((r) => (value ? next.add(r.id) : next.delete(r.id)));
      return next;
    });
  }, []);

  const clear = useCallback(() => setSet(new Set()), []);

  return useMemo(() => {
    const selectedRows = rows.filter((r) => set.has(r.id));
    return {
      ids: [...set],
      set,
      count: set.size,
      has: (id: string) => set.has(id),
      toggle,
      clear,
      toggleMany,
      allSelected: (list: T[]) => list.length > 0 && list.every((r) => set.has(r.id)),
      someSelected: (list: T[]) => list.some((r) => set.has(r.id)),
      selectedRows,
    };
  }, [rows, set, toggle, clear, toggleMany]);
}

/** Header checkbox: selects every row on the current page. */
export function SelectAllBox<T extends HasId>({
  selection,
  rows,
  label = "Select all rows",
}: {
  selection: Selection<T>;
  rows: T[];
  label?: string;
}) {
  const all = selection.allSelected(rows);
  const some = !all && selection.someSelected(rows);
  return (
    <Checkbox
      aria-label={label}
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={(v) => selection.toggleMany(rows, v === true || v === "indeterminate" ? !all : false)}
    />
  );
}

export function RowBox<T extends HasId>({ selection, id }: { selection: Selection<T>; id: string }) {
  return (
    <Checkbox
      aria-label="Select row"
      checked={selection.has(id)}
      onCheckedChange={() => selection.toggle(id)}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

export interface BulkAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  hidden?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}

/** Sticky toolbar shown while records are selected. */
export function BulkBar({
  count,
  actions,
  onClear,
  extra,
  selectAllFiltered,
}: {
  count: number;
  actions: BulkAction[];
  onClear: () => void;
  extra?: ReactNode;
  selectAllFiltered?: { total: number; onSelectAll: () => void };
}) {
  if (count === 0) return null;
  const visible = actions.filter((a) => !a.hidden);
  return (
    <div className="pointer-events-none sticky bottom-4 z-40 flex justify-center px-2">
      <div className="glass-panel pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-[var(--elev-3)] backdrop-blur animate-rise">
        <span className="num text-sm font-semibold">{count}</span>
        <span className="text-sm text-muted-foreground">record{count === 1 ? "" : "s"} selected</span>
        {selectAllFiltered && selectAllFiltered.total > count ? (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={selectAllFiltered.onSelectAll}>
            Select all {selectAllFiltered.total} matching
          </Button>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {extra}
          {visible.map((a) => (
            <Button
              key={a.label}
              size="sm"
              variant={a.destructive ? "destructive" : "outline"}
              disabled={a.disabled}
              onClick={a.onClick}
              className={cn("gap-1.5")}
            >
              {a.icon}
              {a.label}
            </Button>
          ))}
          <Button size="icon" variant="ghost" className="size-8" onClick={onClear} title="Clear selection">
            <X className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
