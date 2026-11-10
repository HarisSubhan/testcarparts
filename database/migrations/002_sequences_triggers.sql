-- ============================================================
-- 002 — Auth table, sequences (counters), and triggers (MySQL 8.0)
-- ============================================================
SET NAMES utf8mb4;

-- Application accounts ---------------------------------------------------
CREATE TABLE IF NOT EXISTS `app_users` (
  `id` CHAR(36) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `encrypted_password` VARCHAR(255) NOT NULL,
  `email_confirmed_at` DATETIME(3) NULL,
  `last_sign_in_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `app_users_email_key` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `profiles`
  ADD CONSTRAINT `profiles_id_fkey` FOREIGN KEY (`id`) REFERENCES `app_users`(`id`) ON DELETE CASCADE;
ALTER TABLE `user_roles`
  ADD CONSTRAINT `user_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `app_users`(`id`) ON DELETE CASCADE;
ALTER TABLE `user_permissions`
  ADD CONSTRAINT `user_permissions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `app_users`(`id`) ON DELETE CASCADE;

-- Sequences (MySQL has none — emulated with a counters table) -----------
CREATE TABLE IF NOT EXISTS `app_sequences` (
  `name` VARCHAR(64) NOT NULL,
  `value` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `app_sequences` (`name`,`value`) VALUES
  ('customer_code_seq',0), ('supplier_code_seq',0), ('purchase_no_seq',0), ('invoice_no_seq',0);

DROP FUNCTION IF EXISTS `next_val`;
DELIMITER $$
CREATE FUNCTION `next_val`(seq_name VARCHAR(64) COLLATE utf8mb4_unicode_ci) RETURNS BIGINT
MODIFIES SQL DATA
BEGIN
  UPDATE `app_sequences` SET `value` = LAST_INSERT_ID(`value` + 1) WHERE `name` = seq_name;
  RETURN LAST_INSERT_ID();
END$$

-- UUID helper (v4-ish, matches gen_random_uuid() usage) ------------------
DROP FUNCTION IF EXISTS `gen_uuid`$$
CREATE FUNCTION `gen_uuid`() RETURNS CHAR(36)
NO SQL
BEGIN
  RETURN UUID();
END$$

-- Auto codes -------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_customers_bi`$$
CREATE TRIGGER `trg_customers_bi` BEFORE INSERT ON `customers` FOR EACH ROW
BEGIN
  IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF;
  IF NEW.code IS NULL OR NEW.code = '' THEN
    SET NEW.code = CONCAT('CUS-', LPAD(next_val('customer_code_seq'), 5, '0'));
  END IF;
END$$

DROP TRIGGER IF EXISTS `trg_suppliers_bi`$$
CREATE TRIGGER `trg_suppliers_bi` BEFORE INSERT ON `suppliers` FOR EACH ROW
BEGIN
  IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF;
  IF NEW.code IS NULL OR NEW.code = '' THEN
    SET NEW.code = CONCAT('SUP-', LPAD(next_val('supplier_code_seq'), 5, '0'));
  END IF;
END$$

DROP TRIGGER IF EXISTS `trg_purchases_bi`$$
CREATE TRIGGER `trg_purchases_bi` BEFORE INSERT ON `purchases` FOR EACH ROW
BEGIN
  IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF;
  IF NEW.purchase_no IS NULL OR NEW.purchase_no = '' THEN
    SET NEW.purchase_no = CONCAT('PUR-', DATE_FORMAT(NOW(),'%Y'), '-', LPAD(next_val('purchase_no_seq'), 6, '0'));
  END IF;
END$$

-- Live stock quantity maintenance ---------------------------------------
DROP TRIGGER IF EXISTS `trg_stock_apply_ai`$$
CREATE TRIGGER `trg_stock_apply_ai` AFTER INSERT ON `stock_transactions` FOR EACH ROW
BEGIN
  UPDATE `products` SET `quantity` = `quantity` + NEW.quantity, `updated_at` = NOW(3) WHERE `id` = NEW.product_id;
END$$

DROP TRIGGER IF EXISTS `trg_stock_apply_ad`$$
CREATE TRIGGER `trg_stock_apply_ad` AFTER DELETE ON `stock_transactions` FOR EACH ROW
BEGIN
  UPDATE `products` SET `quantity` = `quantity` - OLD.quantity, `updated_at` = NOW(3) WHERE `id` = OLD.product_id;
END$$

DROP TRIGGER IF EXISTS `trg_stock_bi`$$
CREATE TRIGGER `trg_stock_bi` BEFORE INSERT ON `stock_transactions` FOR EACH ROW
BEGIN
  IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF;
END$$
DELIMITER ;

-- Auto-updating updated_at ----------------------------------------------
-- MySQL handles this natively; apply to every table that has the column:
ALTER TABLE `products`          MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `customers`         MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `customer_vehicles` MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `suppliers`         MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `purchases`         MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `invoices`          MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `profiles`          MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `bank_accounts`     MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `expenses`          MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `system_settings`   MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);
ALTER TABLE `invoice_settings`  MODIFY `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- Auto-UUID primary keys
DELIMITER $$
DROP TRIGGER IF EXISTS `trg_audit_logs_uuid`$$
CREATE TRIGGER `trg_audit_logs_uuid` BEFORE INSERT ON `audit_logs` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_bank_accounts_uuid`$$
CREATE TRIGGER `trg_bank_accounts_uuid` BEFORE INSERT ON `bank_accounts` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_bank_transactions_uuid`$$
CREATE TRIGGER `trg_bank_transactions_uuid` BEFORE INSERT ON `bank_transactions` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_brands_uuid`$$
CREATE TRIGGER `trg_brands_uuid` BEFORE INSERT ON `brands` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_categories_uuid`$$
CREATE TRIGGER `trg_categories_uuid` BEFORE INSERT ON `categories` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_customer_ledger_uuid`$$
CREATE TRIGGER `trg_customer_ledger_uuid` BEFORE INSERT ON `customer_ledger` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_customer_vehicles_uuid`$$
CREATE TRIGGER `trg_customer_vehicles_uuid` BEFORE INSERT ON `customer_vehicles` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_expense_categories_uuid`$$
CREATE TRIGGER `trg_expense_categories_uuid` BEFORE INSERT ON `expense_categories` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_expenses_uuid`$$
CREATE TRIGGER `trg_expenses_uuid` BEFORE INSERT ON `expenses` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_invoice_items_uuid`$$
CREATE TRIGGER `trg_invoice_items_uuid` BEFORE INSERT ON `invoice_items` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_invoices_uuid`$$
CREATE TRIGGER `trg_invoices_uuid` BEFORE INSERT ON `invoices` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_payments_uuid`$$
CREATE TRIGGER `trg_payments_uuid` BEFORE INSERT ON `payments` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_products_uuid`$$
CREATE TRIGGER `trg_products_uuid` BEFORE INSERT ON `products` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_profiles_uuid`$$
CREATE TRIGGER `trg_profiles_uuid` BEFORE INSERT ON `profiles` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_purchase_items_uuid`$$
CREATE TRIGGER `trg_purchase_items_uuid` BEFORE INSERT ON `purchase_items` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_role_permissions_uuid`$$
CREATE TRIGGER `trg_role_permissions_uuid` BEFORE INSERT ON `role_permissions` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_supplier_ledger_uuid`$$
CREATE TRIGGER `trg_supplier_ledger_uuid` BEFORE INSERT ON `supplier_ledger` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_supplier_payments_uuid`$$
CREATE TRIGGER `trg_supplier_payments_uuid` BEFORE INSERT ON `supplier_payments` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_system_settings_uuid`$$
CREATE TRIGGER `trg_system_settings_uuid` BEFORE INSERT ON `system_settings` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_user_permissions_uuid`$$
CREATE TRIGGER `trg_user_permissions_uuid` BEFORE INSERT ON `user_permissions` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DROP TRIGGER IF EXISTS `trg_user_roles_uuid`$$
CREATE TRIGGER `trg_user_roles_uuid` BEFORE INSERT ON `user_roles` FOR EACH ROW
BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$
DELIMITER ;
