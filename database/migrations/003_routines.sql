-- ============================================================
-- 003 — Business logic (MySQL 8.0 stored functions & procedures)
-- Application business routines for MySQL 8.
-- Every procedure takes the acting user id (`p_uid`) explicitly, because
-- The API passes the authenticated user id into each routine.
-- ============================================================
SET NAMES utf8mb4;

DELIMITER $$

-- ============ JSON HELPER ============
-- Returns NULL for missing keys, empty strings and JSON `null` values, so
-- payloads such as {"customer_id": null} never hit a foreign key constraint.
DROP FUNCTION IF EXISTS `json_txt`$$
CREATE FUNCTION `json_txt`(j JSON, p VARCHAR(255) COLLATE utf8mb4_unicode_ci)
RETURNS TEXT CHARSET utf8mb4
DETERMINISTIC
BEGIN
  RETURN NULLIF(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(j, p)), 'null'), '');
END$$

-- ============ ROLE / PERMISSION HELPERS ============
DROP FUNCTION IF EXISTS `has_role`$$
CREATE FUNCTION `has_role`(_user_id CHAR(36) COLLATE utf8mb4_unicode_ci, _role VARCHAR(32) COLLATE utf8mb4_unicode_ci) RETURNS TINYINT(1)
READS SQL DATA
BEGIN
  RETURN EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = _role);
END$$

DROP FUNCTION IF EXISTS `is_active_user`$$
CREATE FUNCTION `is_active_user`(_user_id CHAR(36) COLLATE utf8mb4_unicode_ci) RETURNS TINYINT(1)
READS SQL DATA
BEGIN
  RETURN EXISTS (SELECT 1 FROM profiles WHERE id = _user_id AND status = 'active');
END$$

DROP FUNCTION IF EXISTS `has_permission`$$
CREATE FUNCTION `has_permission`(_user_id CHAR(36) COLLATE utf8mb4_unicode_ci, _module VARCHAR(64) COLLATE utf8mb4_unicode_ci, _action VARCHAR(64) COLLATE utf8mb4_unicode_ci) RETURNS TINYINT(1)
READS SQL DATA
BEGIN
  DECLARE ov TINYINT(1) DEFAULT NULL;
  IF _user_id IS NULL THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = _user_id AND status = 'active') THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = 'super_admin') THEN RETURN 1; END IF;
  SELECT allowed INTO ov FROM user_permissions
    WHERE user_id = _user_id AND module = _module AND action = _action LIMIT 1;
  IF ov IS NOT NULL THEN RETURN ov; END IF;
  RETURN EXISTS (
    SELECT 1 FROM role_permissions rp
    JOIN user_roles ur ON ur.role = rp.role
    WHERE ur.user_id = _user_id AND rp.module = _module AND rp.action = _action
  );
END$$

DROP PROCEDURE IF EXISTS `log_audit`$$
CREATE PROCEDURE `log_audit`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN _action VARCHAR(64) COLLATE utf8mb4_unicode_ci, IN _module VARCHAR(64) COLLATE utf8mb4_unicode_ci,
                             IN _reference VARCHAR(191) COLLATE utf8mb4_unicode_ci, IN _description TEXT)
BEGIN
  INSERT INTO audit_logs (id, user_id, username, action, module, reference, description)
  VALUES (UUID(), p_uid, (SELECT username FROM profiles WHERE id = p_uid), _action, _module, _reference, _description);
END$$

-- ============ INVOICE NUMBER ============
DROP FUNCTION IF EXISTS `next_invoice_no`$$
CREATE FUNCTION `next_invoice_no`() RETURNS VARCHAR(64) CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci
MODIFIES SQL DATA
BEGIN
  DECLARE pfx VARCHAR(32) COLLATE utf8mb4_unicode_ci DEFAULT 'INV';
  SELECT COALESCE(invoice_prefix,'INV') INTO pfx FROM system_settings LIMIT 1;
  RETURN CONCAT(pfx, '-', DATE_FORMAT(NOW(),'%Y'), '-', LPAD(next_val('invoice_no_seq'), 6, '0'));
