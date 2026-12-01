-- See output/003_business_routines.sql for the full documented source.
-- Port of MySQL procedures (003_routines, 006_purchase_integrity, 008_invoice_labor):
-- next_invoice_no, create_invoice, cancel_invoice, receive_customer_payment,
-- create_purchase, cancel_purchase, pay_supplier, generate_split_invoices.
-- DUE INVARIANT enforced: due = GREATEST(total - paid, 0); per-line discounts;
-- labour charges; FIFO payment allocation; permission checks via has_permission().

CREATE OR REPLACE FUNCTION next_invoice_no() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_prefix text;
BEGIN
  SELECT COALESCE(NULLIF(s.invoice_prefix, ''), 'INV') INTO v_prefix FROM system_settings s WHERE s.id = 1;
  RETURN COALESCE(v_prefix, 'INV') || '-' || to_char(now(), 'YYYY') || '-' || lpad(next_val('invoice_no_seq')::text, 6, '0');
END $$;

CREATE OR REPLACE FUNCTION create_invoice(p_uid uuid, payload jsonb)
RETURNS TABLE (id uuid, invoice_no text, total numeric, due numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inv_id uuid; v_no text;
  v_sub numeric(14,2) := 0; v_tax numeric(14,2) := 0;
  v_disc numeric(14,2); v_total numeric(14,2); v_paid numeric(14,2);
  v_taxen boolean; v_cust uuid; v_date date; v_labor numeric(14,2) := 0;
  n int; i int; nl int; j int;
  r jsonb;
  pname text; psku text; pqty numeric(14,2); pcost numeric(14,2); pprice numeric(14,2); ptax numeric(6,3);
  q numeric(14,2); price numeric(14,2); ldisc numeric(14,2); trate numeric(6,3); ltax numeric(14,2); ltotal numeric(14,2);
  lab_desc text; lab_amt numeric(14,2);
BEGIN
  IF NOT has_permission(p_uid, 'invoices', 'create') THEN
    RAISE EXCEPTION 'Permission denied: invoices.create';
  END IF;

  n := COALESCE(jsonb_array_length(payload->'items'), 0);
  nl := COALESCE(jsonb_array_length(payload->'labor'), 0);
  IF n = 0 AND nl = 0 THEN
    RAISE EXCEPTION 'Invoice must contain at least one item or labour charge';
  END IF;

  v_disc  := COALESCE(NULLIF(payload->>'discount', '')::numeric, 0);
  v_paid  := COALESCE(NULLIF(payload->>'paid', '')::numeric, 0);
  v_taxen := COALESCE(NULLIF(payload->>'tax_enabled', '') IN ('true', '1', 't', 'yes'), false);
  v_cust  := NULLIF(payload->>'customer_id', '')::uuid;
  v_date  := COALESCE(NULLIF(payload->>'invoice_date', '')::date, CURRENT_DATE);
  v_inv_id := gen_random_uuid();
  v_no    := next_invoice_no();

  INSERT INTO invoices (id, invoice_no, customer_id, vehicle_id, invoice_date, tax_enabled, discount, notes, user_id)
  VALUES (v_inv_id, v_no, v_cust, NULLIF(payload->>'vehicle_id', '')::uuid, v_date, v_taxen, v_disc, payload->>'notes', p_uid);

  i := 0;
  WHILE i < n LOOP
    r := payload->'items'->i;

    SELECT p.name, p.sku, p.quantity, p.cost_price, p.sale_price, p.tax_rate
      INTO pname, psku, pqty, pcost, pprice, ptax
      FROM products p WHERE p.id = (r->>'product_id')::uuid FOR UPDATE;
    IF pname IS NULL THEN RAISE EXCEPTION 'Product not found'; END IF;

    q := NULLIF(r->>'quantity', '')::numeric;
    IF q IS NULL OR q <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    IF pqty < q THEN RAISE EXCEPTION 'Insufficient stock'; END IF;

    price := COALESCE(NULLIF(r->>'sale_price', '')::numeric, pprice);
    ldisc := COALESCE(NULLIF(r->>'discount', '')::numeric, 0);
    IF ldisc < 0 THEN ldisc := 0; END IF;
    IF ldisc > ROUND(q * price, 2) THEN ldisc := ROUND(q * price, 2); END IF;
    trate := CASE WHEN v_taxen THEN COALESCE(NULLIF(r->>'tax_rate', '')::numeric, ptax) ELSE 0 END;

    ltax   := ROUND(((q * price) - ldisc) * trate / 100.0, 2);
    ltotal := ROUND((q * price) - ldisc + ltax, 2);
    v_sub  := v_sub + ROUND(q * price, 2) - ldisc;
    v_tax  := v_tax + ltax;

    INSERT INTO invoice_items (id, invoice_id, product_id, product_name, sku, quantity, sale_price, discount, tax_rate, tax_amount, line_total)
    VALUES (gen_random_uuid(), v_inv_id, (r->>'product_id')::uuid, pname, psku, q, price, ldisc, trate, ltax, ltotal);

    INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
    VALUES (gen_random_uuid(), (r->>'product_id')::uuid, 'sale', -q, pcost, v_no, v_inv_id, p_uid, 'Sale invoice');

    i := i + 1;
  END LOOP;

  j := 0;
  WHILE j < nl LOOP
    r := payload->'labor'->j;
    lab_desc := COALESCE(btrim(COALESCE(r->>'description', '')), 'Labour');
    lab_amt  := COALESCE(NULLIF(r->>'amount', '')::numeric, 0);
    IF lab_amt < 0 THEN RAISE EXCEPTION 'Labour amount cannot be negative'; END IF;
    IF lab_amt > 0 THEN
      INSERT INTO invoice_labor (id, invoice_id, description, amount, sort_order)
      VALUES (gen_random_uuid(), v_inv_id, lab_desc, ROUND(lab_amt, 2), j);
      v_labor := v_labor + ROUND(lab_amt, 2);
    END IF;
    j := j + 1;
  END LOOP;
  v_sub := v_sub + v_labor;

  v_total := ROUND(v_sub - v_disc + v_tax, 2);
  IF v_paid > v_total THEN v_paid := v_total; END IF;
  IF v_paid < 0 THEN v_paid := 0; END IF;

  UPDATE invoices SET
    subtotal = v_sub, labor_total = v_labor, tax_amount = v_tax, total = v_total, paid = v_paid,
    due = GREATEST(v_total - v_paid, 0),
    payment_status = CASE WHEN v_paid >= v_total THEN 'paid' WHEN v_paid > 0 THEN 'partial' ELSE 'due' END
  WHERE invoices.id = v_inv_id;

  IF v_cust IS NOT NULL THEN
    INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, debit)
    VALUES (gen_random_uuid(), v_cust, v_date, 'invoice', v_inv_id, v_no, 'Sales invoice', v_total);

    IF v_paid > 0 THEN
      INSERT INTO payments (id, customer_id, invoice_id, amount, payment_date, method, bank_account_id, reference, user_id)
      VALUES (gen_random_uuid(), v_cust, v_inv_id, v_paid, v_date, 'cash', NULL, v_no, p_uid);
      INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
      VALUES (gen_random_uuid(), v_cust, v_date, 'payment', v_inv_id, v_no, 'Payment received', v_paid);
    END IF;
  END IF;

  PERFORM log_audit(p_uid, 'create', 'invoices', v_no, 'Invoice created, total ' || v_total::text);

  RETURN QUERY SELECT v_inv_id, v_no, v_total, GREATEST(v_total - v_paid, 0);
