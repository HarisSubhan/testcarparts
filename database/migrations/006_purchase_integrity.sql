-- ============================================================
-- 006 — Targeted supplier settlement and safe purchase cancellation
-- ============================================================
SET NAMES utf8mb4;

DELIMITER $$

DROP PROCEDURE IF EXISTS `pay_supplier`$$
CREATE PROCEDURE `pay_supplier`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN payload JSON)
BEGIN
  DECLARE v_sup CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE v_purchase CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE amt DECIMAL(14,2); DECLARE pdate DATE; DECLARE payid CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE remaining DECIMAL(14,2); DECLARE r_id CHAR(36) COLLATE utf8mb4_unicode_ci;
  DECLARE r_due DECIMAL(14,2); DECLARE app DECIMAL(14,2); DECLARE selected_due DECIMAL(14,2);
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
  SET v_purchase = NULLIF(json_txt(payload,'$.purchase_id'),'');
  SET amt = json_txt(payload,'$.amount') + 0;
  SET pdate = COALESCE(NULLIF(json_txt(payload,'$.payment_date'),''), CURDATE());
  IF amt IS NULL OR amt <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Amount must be greater than zero'; END IF;

  START TRANSACTION;
  IF v_purchase IS NOT NULL THEN
    SET selected_due = NULL;
    SELECT due INTO selected_due FROM purchases
    WHERE id = v_purchase AND supplier_id = v_sup AND status = 'completed' FOR UPDATE;
    IF selected_due IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase not found for this supplier'; END IF;
    IF amt > selected_due THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment cannot exceed the purchase balance'; END IF;
  END IF;

  SET payid = UUID();
  INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, method, bank_account_id, reference, notes, user_id)
  VALUES (payid, v_sup, v_purchase, amt, pdate, 'cash', NULL,
          json_txt(payload,'$.reference'), json_txt(payload,'$.notes'), p_uid);

  INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
  VALUES (UUID(), v_sup, pdate, 'payment', payid, json_txt(payload,'$.reference'),
          COALESCE(json_txt(payload,'$.notes'),'Payment to supplier'), amt);

  IF v_purchase IS NOT NULL THEN
    UPDATE purchases SET paid = paid + amt, due = due - amt,
      payment_status = CASE WHEN due - amt <= 0 THEN 'paid' ELSE 'partial' END
    WHERE id = v_purchase;
  ELSE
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
  END IF;

  CALL log_audit(p_uid, 'payment', 'purchases', json_txt(payload,'$.reference'), CONCAT('Supplier payment ', amt));
  COMMIT;
  SELECT 1 AS ok, payid AS payment_id;
END$$

DROP PROCEDURE IF EXISTS `cancel_purchase`$$
CREATE PROCEDURE `cancel_purchase`(IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci, IN _purchase_id CHAR(36) COLLATE utf8mb4_unicode_ci, IN _reason TEXT)
BEGIN
  DECLARE v_no VARCHAR(191) COLLATE utf8mb4_unicode_ci; DECLARE v_status TEXT;
  DECLARE v_sup CHAR(36) COLLATE utf8mb4_unicode_ci; DECLARE v_total DECIMAL(14,2); DECLARE v_paid DECIMAL(14,2);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  IF NOT has_permission(p_uid,'purchases','delete') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: purchases.delete';
  END IF;

  START TRANSACTION;
  SELECT purchase_no, status, supplier_id, total, paid
    INTO v_no, v_status, v_sup, v_total, v_paid
    FROM purchases WHERE id = _purchase_id FOR UPDATE;
  IF v_no IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase not found'; END IF;
  IF v_status = 'cancelled' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Purchase already cancelled'; END IF;

  INSERT INTO stock_transactions (id, product_id, type, quantity, unit_cost, reference, ref_id, user_id, note)
  SELECT UUID(), product_id, 'cancel_reverse', -quantity, cost_price, v_no, _purchase_id, p_uid, 'Purchase cancelled'
  FROM purchase_items WHERE purchase_id = _purchase_id;

  IF v_sup IS NOT NULL THEN
    INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, debit)
    VALUES (UUID(), v_sup, CURDATE(), 'purchase_cancel', _purchase_id, v_no, 'Purchase cancelled', v_total);
    IF v_paid > 0 THEN
      INSERT INTO supplier_ledger (id, supplier_id, entry_date, ref_type, ref_id, reference, description, credit)
      VALUES (UUID(), v_sup, CURDATE(), 'payment_reverse', _purchase_id, v_no, 'Payment reversed on purchase cancellation', v_paid);
    END IF;
  END IF;

  UPDATE purchases SET status = 'cancelled', due = 0,
    notes = CONCAT(COALESCE(notes,''), CASE WHEN COALESCE(notes,'') = '' THEN '' ELSE ' | ' END,
                   'Cancelled: ', COALESCE(NULLIF(_reason,''),'n/a'))
  WHERE id = _purchase_id;

  CALL log_audit(p_uid, 'cancel', 'purchases', v_no, _reason);
  COMMIT;
  SELECT 1 AS ok;
END$$

DELIMITER ;