END$$

-- ============ CREATE INVOICE (atomic) ============
-- payload example:
-- {"customer_id":"..","vehicle_id":"..","invoice_date":"2026-08-18","tax_enabled":true,
--  "discount":0,"paid":500,"notes":"",
--  "items":[{"product_id":"..","quantity":2,"sale_price":1200,"discount":0,"tax_rate":17}]}
DROP PROCEDURE IF EXISTS `create_invoice`$$
CREATE PROCEDURE `create_invoice`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN payload JSON)
proc: BEGIN
  DECLARE v_inv_id CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE v_no VARCHAR(64) COLLATE utf8mb4_unicode_ci;
  DECLARE v_sub DECIMAL(14,2) DEFAULT 0; DECLARE v_tax DECIMAL(14,2) DEFAULT 0;
  DECLARE v_disc DECIMAL(14,2); DECLARE v_total DECIMAL(14,2); DECLARE v_paid DECIMAL(14,2);
  DECLARE v_taxen TINYINT(1); DECLARE v_cust CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE v_date DATE; DECLARE n INT DEFAULT 0; DECLARE i INT DEFAULT 0;
  DECLARE pid CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE pname TEXT; DECLARE psku VARCHAR(191) COLLATE utf8mb4_unicode_ci;
  DECLARE pqty DECIMAL(14,2); DECLARE pcost DECIMAL(14,2); DECLARE pprice DECIMAL(14,2); DECLARE ptax DECIMAL(6,2);
  DECLARE q DECIMAL(14,2); DECLARE price DECIMAL(14,2); DECLARE ldisc DECIMAL(14,2);
  DECLARE trate DECIMAL(6,2); DECLARE ltax DECIMAL(14,2); DECLARE ltotal DECIMAL(14,2);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'invoices','create') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: invoices.create';
  END IF;
  SET n = COALESCE(JSON_LENGTH(JSON_EXTRACT(payload,'$.items')), 0);
  IF n = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoice must contain at least one item'; END IF;

  START TRANSACTION;

  SET v_disc   = COALESCE(json_txt(payload,'$.discount') + 0, 0);
  SET v_paid   = COALESCE(json_txt(payload,'$.paid') + 0, 0);
  SET v_taxen  = IF(json_txt(payload,'$.tax_enabled') = 'true', 1, 0);
  SET v_cust   = NULLIF(json_txt(payload,'$.customer_id'),'');
  SET v_date   = COALESCE(NULLIF(json_txt(payload,'$.invoice_date'),''), CURDATE());
  SET v_inv_id = UUID();
  SET v_no     = next_invoice_no();

  INSERT INTO invoices (id, invoice_no, customer_id, vehicle_id, invoice_date, tax_enabled, discount, notes, user_id)
  VALUES (v_inv_id, v_no, v_cust, NULLIF(json_txt(payload,'$.vehicle_id'),''),
          v_date, v_taxen, v_disc, json_txt(payload,'$.notes'), p_uid);

  WHILE i < n DO
    SET pid   = json_txt(payload, CONCAT('$.items[',i,'].product_id'));
    SET q     = json_txt(payload, CONCAT('$.items[',i,'].quantity')) + 0;
    SET ldisc = COALESCE(json_txt(payload, CONCAT('$.items[',i,'].discount')) + 0, 0);

    SELECT name, sku, quantity, cost_price, sale_price, tax_rate
      INTO pname, psku, pqty, pcost, pprice, ptax
      FROM products WHERE id = pid FOR UPDATE;
    IF pname IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Product not found'; END IF;
    IF q <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid quantity'; END IF;
    IF pqty < q THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Insufficient stock'; END IF;

    SET price = COALESCE(json_txt(payload, CONCAT('$.items[',i,'].sale_price')) + 0, pprice);
    SET trate = IF(v_taxen = 1, COALESCE(json_txt(payload, CONCAT('$.items[',i,'].tax_rate')) + 0, ptax), 0);
    SET ltax   = ROUND(((q * price) - ldisc) * trate / 100.0, 2);
    SET ltotal = ROUND((q * price) - ldisc + ltax, 2);
    SET v_sub  = v_sub + ROUND(q * price, 2) - ldisc;
    SET v_tax  = v_tax + ltax;

    INSERT INTO invoice_items (id, invoice_id, product_id, product_name, sku, quantity, sale_price, discount, tax_rate, tax_amount, line_total)
    VALUES (UUID(), v_inv_id, pid, pname, psku, q, price, ldisc, trate, ltax, ltotal);

    INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
    VALUES (UUID(), pid, 'sale', -q, pcost, v_no, v_inv_id, p_uid, 'Sale invoice');

    SET i = i + 1;
  END WHILE;

  SET v_total = ROUND(v_sub - v_disc + v_tax, 2);
  IF v_paid > v_total THEN SET v_paid = v_total; END IF;

  UPDATE invoices SET subtotal = v_sub, tax_amount = v_tax, total = v_total, paid = v_paid,
    due = v_total - v_paid,
    payment_status = CASE WHEN v_paid >= v_total THEN 'paid' WHEN v_paid > 0 THEN 'partial' ELSE 'due' END
  WHERE id = v_inv_id;

  IF v_cust IS NOT NULL THEN
    INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, debit)
    VALUES (UUID(), v_cust, v_date, 'invoice', v_inv_id, v_no, 'Sales invoice', v_total);

    IF v_paid > 0 THEN
      INSERT INTO payments (id, customer_id, invoice_id, amount, payment_date, method, bank_account_id, reference, user_id)
      VALUES (UUID(), v_cust, v_inv_id, v_paid, v_date, 'cash', NULL, v_no, p_uid);
      INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
      VALUES (UUID(), v_cust, v_date, 'payment', v_inv_id, v_no, 'Payment received', v_paid);
    END IF;
  END IF;

  CALL log_audit(p_uid, 'create', 'invoices', v_no, CONCAT('Invoice created, total ', v_total));
  COMMIT;
  SELECT v_inv_id AS id, v_no AS invoice_no, v_total AS total, (v_total - v_paid) AS due;