END $$;

CREATE OR REPLACE FUNCTION cancel_invoice(p_uid uuid, _invoice_id uuid, _reason text)
RETURNS TABLE (ok int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_status text; v_no text; v_cust uuid;
  v_total numeric(14,2); v_paid numeric(14,2);
BEGIN
  IF NOT has_permission(p_uid, 'invoices', 'cancel') THEN
    RAISE EXCEPTION 'Permission denied: invoices.cancel';
  END IF;

  SELECT i.status, i.invoice_no, i.customer_id, i.total, i.paid
    INTO v_status, v_no, v_cust, v_total, v_paid
    FROM invoices i WHERE i.id = _invoice_id FOR UPDATE;
  IF v_no IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_status = 'cancelled' THEN RAISE EXCEPTION 'Invoice already cancelled'; END IF;

  INSERT INTO stock_transactions (id, product_id, type, quantity, reference, ref_id, user_id, note)
  SELECT gen_random_uuid(), ii.product_id, 'cancel_reverse', ii.quantity, v_no, _invoice_id, p_uid, 'Invoice cancelled'
    FROM invoice_items ii
   WHERE ii.invoice_id = _invoice_id AND ii.product_id IS NOT NULL;

  IF v_cust IS NOT NULL THEN
    INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
    VALUES (gen_random_uuid(), v_cust, CURRENT_DATE, 'invoice_cancel', _invoice_id, v_no, 'Invoice cancelled', v_total);
    IF v_paid > 0 THEN
      INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, debit)
      VALUES (gen_random_uuid(), v_cust, CURRENT_DATE, 'refund', _invoice_id, v_no, 'Payment reversed on cancellation', v_paid);
    END IF;
  END IF;

  UPDATE invoices SET
    status = 'cancelled', due = 0,
    notes = concat(COALESCE(invoices.notes, ''), ' | Cancelled: ', COALESCE(NULLIF(_reason, ''), 'n/a'))
  WHERE invoices.id = _invoice_id;

  PERFORM log_audit(p_uid, 'cancel', 'invoices', v_no, _reason);
  RETURN QUERY SELECT 1;
