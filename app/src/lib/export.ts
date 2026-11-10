import { toast } from "sonner";

export type Column<T> = { key: string; label: string; value: (row: T) => string | number | null | undefined };

function escapeCsv(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T>(rows: T[], columns: Column<T>[]) {
  const head = columns.map((c) => escapeCsv(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => escapeCsv(c.value(r))).join(",")).join("\n");
  return `${head}\n${body}`;
}

export function downloadCsv<T>(filename: string, rows: T[], columns: Column<T>[]) {
  if (!rows.length) {
    toast.error("Nothing to export");
    return;
  }
  downloadText(`${filename}.csv`, toCsv(rows, columns), "text/csv;charset=utf-8;");
  toast.success(`Exported ${rows.length} rows`);
}

export function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob(["\ufeff" + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTemplate(filename: string, headers: string[], sample: string[][] = []) {
  const content = [headers.join(","), ...sample.map((r) => r.join(","))].join("\n");
  downloadText(`${filename}.csv`, content, "text/csv;charset=utf-8;");
}

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsv(text: string): ParsedCsv {
  const clean = text.replace(/^\ufeff/, "").replace(/\r\n/g, "\n").trim();
  if (!clean) return { headers: [], rows: [] };
  const lines: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cur.push(field);
      field = "";
    } else if (ch === "\n") {
      cur.push(field);
      lines.push(cur);
      cur = [];
      field = "";
    } else field += ch;
  }
  cur.push(field);
  lines.push(cur);
  const headers = (lines.shift() ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const rows = lines
    .filter((l) => l.some((c) => c.trim() !== ""))
    .map((l) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = (l[i] ?? "").trim();
      });
      return obj;
    });
  return { headers, rows };
}

/** Opens the browser print dialog for the element (also used to save as PDF). */
export function printElement(elementId: string, title = "Document") {
  const el = document.getElementById(elementId);
  if (!el) {
    toast.error("Nothing to print");
    return;
  }
  const win = window.open("", "_blank", "width=1000,height=1200");
  if (!win) {
    toast.error("Allow pop-ups to print");
    return;
  }
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((n) => n.outerHTML)
    .join("");
  const isDark = document.documentElement.classList.contains("dark");
  const accent = document.documentElement.dataset["accent"] ?? "cyan";
  win.document.write(
    `<!doctype html><html data-accent="${accent}" class="${isDark ? "" : ""}"><head><title>${title}</title>${styles}</head><body style="background:#fff"><div style="padding:0">${el.innerHTML}</div></body></html>`,
  );
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 450);
}
