import { createFileRoute } from "@tanstack/react-router";
import { Download, Database, FileText } from "lucide-react";

export const Route = createFileRoute("/downloads")({
  head: () => ({
    meta: [{ title: "Downloads — AutoParts POS" }],
  }),
  component: Downloads,
});

const files = [
  {
    name: "autoparts-pos-mysql-full.sql",
    href: "/autoparts-pos-mysql-full.sql",
    icon: Database,
    title: "MySQL Database (single file)",
    description:
      "Complete MySQL/MariaDB setup for cPanel, phpMyAdmin or a local MySQL server — all tables, triggers, stored procedures, roles and baseline settings in one file. Import via phpMyAdmin → your database → Import, or run: mysql -u root -p your_db < autoparts-pos-mysql-full.sql",
  },
  {
    name: "autoparts-pos-postgres-full.sql",
    href: "/autoparts-pos-postgres-full.sql",
    icon: FileText,
    title: "Postgres / Supabase Database (single file)",
    description:
      "The same database ported for Postgres (Supabase). Use this if you are hosting the database on Supabase instead of MySQL.",
  },
];

function Downloads() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Database Downloads</h1>
          <p className="text-sm text-muted-foreground">
            Right-click a button and choose “Save link as…” to keep the file, or click to open it and
            press Ctrl/Cmd + S to save.
          </p>
        </div>
        {files.map((f) => (
          <div
            key={f.name}
            className="rounded-xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="flex items-start gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <f.icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <h2 className="font-medium leading-tight">{f.title}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{f.name}</p>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{f.description}</p>
                <a
                  href={f.href}
                  download={f.name}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <Download className="size-4" />
                  Download
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