END $$;

CREATE OR REPLACE FUNCTION receive_customer_payment(p_uid uuid, payload jsonb)
RETURNS TABLE (ok int, payment_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_cust uuid; amt numeric(14,2); pdate date;
  inv uuid; payid uuid;
  remaining numeric(14,2); app numeric(14,2);
  r record;
BEGIN
  IF NOT has_permission(p_uid, 'invoices', 'payment') THEN
    RAISE EXCEPTION 'Permission denied: invoices.payment';
  END IF;

  v_cust := NULLIF(payload->>'customer_id', '')::uuid;
  amt    := NULLIF(payload->>'amount', '')::numeric;
  pdate  := COALESCE(NULLIF(payload->>'payment_date', '')::date, CURRENT_DATE);
  inv    := NULLIF(payload->>'invoice_id', '')::uuid;
  IF v_cust IS NULL THEN RAISE EXCEPTION 'Customer is required'; END IF;
  IF amt IS NULL OR amt <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  payid := gen_random_uuid();
  INSERT INTO payments (id, customer_id, invoice_id, amount, payment_date, method, bank_account_id, reference, notes, user_id)
  VALUES (payid, v_cust, inv, amt, pdate, 'cash', NULL,
          payload->>'reference', payload->>'notes', p_uid);

  INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
  VALUES (gen_random_uuid(), v_cust, pdate, 'payment', payid, payload->>'reference',
          COALESCE(payload->>'notes', 'Due payment received'), amt);

  IF inv IS NOT NULL THEN
    UPDATE invoices SET
      paid = invoices.paid + amt,
      due = GREATEST(invoices.total - (invoices.paid + amt), 0),
      payment_status = CASE
        WHEN invoices.paid + amt >= invoices.total THEN 'paid'
        WHEN invoices.paid + amt > 0 THEN 'partial'
        ELSE 'due' END
    WHERE invoices.id = inv;
  ELSE
    remaining := amt;
    FOR r IN
      SELECT iv.id, iv.due FROM invoices iv
       WHERE iv.customer_id = v_cust AND iv.status = 'completed' AND iv.due > 0
       ORDER BY iv.invoice_date, iv.created_at
    LOOP
      EXIT WHEN remaining <= 0;
      app := LEAST(remaining, r.due);
      UPDATE invoices SET
        paid = invoices.paid + app,
        due = GREATEST(invoices.due - app, 0),
        payment_status = CASE WHEN invoices.due - app <= 0 THEN 'paid' ELSE 'partial' END
      WHERE invoices.id = r.id;
      remaining := remaining - app;
    END LOOP;
  END IF;

  PERFORM log_audit(p_uid, 'payment', 'invoices', payload->>'reference', 'Payment received ' || amt::text);
  RETURN QUERY SELECT 1, payid;
END $$;

CREATE OR REPLACE FUNCTION create_purchase(p_uid uuid, payload jsonb)
RETURNS TABLE (id uuid, purchase_no text, total numeric, due numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pur_id uuid; v_no text; v_sup uuid;
  v_sub numeric(14,2) := 0; v_tax numeric(14,2) := 0;
  v_disc numeric(14,2); v_total numeric(14,2); v_paid numeric(14,2);
  payid uuid; v_date date;
  n int; i int;
  r jsonb;
  pname text; pbrand uuid; pcost numeric(14,2);
  q numeric(14,2); cost numeric(14,2); trate numeric(6,3);
  ltax numeric(14,2); ltotal numeric(14,2);
BEGIN
  IF NOT has_permission(p_uid, 'purchases', 'create') THEN
    RAISE EXCEPTION 'Permission denied: purchases.create';
  END IF;

  n := COALESCE(jsonb_array_length(payload->'items'), 0);
  IF n = 0 THEN RAISE EXCEPTION 'Purchase must contain at least one item'; END IF;

  v_disc := COALESCE(NULLIF(payload->>'discount', '')::numeric, 0);
  v_paid := COALESCE(NULLIF(payload->>'paid', '')::numeric, 0);
  v_sup  := NULLIF(payload->>'supplier_id', '')::uuid;
  v_date := COALESCE(NULLIF(payload->>'purchase_date', '')::date, CURRENT_DATE);
  v_pur_id := gen_random_uuid();

  INSERT INTO purchases (id, supplier_id, purchase_date, reference, discount, notes, user_id)
  VALUES (v_pur_id, v_sup, v_date, payload->>'reference', v_disc, payload->>'notes', p_uid)
  RETURNING purchases.purchase_no INTO v_no;

  i := 0;
  WHILE i < n LOOP
    r := payload->'items'->i;

    SELECT p.name, p.brand_id, p.cost_price INTO pname, pbrand, pcost
      FROM products p WHERE p.id = (r->>'product_id')::uuid FOR UPDATE;
    IF pname IS NULL THEN RAISE EXCEPTION 'Product not found'; END IF;

    q := NULLIF(r->>'quantity', '')::numeric;
    IF q IS NULL OR q <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;

    cost  := COALESCE(NULLIF(r->>'cost_price', '')::numeric, pcost);
    trate := COALESCE(NULLIF(r->>'tax_rate', '')::numeric, 0);
    ltax   := ROUND(q * cost * trate / 100.0, 2);
    ltotal := ROUND(q * cost + ltax, 2);
    v_sub  := v_sub + ROUND(q * cost, 2);
    v_tax  := v_tax + ltax;

    INSERT INTO purchase_items (id, purchase_id, product_id, brand_id, quantity, cost_price, tax_rate, tax_amount, line_total)
    VALUES (gen_random_uuid(), v_pur_id, (r->>'product_id')::uuid, pbrand, q, cost, trate, ltax, ltotal);

    INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
    VALUES (gen_random_uuid(), (r->>'product_id')::uuid, 'purchase', q, cost, v_no, v_pur_id, p_uid, 'Stock purchase');

    IF cost > 0 THEN UPDATE products SET cost_price = cost WHERE products.id = (r->>'product_id')::uuid; END IF;
    i := i + 1;
  END LOOP;

  v_total := ROUND(v_sub - v_disc + v_tax, 2);
  IF v_paid > v_total THEN v_paid := v_total; END IF;
  IF v_paid < 0 THEN v_paid := 0; END IF;

  UPDATE purchases SET
    subtotal = v_sub, tax_amount = v_tax, total = v_total, paid = v_paid,
    due = GREATEST(v_total - v_paid, 0),
    payment_status = CASE WHEN v_paid >= v_total THEN 'paid' WHEN v_paid > 0 THEN 'partial' ELSE 'due' END
  WHERE purchases.id = v_pur_id;

  IF v_sup IS NOT NULL THEN
    INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, credit)
    VALUES (gen_random_uuid(), v_sup, v_date, 'purchase', v_pur_id, v_no, 'Purchase', v_total);
    IF v_paid > 0 THEN
      payid := gen_random_uuid();
      INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, method, bank_account_id, reference, user_id)
      VALUES (payid, v_sup, v_pur_id, v_paid, v_date, 'cash', NULL, v_no, p_uid);
      INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
      VALUES (gen_random_uuid(), v_sup, v_date, 'payment', payid, v_no, 'Payment to supplier', v_paid);
    END IF;
  END IF;

  PERFORM log_audit(p_uid, 'create', 'purchases', v_no, 'Purchase total ' || v_total::text);

  RETURN QUERY SELECT v_pur_id, v_no, v_total, GREATEST(v_total - v_paid, 0);
