import { api } from "@/lib/api-client";
import { money, num, formatDate, qty } from "@/lib/format";
import type { InvoiceSettings, SystemSettings } from "@/hooks/use-settings";
import { toast } from "sonner";

export interface InvoiceDocInvoice {
  id: string;
  invoice_no: string;
  invoice_date: string;
  customer_id: string | null;
  vehicle_id: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  payment_status: string;
  notes: string | null;
}

export interface InvoiceDocItem {
  id: string;
  invoice_id: string;
  product_name: string;
  sku: string | null;
  quantity: number;
  sale_price: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  line_total: number;
}

export interface InvoiceDocLabor {
  id: string;
  invoice_id: string;
  description: string;
  amount: number;
}

export interface InvoiceDoc {
  invoice: InvoiceDocInvoice;
  items: InvoiceDocItem[];
  labor: InvoiceDocLabor[];
  customer: { name: string; phone: string | null; address: string | null; code: string | null } | null;
  vehicle: { name: string; registration_no: string | null; chassis_no: string | null; engine_no: string | null } | null;
}

function esc(v: unknown) {
  return String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

/** Loads everything needed to render full invoice documents for the given invoice ids. */
export async function fetchInvoiceDocs(ids: string[]): Promise<InvoiceDoc[]> {
  if (!ids.length) return [];
  const [{ data: invs, error: e1 }, { data: items, error: e2 }, { data: labor }] = await Promise.all([
    api.from("invoices").select("*").in("id", ids),
    api.from("invoice_items").select("*").in("invoice_id", ids),
    api.from("invoice_labor").select("*").in("invoice_id", ids).order("sort_order"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const invoices = (invs ?? []) as unknown as InvoiceDocInvoice[];
  const customerIds = [...new Set(invoices.map((i) => i.customer_id).filter(Boolean))] as string[];
  const vehicleIds = [...new Set(invoices.map((i) => i.vehicle_id).filter(Boolean))] as string[];
  const [{ data: customers }, { data: vehicles }] = await Promise.all([
    customerIds.length
      ? api.from("customers").select("id,name,phone,address,code").in("id", customerIds)
      : Promise.resolve({ data: [] as never[] }),
    vehicleIds.length
      ? api.from("customer_vehicles").select("id,name,registration_no,chassis_no,engine_no").in("id", vehicleIds)
      : Promise.resolve({ data: [] as never[] }),
  ]);

  const order = new Map(ids.map((id, i) => [id, i]));
  return invoices
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((invoice) => ({
      invoice,
      items: ((items ?? []) as unknown as InvoiceDocItem[]).filter((it) => it.invoice_id === invoice.id),
      labor: ((labor ?? []) as unknown as InvoiceDocLabor[]).filter((l) => l.invoice_id === invoice.id),
      customer: (customers ?? []).find((c: { id: string }) => c.id === invoice.customer_id) ?? null,
      vehicle: (vehicles ?? []).find((v: { id: string }) => v.id === invoice.vehicle_id) ?? null,
    })) as InvoiceDoc[];
}

function headerBlock(s: SystemSettings | null | undefined, c: InvoiceSettings, design: string) {
  const logo = c.show_logo && s?.logo_data ? `<img class="logo" src="${esc(s.logo_data)}" alt="" />` : "";
  const lines = [
    c.show_address ? s?.company_address : null,
    c.show_phone ? s?.company_phone : null,
    c.show_email ? s?.company_email : null,
    c.show_website ? s?.company_website : null,
    s?.tax_number ? `NTN: ${s.tax_number}` : null,
  ]
    .filter(Boolean)
    .map((l) => `<div>${esc(l)}</div>`)
    .join("");
  const name = esc(
    (c as unknown as { company_name_override?: string | null }).company_name_override || s?.company_name || "Invoice",
  );
  return `<div class="head ${esc(design)}">
    <div class="brandbox">${logo}<div><div class="cname">${name}</div><div class="cmeta">${lines}</div></div></div>
    <div class="doctitle">INVOICE</div>
  </div>`;
}

export function renderInvoiceHtml(
  doc: InvoiceDoc,
  s: SystemSettings | null | undefined,
  c: InvoiceSettings,
): string {
  const i = doc.invoice;
  const design = c.design || "classic";
  const showTax = c.show_tax && num(i.tax_amount) > 0;
  const showDisc = (c as unknown as { show_discount_column?: boolean }).show_discount_column !== false;
  const rows = doc.items
    .map(
      (it, idx) => `<tr>
      <td class="c">${idx + 1}</td>
      <td><div class="pname">${esc(it.product_name)}</div>${it.sku ? `<div class="psku">${esc(it.sku)}</div>` : ""}</td>
      <td class="r">${qty(it.quantity)}</td>
      <td class="r">${money(it.sale_price, { decimals: true })}</td>
      ${showDisc ? `<td class="r">${money(it.discount, { decimals: true })}</td>` : ""}
      ${showTax ? `<td class="r">${money(it.tax_amount, { decimals: true })}</td>` : ""}
      <td class="r b">${money(it.line_total, { decimals: true })}</td>
    </tr>`,
    )
    .join("");
  const span = 3 + (showDisc ? 1 : 0) + (showTax ? 1 : 0);
  const laborRows = (doc.labor ?? [])
    .map(
      (l, idx) => `<tr>
      <td class="c">${doc.items.length + idx + 1}</td>
      <td colspan="${span}"><div class="pname">${esc(l.description)}</div><div class="psku">Labour</div></td>
      <td class="r b">${money(l.amount, { decimals: true })}</td>
    </tr>`,
    )
    .join("");

  const meta = `<div class="meta">
      <div class="mbox">
        <div class="mlabel">Billed to</div>
        <div class="mval">${esc(doc.customer?.name ?? "Walk-in customer")}</div>
        ${doc.customer?.phone ? `<div class="msub">${esc(doc.customer.phone)}</div>` : ""}
        ${doc.customer?.address ? `<div class="msub">${esc(doc.customer.address)}</div>` : ""}
      </div>
      ${
        c.show_vehicle && doc.vehicle
          ? `<div class="mbox"><div class="mlabel">Vehicle</div><div class="mval">${esc(doc.vehicle.name)}</div>
             ${doc.vehicle.registration_no ? `<div class="msub">Reg: ${esc(doc.vehicle.registration_no)}</div>` : ""}
             ${doc.vehicle.chassis_no ? `<div class="msub">Chassis: ${esc(doc.vehicle.chassis_no)}</div>` : ""}
             ${doc.vehicle.engine_no ? `<div class="msub">Engine: ${esc(doc.vehicle.engine_no)}</div>` : ""}</div>`
          : ""
      }
      <div class="mbox r">
        <div class="mlabel">Invoice no</div>
        <div class="mval">${esc(i.invoice_no)}</div>
        <div class="msub">Date: ${esc(formatDate(i.invoice_date))}</div>
        <div class="msub">Status: ${esc(i.status === "cancelled" ? "Cancelled" : i.payment_status)}</div>
      </div>
    </div>`;

  const extras = c as unknown as {
    show_payment_info?: boolean;
    payment_info?: string | null;
    show_bank_details?: boolean;
    bank_details?: string | null;
    show_signature?: boolean;
    show_terms?: boolean;
  };

  return `<section class="sheet ${esc(design)}">
    ${headerBlock(s, c, design)}
    ${c.header_note ? `<div class="note">${esc(c.header_note)}</div>` : ""}
    ${meta}
    <table class="items">
      <thead><tr>
        <th class="c">#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th>
        ${showDisc ? `<th class="r">Disc</th>` : ""}${showTax ? `<th class="r">Tax</th>` : ""}<th class="r">Amount</th>
      </tr></thead>
      <tbody>${rows + laborRows || `<tr><td colspan="7" class="c">No items</td></tr>`}</tbody>
    </table>
    <div class="totals">
      <div class="tside">
        ${extras.show_payment_info && extras.payment_info ? `<div class="blk"><b>Payment</b><div>${esc(extras.payment_info)}</div></div>` : ""}
        ${extras.show_bank_details && extras.bank_details ? `<div class="blk"><b>Bank details</b><div>${esc(extras.bank_details)}</div></div>` : ""}
        ${extras.show_terms !== false && c.terms ? `<div class="blk"><b>Terms</b><div>${esc(c.terms)}</div></div>` : ""}
        ${i.notes ? `<div class="blk"><b>Notes</b><div>${esc(i.notes)}</div></div>` : ""}
      </div>
      <div class="tbox">
        <div class="trow"><span>Subtotal</span><span>${money(i.subtotal, { decimals: true })}</span></div>
        ${num((i as unknown as { labor_total?: number }).labor_total) > 0 ? `<div class="trow"><span>Incl. labour</span><span>${money((i as unknown as { labor_total?: number }).labor_total, { decimals: true })}</span></div>` : ""}
        <div class="trow"><span>Discount</span><span>-${money(i.discount, { decimals: true })}</span></div>
        ${showTax ? `<div class="trow"><span>Tax</span><span>${money(i.tax_amount, { decimals: true })}</span></div>` : ""}
        <div class="trow grand"><span>Total</span><span>${money(i.total, { decimals: true })}</span></div>
        <div class="trow"><span>Paid</span><span>${money(i.paid, { decimals: true })}</span></div>
        <div class="trow due"><span>Balance due</span><span>${money(i.due, { decimals: true })}</span></div>
      </div>
    </div>
    ${
      extras.show_signature !== false
        ? `<div class="signs"><div class="sig">Customer signature</div><div class="sig">Authorised signature</div></div>`
        : ""
    }
    ${c.footer_note ? `<div class="foot">${esc(c.footer_note)}</div>` : ""}
  </section>`;
}

function documentCss(paper: "A4" | "A5", accent: string) {
  return `
  @page { size: ${paper}; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f1f1f1; font-family: ui-sans-serif, system-ui, "Segoe UI", Arial, sans-serif; color:#14161a; }
  .sheet { background:#fff; width: ${paper === "A4" ? "190mm" : "128mm"}; min-height: ${paper === "A4" ? "277mm" : "190mm"};
    margin: 8mm auto; padding: 10mm; page-break-after: always; break-after: page; position:relative; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px;
    border-bottom:2px solid ${accent}; padding-bottom:10px; }
  .head.modern { background:linear-gradient(135deg, ${accent}1a, transparent); padding:12px; border-radius:10px; border-bottom:2px solid ${accent}; }
  .head.minimal { border-bottom:1px solid #d8d8d8; }
  .brandbox { display:flex; gap:10px; align-items:center; }
  .logo { height:46px; max-width:150px; object-fit:contain; }
  .cname { font-size:17px; font-weight:700; }
  .cmeta { font-size:10px; color:#5b6170; line-height:1.45; }
  .doctitle { font-size:20px; font-weight:800; letter-spacing:2px; color:${accent}; }
  .note { margin-top:8px; font-size:10.5px; color:#5b6170; }
  .meta { display:flex; gap:12px; justify-content:space-between; margin:12px 0; }
  .mbox { font-size:10.5px; flex:1; }
  .mbox.r { text-align:right; }
  .mlabel { text-transform:uppercase; letter-spacing:.6px; font-size:9px; color:#8b909c; }
  .mval { font-weight:600; font-size:12px; }
  .msub { color:#5b6170; }
  table.items { width:100%; border-collapse:collapse; margin-top:6px; font-size:10.5px; }
  table.items th { background:${accent}14; text-align:left; padding:7px 6px; border-bottom:1px solid ${accent}55; font-size:9.5px; text-transform:uppercase; letter-spacing:.5px; }
  table.items td { padding:6px; border-bottom:1px solid #ececec; vertical-align:top; }
  .r { text-align:right; } .c { text-align:center; } .b { font-weight:600; }
  .pname { font-weight:500; } .psku { color:#8b909c; font-size:9px; }
  .totals { display:flex; justify-content:space-between; gap:14px; margin-top:12px; }
  .tside { font-size:10px; color:#4b5162; max-width:58%; }
  .blk { margin-bottom:6px; } .blk b { display:block; font-size:9.5px; text-transform:uppercase; color:#8b909c; }
  .tbox { min-width:62mm; font-size:11px; }
  .trow { display:flex; justify-content:space-between; padding:3px 0; }
  .trow.grand { border-top:1px solid #ddd; border-bottom:1px solid #ddd; font-weight:700; font-size:12.5px; color:${accent}; }
  .trow.due { font-weight:600; }
  .signs { display:flex; justify-content:space-between; margin-top:26px; font-size:10px; color:#5b6170; }
  .sig { border-top:1px dashed #b9bcc5; padding-top:4px; width:60mm; text-align:center; }
  .foot { margin-top:14px; border-top:1px solid #eee; padding-top:6px; text-align:center; font-size:9.5px; color:#8b909c; }
  @media print { body { background:#fff; } .sheet { margin:0; box-shadow:none; width:auto; min-height:auto; } }
  `;
}

export interface PrintOptions {
  title?: string;
  paper?: "A4" | "A5";
  /** print => opens the print dialog (user can Save as PDF) */
  autoPrint?: boolean;
}

/** Opens a print window containing the real invoice documents (one page each). */
export function openInvoiceDocuments(
  docs: InvoiceDoc[],
  settings: SystemSettings | null | undefined,
  invoiceSettings: InvoiceSettings[] | undefined,
  opts: PrintOptions = {},
) {
  if (!docs.length) {
    toast.error("Nothing to print");
    return;
  }
  const paper = opts.paper ?? "A4";
  const conf =
    invoiceSettings?.find((x) => x.paper_size === paper) ??
    invoiceSettings?.[0] ??
    ({
      paper_size: paper,
      design: "classic",
      primary_color: "#c2830a",
      show_logo: true,
      show_address: true,
      show_phone: true,
      show_email: true,
      show_website: false,
      show_vehicle: true,
      show_tax: true,
      header_note: null,
      footer_note: null,
      terms: null,
    } as InvoiceSettings);

  const title = opts.title ?? (docs.length === 1 ? docs[0]!.invoice.invoice_no : `Invoices-${docs.length}`);
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${esc(title)}</title>
    <style>${documentCss(paper, conf.primary_color || "#c2830a")}</style></head>
    <body>${docs.map((d) => renderInvoiceHtml(d, settings, conf)).join("")}</body></html>`;

  const win = window.open("", "_blank", "width=1000,height=1200");
  if (!win) {
    toast.error("Allow pop-ups to download or print invoices");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  if (opts.autoPrint !== false) {
    setTimeout(() => {
      win.focus();
      win.print();
    }, 400);
  }
}

/** Convenience: fetch + open. Used by single and bulk invoice download/print. */
export async function downloadInvoicePdf(
  ids: string[],
  settings: SystemSettings | null | undefined,
  invoiceSettings: InvoiceSettings[] | undefined,
  opts: PrintOptions = {},
) {
  try {
    const docs = await fetchInvoiceDocs(ids);
    if (!docs.length) {
      toast.error("No invoices found");
      return;
    }
    openInvoiceDocuments(docs, settings, invoiceSettings, opts);
    toast.success(
      docs.length === 1 ? `Opening ${docs[0]!.invoice.invoice_no}` : `Opening ${docs.length} invoices — choose “Save as PDF”`,
    );
  } catch (e) {
    toast.error((e as Error).message);
  }
}
