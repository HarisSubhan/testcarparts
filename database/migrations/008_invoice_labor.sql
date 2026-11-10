-- ============================================================
-- 008 — Labour charges on invoices (one or more labour lines per invoice)
-- Backward compatible: existing invoices get labor_total = 0.
-- ============================================================
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `invoice_labor` (
  `id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `amount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `invoice_labor_invoice_idx` (`invoice_id`),
  CONSTRAINT `invoice_labor_invoice_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `invoices` ADD COLUMN `labor_total` DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER `subtotal`;

-- Vehicle number lookups (customers / POS search)
CREATE INDEX `customer_vehicles_reg_idx` ON `customer_vehicles` (`registration_no`(32));

DELIMITER $$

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
  DECLARE nl INT DEFAULT 0; DECLARE j INT DEFAULT 0; DECLARE v_labor DECIMAL(14,2) DEFAULT 0;
  DECLARE lab_desc TEXT; DECLARE lab_amt DECIMAL(14,2);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'invoices','create') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: invoices.create';
  END IF;
  SET n = COALESCE(JSON_LENGTH(JSON_EXTRACT(payload,'$.items')), 0);
  SET nl = COALESCE(JSON_LENGTH(JSON_EXTRACT(payload,'$.labor')), 0);
  IF n = 0 AND nl = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invoice must contain at least one item or labour charge'; END IF;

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

  -- Labour / service charges (not taxed, no stock movement)
  WHILE j < nl DO
    SET lab_desc = TRIM(COALESCE(json_txt(payload, CONCAT('$.labor[',j,'].description')), ''));
    SET lab_amt  = COALESCE(json_txt(payload, CONCAT('$.labor[',j,'].amount')) + 0, 0);
    IF lab_desc = '' THEN SET lab_desc = 'Labour'; END IF;
    IF lab_amt < 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Labour amount cannot be negative'; END IF;
    IF lab_amt > 0 THEN
      INSERT INTO invoice_labor (id, invoice_id, description, amount, sort_order)
      VALUES (UUID(), v_inv_id, lab_desc, ROUND(lab_amt, 2), j);
      SET v_labor = v_labor + ROUND(lab_amt, 2);
    END IF;
    SET j = j + 1;
  END WHILE;
  SET v_sub = v_sub + v_labor;

  SET v_total = ROUND(v_sub - v_disc + v_tax, 2);
  IF v_paid > v_total THEN SET v_paid = v_total; END IF;

  UPDATE invoices SET subtotal = v_sub, labor_total = v_labor, tax_amount = v_tax, total = v_total, paid = v_paid,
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

DELIMITER ;