END $$;

CREATE OR REPLACE FUNCTION pay_supplier(p_uid uuid, payload jsonb)
RETURNS TABLE (ok int, payment_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sup uuid; amt numeric(14,2); pdate date;
  v_purchase uuid; payid uuid;
  selected_due numeric(14,2);
  remaining numeric(14,2); app numeric(14,2);
  r record;
BEGIN
  IF NOT has_permission(p_uid, 'purchases', 'payment') THEN
    RAISE EXCEPTION 'Permission denied: purchases.payment';
  END IF;

  v_sup := NULLIF(payload->>'supplier_id', '')::uuid;
  v_purchase := NULLIF(payload->>'purchase_id', '')::uuid;
  amt   := NULLIF(payload->>'amount', '')::numeric;
  pdate := COALESCE(NULLIF(payload->>'payment_date', '')::date, CURRENT_DATE);
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Supplier is required'; END IF;
  IF amt IS NULL OR amt <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  IF v_purchase IS NOT NULL THEN
    SELECT pu.due INTO selected_due FROM purchases pu
     WHERE pu.id = v_purchase AND pu.supplier_id = v_sup AND pu.status = 'completed' FOR UPDATE;
    IF selected_due IS NULL THEN RAISE EXCEPTION 'Purchase not found for this supplier'; END IF;
    IF amt > selected_due THEN RAISE EXCEPTION 'Payment cannot exceed the purchase balance'; END IF;
  END IF;

  payid := gen_random_uuid();
  INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, method, bank_account_id, reference, notes, user_id)
  VALUES (payid, v_sup, v_purchase, amt, pdate, 'cash', NULL,
          payload->>'reference', payload->>'notes', p_uid);

  INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
  VALUES (gen_random_uuid(), v_sup, pdate, 'payment', payid, payload->>'reference',
          COALESCE(payload->>'notes', 'Payment to supplier'), amt);

  IF v_purchase IS NOT NULL THEN
    UPDATE purchases SET
      paid = purchases.paid + amt,
      due = GREATEST(purchases.due - amt, 0),
      payment_status = CASE WHEN purchases.due - amt <= 0 THEN 'paid' ELSE 'partial' END
    WHERE purchases.id = v_purchase;
  ELSE
    remaining := amt;
    FOR r IN
      SELECT pu.id, pu.due FROM purchases pu
       WHERE pu.supplier_id = v_sup AND pu.status = 'completed' AND pu.due > 0
       ORDER BY pu.purchase_date, pu.created_at
    LOOP
      EXIT WHEN remaining <= 0;
      app := LEAST(remaining, r.due);
      UPDATE purchases SET
        paid = purchases.paid + app,
        due = GREATEST(purchases.due - app, 0),
        payment_status = CASE WHEN purchases.due - app <= 0 THEN 'paid' ELSE 'partial' END
      WHERE purchases.id = r.id;
      remaining := remaining - app;
    END LOOP;
  END IF;

  PERFORM log_audit(p_uid, 'payment', 'purchases', payload->>'reference', 'Supplier payment ' || amt::text);
  RETURN QUERY SELECT 1, payid;