END$$

-- ============ CANCEL INVOICE ============
DROP PROCEDURE IF EXISTS `cancel_invoice`$$
CREATE PROCEDURE `cancel_invoice`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN _invoice_id CHAR(36) COLLATE utf8mb4_unicode_ci, IN _reason TEXT)
BEGIN
  DECLARE v_status VARCHAR(32) COLLATE utf8mb4_unicode_ci; DECLARE v_no VARCHAR(64) COLLATE utf8mb4_unicode_ci; DECLARE v_cust CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE v_total DECIMAL(14,2); DECLARE v_paid DECIMAL(14,2);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'invoices','cancel') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: invoices.cancel';
  END IF;

  START TRANSACTION;
  SELECT status, invoice_no, customer_id, total, paid INTO v_status, v_no, v_cust, v_total, v_paid
    FROM invoices WHERE id = _invoice_id FOR UPDATE;
  IF v_no IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoice not found'; END IF;
  IF v_status = 'cancelled' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoice already cancelled'; END IF;

  INSERT INTO stock_transactions (id, product_id, type, quantity, reference, ref_id, user_id, note)
  SELECT UUID(), product_id, 'cancel_reverse', quantity, v_no, _invoice_id, p_uid, 'Invoice cancelled'
  FROM invoice_items WHERE invoice_id = _invoice_id AND product_id IS NOT NULL;

  IF v_cust IS NOT NULL THEN
    INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
    VALUES (UUID(), v_cust, CURDATE(), 'invoice_cancel', _invoice_id, v_no, 'Invoice cancelled', v_total);
    IF v_paid > 0 THEN
      INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, debit)
      VALUES (UUID(), v_cust, CURDATE(), 'refund', _invoice_id, v_no, 'Payment reversed on cancellation', v_paid);
    END IF;
  END IF;

  UPDATE invoices SET status = 'cancelled', due = 0,
    notes = CONCAT(COALESCE(notes,''), ' | Cancelled: ', COALESCE(_reason,'n/a'))
  WHERE id = _invoice_id;

  CALL log_audit(p_uid, 'cancel', 'invoices', v_no, _reason);
  COMMIT;
  SELECT 1 AS ok;
