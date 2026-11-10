import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AutoParts POS — Spare Parts Billing & Inventory" },
      {
        name: "description",
        content:
          "Sign in to AutoParts POS: fast counter billing, live stock, customer vehicles, ledgers and reports for car spare-parts businesses.",
      },
      { property: "og:title", content: "AutoParts POS — Spare Parts Billing & Inventory" },
      {
        property: "og:description",
        content: "Fast counter billing, live stock, customer vehicles, ledgers and reports.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    void navigate({ to: session ? "/dashboard" : "/auth", replace: true });
  }, [loading, session, navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-3 animate-fade">
        <div className="brand-gradient flex size-14 items-center justify-center rounded-2xl text-primary-foreground shadow-[var(--elev-3)]">
          <Loader2 className="size-6 animate-spin" />
        </div>
        <h1 className="text-lg font-semibold">AutoParts POS</h1>
        <p className="text-sm text-muted-foreground">Preparing your workspace…</p>
      </div>
    </main>
  );
}