END $$;

CREATE OR REPLACE FUNCTION cancel_purchase(p_uid uuid, _purchase_id uuid, _reason text)
RETURNS TABLE (ok int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_no text; v_status text;
  v_sup uuid; v_total numeric(14,2); v_paid numeric(14,2);
BEGIN
  IF NOT has_permission(p_uid, 'purchases', 'delete') THEN
    RAISE EXCEPTION 'Permission denied: purchases.delete';
  END IF;

  SELECT pu.purchase_no, pu.status, pu.supplier_id, pu.total, pu.paid
    INTO v_no, v_status, v_sup, v_total, v_paid
    FROM purchases pu WHERE pu.id = _purchase_id FOR UPDATE;
  IF v_no IS NULL THEN RAISE EXCEPTION 'Purchase not found'; END IF;
  IF v_status = 'cancelled' THEN RAISE EXCEPTION 'Purchase already cancelled'; END IF;

  INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
  SELECT gen_random_uuid(), pi.product_id, 'cancel_reverse', -pi.quantity, pi.cost_price, v_no, _purchase_id, p_uid, 'Purchase cancelled'
    FROM purchase_items pi WHERE pi.purchase_id = _purchase_id;

  IF v_sup IS NOT NULL THEN
    INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
    VALUES (gen_random_uuid(), v_sup, CURRENT_DATE, 'purchase_cancel', _purchase_id, v_no, 'Purchase cancelled', v_total);
    IF v_paid > 0 THEN
      INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, credit)
      VALUES (gen_random_uuid(), v_sup, CURRENT_DATE, 'payment_reverse', _purchase_id, v_no, 'Payment reversed on purchase cancellation', v_paid);
    END IF;
  END IF;

  UPDATE purchases SET
    status = 'cancelled', due = 0,
    notes = concat(COALESCE(purchases.notes, ''),
                   CASE WHEN COALESCE(purchases.notes, '') = '' THEN '' ELSE ' | ' END,
                   'Cancelled: ', COALESCE(NULLIF(_reason, ''), 'n/a'))
  WHERE purchases.id = _purchase_id;

  PERFORM log_audit(p_uid, 'cancel', 'purchases', v_no, _reason);
  RETURN QUERY SELECT 1;