END$$

-- ============ RECEIVE CUSTOMER PAYMENT ============
DROP PROCEDURE IF EXISTS `receive_customer_payment`$$
CREATE PROCEDURE `receive_customer_payment`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN payload JSON)
BEGIN
  DECLARE v_cust CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE amt DECIMAL(14,2); DECLARE pdate DATE;
  DECLARE inv CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE payid CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE remaining DECIMAL(14,2); DECLARE r_id CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE r_due DECIMAL(14,2);
  DECLARE app DECIMAL(14,2); DECLARE done INT DEFAULT 0;
  DECLARE cur CURSOR FOR
    SELECT id, due FROM invoices WHERE customer_id = v_cust AND status = 'completed' AND due > 0
    ORDER BY invoice_date, created_at;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'invoices','payment') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: invoices.payment';
  END IF;

  SET v_cust = json_txt(payload,'$.customer_id');
  SET amt    = json_txt(payload,'$.amount') + 0;
  SET pdate  = COALESCE(NULLIF(json_txt(payload,'$.payment_date'),''), CURDATE());
  SET inv    = NULLIF(json_txt(payload,'$.invoice_id'),'');
  IF amt IS NULL OR amt <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Amount must be greater than zero'; END IF;

  START TRANSACTION;
  SET payid = UUID();
  INSERT INTO payments (id, customer_id, invoice_id, amount, payment_date, method, bank_account_id, reference, notes, user_id)
  VALUES (payid, v_cust, inv, amt, pdate, 'cash', NULL,
          json_txt(payload,'$.reference'), json_txt(payload,'$.notes'), p_uid);

  INSERT INTO customer_ledger (id, customer_id, entry_date, ref_type, ref_id, reference, description, credit)
  VALUES (UUID(), v_cust, pdate, 'payment', payid, json_txt(payload,'$.reference'),
          COALESCE(json_txt(payload,'$.notes'),'Due payment received'), amt);

  IF inv IS NOT NULL THEN
    UPDATE invoices SET paid = paid + amt, due = GREATEST(total - (paid + amt), 0),
      payment_status = CASE WHEN paid + amt >= total THEN 'paid' WHEN paid + amt > 0 THEN 'partial' ELSE 'due' END
    WHERE id = inv;
  ELSE
    SET remaining = amt;
    OPEN cur;
    read_loop: LOOP
      FETCH cur INTO r_id, r_due;
      IF done = 1 OR remaining <= 0 THEN LEAVE read_loop; END IF;
      SET app = LEAST(remaining, r_due);
      UPDATE invoices SET paid = paid + app, due = due - app,
        payment_status = CASE WHEN due - app <= 0 THEN 'paid' ELSE 'partial' END
      WHERE id = r_id;
      SET remaining = remaining - app;
    END LOOP;
    CLOSE cur;
  END IF;

  CALL log_audit(p_uid, 'payment', 'invoices', json_txt(payload,'$.reference'), CONCAT('Payment received ', amt));
  COMMIT;
  SELECT 1 AS ok, payid AS payment_id;
END$$

