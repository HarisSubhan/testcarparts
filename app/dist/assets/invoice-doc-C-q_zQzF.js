import{r as e}from"./use-auth-CVpwPDg-.js";import{i as t}from"./index-BS8oMbrz.js";import{t as n}from"./createLucideIcon-DHpO-UB9.js";import{a as r,i,o as a,t as o}from"./format-DSmuH5xq.js";var s=n(`file-down`,[[`path`,{d:`M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z`,key:`1oefj6`}],[`path`,{d:`M14 2v5a1 1 0 0 0 1 1h5`,key:`wfsgrz`}],[`path`,{d:`M12 18v-6`,key:`17g6i2`}],[`path`,{d:`m9 15 3 3 3-3`,key:`1npd3o`}]]);function c(e){return String(e??``).replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e])}async function l(t){if(!t.length)return[];let[{data:n,error:r},{data:i,error:a},{data:o}]=await Promise.all([e.from(`invoices`).select(`*`).in(`id`,t),e.from(`invoice_items`).select(`*`).in(`invoice_id`,t),e.from(`invoice_labor`).select(`*`).in(`invoice_id`,t).order(`sort_order`)]);if(r)throw r;if(a)throw a;let s=n??[],c=[...new Set(s.map(e=>e.customer_id).filter(Boolean))],l=[...new Set(s.map(e=>e.vehicle_id).filter(Boolean))],[{data:u},{data:d}]=await Promise.all([c.length?e.from(`customers`).select(`id,name,phone,address,code`).in(`id`,c):Promise.resolve({data:[]}),l.length?e.from(`customer_vehicles`).select(`id,name,registration_no,chassis_no,engine_no`).in(`id`,l):Promise.resolve({data:[]})]),f=new Map(t.map((e,t)=>[e,t]));return s.sort((e,t)=>(f.get(e.id)??0)-(f.get(t.id)??0)).map(e=>({invoice:e,items:(i??[]).filter(t=>t.invoice_id===e.id),labor:(o??[]).filter(t=>t.invoice_id===e.id),customer:(u??[]).find(t=>t.id===e.customer_id)??null,vehicle:(d??[]).find(t=>t.id===e.vehicle_id)??null}))}function u(e,t,n){let r=t.show_logo&&e?.logo_data?`<img class="logo" src="${c(e.logo_data)}" alt="" />`:``,i=[t.show_address?e?.company_address:null,t.show_phone?e?.company_phone:null,t.show_email?e?.company_email:null,t.show_website?e?.company_website:null,e?.tax_number?`NTN: ${e.tax_number}`:null].filter(Boolean).map(e=>`<div>${c(e)}</div>`).join(``),a=c(t.company_name_override||e?.company_name||`Invoice`);return`<div class="head ${c(n)}">
    <div class="brandbox">${r}<div><div class="cname">${a}</div><div class="cmeta">${i}</div></div></div>
    <div class="doctitle">INVOICE</div>
  </div>`}function d(e,t,n){let s=e.invoice,l=n.design||`classic`,d=n.show_tax&&r(s.tax_amount)>0,f=n.show_discount_column!==!1,p=e.items.map((e,t)=>`<tr>
      <td class="c">${t+1}</td>
      <td><div class="pname">${c(e.product_name)}</div>${e.sku?`<div class="psku">${c(e.sku)}</div>`:``}</td>
      <td class="r">${a(e.quantity)}</td>
      <td class="r">${i(e.sale_price,{decimals:!0})}</td>
      ${f?`<td class="r">${i(e.discount,{decimals:!0})}</td>`:``}
      ${d?`<td class="r">${i(e.tax_amount,{decimals:!0})}</td>`:``}
      <td class="r b">${i(e.line_total,{decimals:!0})}</td>
    </tr>`).join(``),m=3+ +!!f+ +!!d,h=(e.labor??[]).map((t,n)=>`<tr>
      <td class="c">${e.items.length+n+1}</td>
      <td colspan="${m}"><div class="pname">${c(t.description)}</div><div class="psku">Labour</div></td>
      <td class="r b">${i(t.amount,{decimals:!0})}</td>
    </tr>`).join(``),g=`<div class="meta">
      <div class="mbox">
        <div class="mlabel">Billed to</div>
        <div class="mval">${c(e.customer?.name??`Walk-in customer`)}</div>
        ${e.customer?.phone?`<div class="msub">${c(e.customer.phone)}</div>`:``}
        ${e.customer?.address?`<div class="msub">${c(e.customer.address)}</div>`:``}
      </div>
      ${n.show_vehicle&&e.vehicle?`<div class="mbox"><div class="mlabel">Vehicle</div><div class="mval">${c(e.vehicle.name)}</div>
             ${e.vehicle.registration_no?`<div class="msub">Reg: ${c(e.vehicle.registration_no)}</div>`:``}
             ${e.vehicle.chassis_no?`<div class="msub">Chassis: ${c(e.vehicle.chassis_no)}</div>`:``}
             ${e.vehicle.engine_no?`<div class="msub">Engine: ${c(e.vehicle.engine_no)}</div>`:``}</div>`:``}
      <div class="mbox r">
        <div class="mlabel">Invoice no</div>
        <div class="mval">${c(s.invoice_no)}</div>
        <div class="msub">Date: ${c(o(s.invoice_date))}</div>
        <div class="msub">Status: ${c(s.status===`cancelled`?`Cancelled`:s.payment_status)}</div>
      </div>
    </div>`,_=n;return`<section class="sheet ${c(l)}">
    ${u(t,n,l)}
    ${n.header_note?`<div class="note">${c(n.header_note)}</div>`:``}
    ${g}
    <table class="items">
      <thead><tr>
        <th class="c">#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th>
        ${f?`<th class="r">Disc</th>`:``}${d?`<th class="r">Tax</th>`:``}<th class="r">Amount</th>
      </tr></thead>
      <tbody>${p+h||`<tr><td colspan="7" class="c">No items</td></tr>`}</tbody>
    </table>
    <div class="totals">
      <div class="tside">
        ${_.show_payment_info&&_.payment_info?`<div class="blk"><b>Payment</b><div>${c(_.payment_info)}</div></div>`:``}
        ${_.show_bank_details&&_.bank_details?`<div class="blk"><b>Bank details</b><div>${c(_.bank_details)}</div></div>`:``}
        ${_.show_terms!==!1&&n.terms?`<div class="blk"><b>Terms</b><div>${c(n.terms)}</div></div>`:``}
        ${s.notes?`<div class="blk"><b>Notes</b><div>${c(s.notes)}</div></div>`:``}
      </div>
      <div class="tbox">
        <div class="trow"><span>Subtotal</span><span>${i(s.subtotal,{decimals:!0})}</span></div>
        ${r(s.labor_total)>0?`<div class="trow"><span>Incl. labour</span><span>${i(s.labor_total,{decimals:!0})}</span></div>`:``}
        <div class="trow"><span>Discount</span><span>-${i(s.discount,{decimals:!0})}</span></div>
        ${d?`<div class="trow"><span>Tax</span><span>${i(s.tax_amount,{decimals:!0})}</span></div>`:``}
        <div class="trow grand"><span>Total</span><span>${i(s.total,{decimals:!0})}</span></div>
        <div class="trow"><span>Paid</span><span>${i(s.paid,{decimals:!0})}</span></div>
        <div class="trow due"><span>Balance due</span><span>${i(s.due,{decimals:!0})}</span></div>
      </div>
    </div>
    ${_.show_signature===!1?``:`<div class="signs"><div class="sig">Customer signature</div><div class="sig">Authorised signature</div></div>`}
    ${n.footer_note?`<div class="foot">${c(n.footer_note)}</div>`:``}
  </section>`}function f(e,t){return`
  @page { size: ${e}; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f1f1f1; font-family: ui-sans-serif, system-ui, "Segoe UI", Arial, sans-serif; color:#14161a; }
  .sheet { background:#fff; width: ${e===`A4`?`190mm`:`128mm`}; min-height: ${e===`A4`?`277mm`:`190mm`};
    margin: 8mm auto; padding: 10mm; page-break-after: always; break-after: page; position:relative; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px;
    border-bottom:2px solid ${t}; padding-bottom:10px; }
  .head.modern { background:linear-gradient(135deg, ${t}1a, transparent); padding:12px; border-radius:10px; border-bottom:2px solid ${t}; }
  .head.minimal { border-bottom:1px solid #d8d8d8; }
  .brandbox { display:flex; gap:10px; align-items:center; }
  .logo { height:46px; max-width:150px; object-fit:contain; }
  .cname { font-size:17px; font-weight:700; }
  .cmeta { font-size:10px; color:#5b6170; line-height:1.45; }
  .doctitle { font-size:20px; font-weight:800; letter-spacing:2px; color:${t}; }
  .note { margin-top:8px; font-size:10.5px; color:#5b6170; }
  .meta { display:flex; gap:12px; justify-content:space-between; margin:12px 0; }
  .mbox { font-size:10.5px; flex:1; }
  .mbox.r { text-align:right; }
  .mlabel { text-transform:uppercase; letter-spacing:.6px; font-size:9px; color:#8b909c; }
  .mval { font-weight:600; font-size:12px; }
  .msub { color:#5b6170; }
  table.items { width:100%; border-collapse:collapse; margin-top:6px; font-size:10.5px; }
  table.items th { background:${t}14; text-align:left; padding:7px 6px; border-bottom:1px solid ${t}55; font-size:9.5px; text-transform:uppercase; letter-spacing:.5px; }
  table.items td { padding:6px; border-bottom:1px solid #ececec; vertical-align:top; }
  .r { text-align:right; } .c { text-align:center; } .b { font-weight:600; }
  .pname { font-weight:500; } .psku { color:#8b909c; font-size:9px; }
  .totals { display:flex; justify-content:space-between; gap:14px; margin-top:12px; }
  .tside { font-size:10px; color:#4b5162; max-width:58%; }
  .blk { margin-bottom:6px; } .blk b { display:block; font-size:9.5px; text-transform:uppercase; color:#8b909c; }
  .tbox { min-width:62mm; font-size:11px; }
  .trow { display:flex; justify-content:space-between; padding:3px 0; }
  .trow.grand { border-top:1px solid #ddd; border-bottom:1px solid #ddd; font-weight:700; font-size:12.5px; color:${t}; }
  .trow.due { font-weight:600; }
  .signs { display:flex; justify-content:space-between; margin-top:26px; font-size:10px; color:#5b6170; }
  .sig { border-top:1px dashed #b9bcc5; padding-top:4px; width:60mm; text-align:center; }
  .foot { margin-top:14px; border-top:1px solid #eee; padding-top:6px; text-align:center; font-size:9.5px; color:#8b909c; }
  @media print { body { background:#fff; } .sheet { margin:0; box-shadow:none; width:auto; min-height:auto; } }
  `}function p(e,n,r,i={}){if(!e.length){t.error(`Nothing to print`);return}let a=i.paper??`A4`,o=r?.find(e=>e.paper_size===a)??r?.[0]??{paper_size:a,design:`classic`,primary_color:`#c2830a`,show_logo:!0,show_address:!0,show_phone:!0,show_email:!0,show_website:!1,show_vehicle:!0,show_tax:!0,header_note:null,footer_note:null,terms:null},s=`<!doctype html><html><head><meta charset="utf-8" /><title>${c(i.title??(e.length===1?e[0].invoice.invoice_no:`Invoices-${e.length}`))}</title>
    <style>${f(a,o.primary_color||`#c2830a`)}</style></head>
    <body>${e.map(e=>d(e,n,o)).join(``)}</body></html>`,l=window.open(``,`_blank`,`width=1000,height=1200`);if(!l){t.error(`Allow pop-ups to download or print invoices`);return}l.document.open(),l.document.write(s),l.document.close(),i.autoPrint!==!1&&setTimeout(()=>{l.focus(),l.print()},400)}async function m(e,n,r,i={}){try{let a=await l(e);if(!a.length){t.error(`No invoices found`);return}p(a,n,r,i),t.success(a.length===1?`Opening ${a[0].invoice.invoice_no}`:`Opening ${a.length} invoices — choose “Save as PDF”`)}catch(e){t.error(e.message)}}export{s as n,m as t};