END $$;

CREATE OR REPLACE FUNCTION generate_split_invoices(p_uid uuid, _invoice_id uuid, _count int)
RETURNS TABLE (ok int, count int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s_cust uuid; s_veh uuid; s_date date; s_taxen boolean; s_no text;
  total_units numeric(14,2); i int; created int := 0;
  alloc numeric(14,2); remaining numeric(14,2);
  r record; tid uuid;
  v_ids uuid[];
BEGIN
  IF NOT has_permission(p_uid, 'invoices', 'create') THEN
    RAISE EXCEPTION 'Permission denied: invoices.create';
  END IF;
  IF _count < 2 THEN RAISE EXCEPTION 'Choose at least 2 invoices'; END IF;

  SELECT iv.customer_id, iv.vehicle_id, iv.invoice_date, iv.tax_enabled, iv.invoice_no
    INTO s_cust, s_veh, s_date, s_taxen, s_no
    FROM invoices iv WHERE iv.id = _invoice_id;
  IF s_no IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;

  SELECT COALESCE(SUM(ii.quantity), 0) INTO total_units FROM invoice_items ii WHERE ii.invoice_id = _invoice_id;
  IF total_units < _count THEN RAISE EXCEPTION 'Not enough item units to split'; END IF;

  v_ids := array_fill(NULL::uuid, ARRAY[_count]);
  i := 1;
  WHILE i <= _count LOOP
    INSERT INTO invoices (id, invoice_no, customer_id, vehicle_id, invoice_date, tax_enabled, notes, parent_invoice_id, is_split, user_id, status)
    VALUES (gen_random_uuid(), next_invoice_no(), s_cust, s_veh, s_date, s_taxen,
            'Split ' || i || '/' || _count || ' of ' || s_no, _invoice_id, true, p_uid, 'completed')
    RETURNING invoices.id INTO v_ids[i];
    i := i + 1;
  END LOOP;

  FOR r IN
    SELECT ii.product_id, ii.product_name, ii.sku, ii.quantity, ii.sale_price, ii.tax_rate
      FROM invoice_items ii WHERE ii.invoice_id = _invoice_id
  LOOP
    remaining := r.quantity;
    i := 1;
    WHILE i <= _count LOOP
      IF i = _count THEN
        alloc := remaining;
      ELSE
        alloc := FLOOR(r.quantity / _count)
               + (CASE WHEN i <= (FLOOR(r.quantity)::int % _count) THEN 1 ELSE 0 END);
      END IF;
      IF alloc > remaining THEN alloc := remaining; END IF;
      IF alloc > 0 THEN
        tid := v_ids[i];
        INSERT INTO invoice_items (id, invoice_id, product_id, product_name, sku, quantity, sale_price, tax_rate, tax_amount, line_total)
        VALUES (gen_random_uuid(), tid, r.product_id, r.product_name, r.sku, alloc, r.sale_price, r.tax_rate,
                ROUND(alloc * r.sale_price * r.tax_rate / 100.0, 2),
                ROUND(alloc * r.sale_price * (1 + r.tax_rate / 100.0), 2));
        remaining := remaining - alloc;
      END IF;
      i := i + 1;
    END LOOP;
  END LOOP;

  i := 1;
  WHILE i <= _count LOOP
    tid := v_ids[i];
    UPDATE invoices inv SET
      subtotal = agg.sub, tax_amount = agg.tx, total = agg.sub + agg.tx,
      due = GREATEST(agg.sub + agg.tx, 0), payment_status = 'due'
    FROM (
      SELECT ii.invoice_id, COALESCE(SUM(ii.quantity * ii.sale_price), 0) AS sub, COALESCE(SUM(ii.tax_amount), 0) AS tx
        FROM invoice_items ii WHERE ii.invoice_id = tid GROUP BY ii.invoice_id
    ) agg
    WHERE inv.id = agg.invoice_id;

    IF EXISTS (SELECT 1 FROM invoice_items ii WHERE ii.invoice_id = tid) THEN
      created := created + 1;
    ELSE
      DELETE FROM invoices WHERE invoices.id = tid;
    END IF;
    i := i + 1;
  END LOOP;

  PERFORM log_audit(p_uid, 'split', 'invoices', s_no, 'Generated ' || created || ' split invoices');
  RETURN QUERY SELECT 1, created;
END $$;

REVOKE EXECUTE ON FUNCTION next_invoice_no() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_invoice(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION cancel_invoice(uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION receive_customer_payment(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION create_purchase(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION cancel_purchase(uuid, uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION pay_supplier(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION generate_split_invoices(uuid, uuid, int) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION next_invoice_no() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_invoice(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION cancel_invoice(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION receive_customer_payment(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_purchase(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION cancel_purchase(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION pay_supplier(uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION generate_split_invoices(uuid, uuid, int) TO anon, authenticated;