-- ============ CREATE PURCHASE (atomic) ============
DROP PROCEDURE IF EXISTS `create_purchase`$$
CREATE PROCEDURE `create_purchase`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN payload JSON)
BEGIN
  DECLARE v_pur_id CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE v_no VARCHAR(64) COLLATE utf8mb4_unicode_ci; DECLARE v_sup CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE v_sub DECIMAL(14,2) DEFAULT 0; DECLARE v_tax DECIMAL(14,2) DEFAULT 0;
  DECLARE v_disc DECIMAL(14,2); DECLARE v_total DECIMAL(14,2); DECLARE v_paid DECIMAL(14,2);
  DECLARE payid CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE v_date DATE;
  DECLARE n INT DEFAULT 0; DECLARE i INT DEFAULT 0;
  DECLARE pid CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE pname TEXT; DECLARE pbrand CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE pcost DECIMAL(14,2);
  DECLARE q DECIMAL(14,2); DECLARE cost DECIMAL(14,2); DECLARE trate DECIMAL(6,2);
  DECLARE ltax DECIMAL(14,2); DECLARE ltotal DECIMAL(14,2);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'purchases','create') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: purchases.create';
  END IF;
  SET n = COALESCE(JSON_LENGTH(JSON_EXTRACT(payload,'$.items')), 0);
  IF n = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase must contain at least one item'; END IF;

  START TRANSACTION;
  SET v_disc = COALESCE(json_txt(payload,'$.discount') + 0, 0);
  SET v_paid = COALESCE(json_txt(payload,'$.paid') + 0, 0);
  SET v_sup  = NULLIF(json_txt(payload,'$.supplier_id'),'');
  SET v_date = COALESCE(NULLIF(json_txt(payload,'$.purchase_date'),''), CURDATE());
  SET v_pur_id = UUID();
  SET v_no = CONCAT('PUR-', DATE_FORMAT(NOW(),'%Y'), '-', LPAD(next_val('purchase_no_seq'), 6, '0'));

  INSERT INTO purchases (id, purchase_no, supplier_id, purchase_date, reference, discount, notes, user_id)
  VALUES (v_pur_id, v_no, v_sup, v_date, json_txt(payload,'$.reference'), v_disc,
          json_txt(payload,'$.notes'), p_uid);

  WHILE i < n DO
    SET pid = json_txt(payload, CONCAT('$.items[',i,'].product_id'));
    SET q   = json_txt(payload, CONCAT('$.items[',i,'].quantity')) + 0;
    SELECT name, brand_id, cost_price INTO pname, pbrand, pcost FROM products WHERE id = pid FOR UPDATE;
    IF pname IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Product not found'; END IF;
    IF q <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid quantity'; END IF;

    SET cost  = COALESCE(json_txt(payload, CONCAT('$.items[',i,'].cost_price')) + 0, pcost);
    SET trate = COALESCE(json_txt(payload, CONCAT('$.items[',i,'].tax_rate')) + 0, 0);
    SET ltax   = ROUND(q * cost * trate / 100.0, 2);
    SET ltotal = ROUND(q * cost + ltax, 2);
    SET v_sub  = v_sub + ROUND(q * cost, 2);
    SET v_tax  = v_tax + ltax;

    INSERT INTO purchase_items (id, purchase_id, product_id, brand_id, quantity, cost_price, tax_rate, tax_amount, line_total)
    VALUES (UUID(), v_pur_id, pid, pbrand, q, cost, trate, ltax, ltotal);

    INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
    VALUES (UUID(), pid, 'purchase', q, cost, v_no, v_pur_id, p_uid, 'Stock purchase');

    IF cost > 0 THEN UPDATE products SET cost_price = cost WHERE id = pid; END IF;
    SET i = i + 1;
  END WHILE;

  SET v_total = ROUND(v_sub - v_disc + v_tax, 2);
  IF v_paid > v_total THEN SET v_paid = v_total; END IF;
  UPDATE purchases SET subtotal = v_sub, tax_amount = v_tax, total = v_total, paid = v_paid, due = v_total - v_paid,
    payment_status = CASE WHEN v_paid >= v_total THEN 'paid' WHEN v_paid > 0 THEN 'partial' ELSE 'due' END
  WHERE id = v_pur_id;

  IF v_sup IS NOT NULL THEN
    INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, credit)
    VALUES (UUID(), v_sup, v_date, 'purchase', v_pur_id, v_no, 'Purchase', v_total);
    IF v_paid > 0 THEN
      SET payid = UUID();
      INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, method, bank_account_id, reference, user_id)
      VALUES (payid, v_sup, v_pur_id, v_paid, v_date, 'cash', NULL, v_no, p_uid);
      INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
      VALUES (UUID(), v_sup, v_date, 'payment', payid, v_no, 'Payment to supplier', v_paid);
    END IF;
  END IF;

  CALL log_audit(p_uid, 'create', 'purchases', v_no, CONCAT('Purchase total ', v_total));
  COMMIT;
  SELECT v_pur_id AS id, v_no AS purchase_no, v_total AS total, (v_total - v_paid) AS due;
