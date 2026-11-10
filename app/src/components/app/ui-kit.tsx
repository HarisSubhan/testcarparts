import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, Inbox, type LucideIcon } from "lucide-react";
import { useAuth, type PermAction } from "@/hooks/use-auth";

/* ---------------- Page header ---------------- */
export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-rise">
      <div className="flex items-center gap-3">
        {Icon ? (
          <div className="brand-gradient flex size-11 shrink-0 items-center justify-center rounded-2xl text-primary-foreground shadow-[var(--elev-2)]">
            <Icon className="size-5" />
          </div>
        ) : null}
        <div>
          <h1 className="text-2xl font-semibold sm:text-[1.7rem]">{title}</h1>
          {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ---------------- Stat card ---------------- */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  loading,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger" | "info" | "brand";
  loading?: boolean;
}) {
  const toneClass: Record<string, string> = {
    default: "bg-secondary text-secondary-foreground",
    success: "bg-success/12 text-success",
    warning: "bg-warning/15 text-warning",
    danger: "bg-destructive/12 text-destructive",
    info: "bg-info/12 text-info",
    brand: "brand-gradient text-primary-foreground",
  };
  return (
    <Card className="card-3d card-3d-hover group gap-0 overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-7 w-28" />
          ) : (
            <p className="num mt-1.5 truncate text-2xl font-semibold">{value}</p>
          )}
          {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
        </div>
        {Icon ? (
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110",
              toneClass[tone],
            )}
          >
            <Icon className="size-5" />
          </div>
        ) : null}
      </div>
    </Card>
  );
}

/* ---------------- Section card ---------------- */
export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("card-3d gap-0 overflow-hidden p-0", className)}>
      {title || actions ? (
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold">{title}</h3>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </Card>
  );
}

/* ---------------- Search input ---------------- */
export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
      />
    </div>
  );
}

/* ---------------- Empty state ---------------- */
export function EmptyState({
  title = "Nothing here yet",
  description,
  icon: Icon = Inbox,
  action,
}: {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center animate-fade">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-6" />
      </div>
      <div>
        <p className="font-medium">{title}</p>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ---------------- Table skeleton ---------------- */
export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: cols }).map((__, j) => (
            <div key={j} className="shimmer h-8 rounded-md" />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Status pill ---------------- */
export function StatusPill({ status }: { status?: string | null }) {
  const map: Record<string, string> = {
    paid: "bg-success/12 text-success border-success/25",
    partial: "bg-warning/15 text-warning border-warning/25",
    due: "bg-destructive/10 text-destructive border-destructive/25",
    completed: "bg-success/12 text-success border-success/25",
    cancelled: "bg-muted text-muted-foreground border-border",
    active: "bg-success/12 text-success border-success/25",
    inactive: "bg-muted text-muted-foreground border-border",
    in_stock: "bg-success/12 text-success border-success/25",
    low: "bg-warning/15 text-warning border-warning/25",
    out: "bg-destructive/10 text-destructive border-destructive/25",
  };
  const key = (status ?? "").toLowerCase();
  const label = key.replace(/_/g, " ") || "—";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize",
        map[key] ?? "bg-secondary text-secondary-foreground border-border",
      )}
    >
      {label}
    </span>
  );
}

/* ---------------- Permission gate ---------------- */
export function Can({
  module,
  action,
  children,
  fallback = null,
}: {
  module: string;
  action: PermAction;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can } = useAuth();
  return can(module, action) ? <>{children}</> : <>{fallback}</>;
}

export function NoAccess({ module }: { module: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="card-3d max-w-md p-8 text-center">
        <Badge variant="secondary" className="mx-auto mb-3">
          Restricted
        </Badge>
        <h2 className="text-lg font-semibold">No access to {module}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account does not have permission to view this module. Ask a Super Admin to grant access.
        </p>
      </Card>
    </div>
  );
}

/* ---------------- Confirm dialog ---------------- */
export function ConfirmDialog({
  open,
  onOpenChange,
  title = "Are you sure?",
  description,
  confirmLabel = "Confirm",
  destructive = true,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------------- Pagination ---------------- */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
      <p className="text-xs text-muted-foreground">
        Showing <span className="num">{Math.min((page - 1) * pageSize + 1, total)}</span>–
        <span className="num">{Math.min(page * pageSize, total)}</span> of <span className="num">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <span className="num px-2 text-xs text-muted-foreground">
          {page} / {pages}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