END$$

-- ============ PAY SUPPLIER ============
DROP PROCEDURE IF EXISTS `pay_supplier`$$
CREATE PROCEDURE `pay_supplier`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN payload JSON)
BEGIN
  DECLARE v_sup CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE amt DECIMAL(14,2); DECLARE pdate DATE;
  DECLARE payid CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE remaining DECIMAL(14,2);
  DECLARE r_id CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE r_due DECIMAL(14,2); DECLARE app DECIMAL(14,2);
  DECLARE done INT DEFAULT 0;
  DECLARE cur CURSOR FOR
    SELECT id, due FROM purchases WHERE supplier_id = v_sup AND status='completed' AND due > 0
    ORDER BY purchase_date, created_at;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'purchases','payment') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: purchases.payment';
  END IF;

  SET v_sup = json_txt(payload,'$.supplier_id');
  SET amt   = json_txt(payload,'$.amount') + 0;
  SET pdate = COALESCE(NULLIF(json_txt(payload,'$.payment_date'),''), CURDATE());
  IF amt IS NULL OR amt <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Amount must be greater than zero'; END IF;

  START TRANSACTION;
  SET payid = UUID();
  INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, method, bank_account_id, reference, notes, user_id)
  VALUES (payid, v_sup, NULLIF(json_txt(payload,'$.purchase_id'),''), amt, pdate, 'cash', NULL,
          json_txt(payload,'$.reference'), json_txt(payload,'$.notes'), p_uid);

  INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
  VALUES (UUID(), v_sup, pdate, 'payment', payid, json_txt(payload,'$.reference'),
          COALESCE(json_txt(payload,'$.notes'),'Payment to supplier'), amt);

  SET remaining = amt;
  OPEN cur;
  pay_loop: LOOP
    FETCH cur INTO r_id, r_due;
    IF done = 1 OR remaining <= 0 THEN LEAVE pay_loop; END IF;
    SET app = LEAST(remaining, r_due);
    UPDATE purchases SET paid = paid + app, due = due - app,
      payment_status = CASE WHEN due - app <= 0 THEN 'paid' ELSE 'partial' END
    WHERE id = r_id;
    SET remaining = remaining - app;
  END LOOP;
  CLOSE cur;

  CALL log_audit(p_uid, 'payment', 'purchases', json_txt(payload,'$.reference'), CONCAT('Supplier payment ', amt));
  COMMIT;
  SELECT 1 AS ok, payid AS payment_id;
END$$

-- ============ SPLIT INVOICE GENERATOR ============
DROP PROCEDURE IF EXISTS `generate_split_invoices`$$
CREATE PROCEDURE `generate_split_invoices`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN _invoice_id CHAR(36) COLLATE utf8mb4_unicode_ci, IN _count INT)
BEGIN
  DECLARE s_cust CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE s_veh CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE s_date DATE;
  DECLARE s_taxen TINYINT(1); DECLARE s_no VARCHAR(64) COLLATE utf8mb4_unicode_ci;
  DECLARE total_units DECIMAL(14,2); DECLARE i INT; DECLARE created INT DEFAULT 0;
  DECLARE alloc DECIMAL(14,2); DECLARE remaining DECIMAL(14,2);
  DECLARE r_pid CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE r_name TEXT; DECLARE r_sku VARCHAR(191) COLLATE utf8mb4_unicode_ci;
  DECLARE r_qty DECIMAL(14,2); DECLARE r_price DECIMAL(14,2); DECLARE r_tax DECIMAL(6,2);
  DECLARE done INT DEFAULT 0; DECLARE tid CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE cur CURSOR FOR SELECT product_id, product_name, sku, quantity, sale_price, tax_rate
                         FROM invoice_items WHERE invoice_id = _invoice_id;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'invoices','create') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied';
  END IF;
  IF _count < 2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Choose at least 2 invoices'; END IF;

  SELECT customer_id, vehicle_id, invoice_date, tax_enabled, invoice_no
    INTO s_cust, s_veh, s_date, s_taxen, s_no FROM invoices WHERE id = _invoice_id;
  IF s_no IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoice not found'; END IF;

  SELECT COALESCE(SUM(quantity),0) INTO total_units FROM invoice_items WHERE invoice_id = _invoice_id;
  IF total_units < _count THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not enough item units to split'; END IF;

  START TRANSACTION;
  DROP TEMPORARY TABLE IF EXISTS tmp_split;
  CREATE TEMPORARY TABLE tmp_split (idx INT PRIMARY KEY, inv_id CHAR(36) COLLATE utf8mb4_unicode_ci);

  SET i = 1;
  WHILE i <= _count DO
    SET tid = UUID();
    INSERT INTO invoices (id, invoice_no, customer_id, vehicle_id, invoice_date, tax_enabled, notes, parent_invoice_id, is_split, user_id, status)
    VALUES (tid, next_invoice_no(), s_cust, s_veh, s_date, s_taxen,
            CONCAT('Split ', i, '/', _count, ' of ', s_no), _invoice_id, 1, p_uid, 'completed');
    INSERT INTO tmp_split VALUES (i, tid);
    SET i = i + 1;
  END WHILE;

  OPEN cur;
  item_loop: LOOP
    FETCH cur INTO r_pid, r_name, r_sku, r_qty, r_price, r_tax;
    IF done = 1 THEN LEAVE item_loop; END IF;
    SET remaining = r_qty;
    SET i = 1;
    WHILE i <= _count DO
      IF i = _count THEN SET alloc = remaining;
      ELSE SET alloc = FLOOR(r_qty / _count) + IF(i <= (CAST(r_qty AS SIGNED) MOD _count), 1, 0);
      END IF;
      IF alloc > remaining THEN SET alloc = remaining; END IF;
      IF alloc > 0 THEN
        SELECT inv_id INTO tid FROM tmp_split WHERE idx = i;
        INSERT INTO invoice_items (id, invoice_id, product_id, product_name, sku, quantity, sale_price, tax_rate, tax_amount, line_total)
        VALUES (UUID(), tid, r_pid, r_name, r_sku, alloc, r_price, r_tax,
                ROUND(alloc * r_price * r_tax / 100.0, 2),
                ROUND(alloc * r_price * (1 + r_tax/100.0), 2));
        SET remaining = remaining - alloc;
      END IF;
      SET i = i + 1;
    END WHILE;
  END LOOP;
  CLOSE cur;

  SET i = 1;
  WHILE i <= _count DO
    SELECT inv_id INTO tid FROM tmp_split WHERE idx = i;
    UPDATE invoices inv
      JOIN (SELECT invoice_id, COALESCE(SUM(quantity * sale_price),0) sub, COALESCE(SUM(tax_amount),0) tx
            FROM invoice_items WHERE invoice_id = tid GROUP BY invoice_id) agg ON agg.invoice_id = inv.id
      SET inv.subtotal = agg.sub, inv.tax_amount = agg.tx, inv.total = agg.sub + agg.tx,
          inv.due = agg.sub + agg.tx, inv.payment_status = 'due';
    IF EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = tid) THEN SET created = created + 1;
    ELSE DELETE FROM invoices WHERE id = tid;
    END IF;
    SET i = i + 1;
  END WHILE;

  DROP TEMPORARY TABLE IF EXISTS tmp_split;
  CALL log_audit(p_uid, 'split', 'invoices', s_no, CONCAT('Generated ', created, ' split invoices'));
  COMMIT;
  SELECT 1 AS ok, created AS count;
END$$

DELIMITER ;
