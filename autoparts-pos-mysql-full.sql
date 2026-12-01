-- MySQL 8.0 schema for Car Spare Parts POS & Inventory
-- AutoParts POS schema for MySQL 8
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;

CREATE TABLE `audit_logs` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `username` TEXT NULL,
  `action` TEXT NOT NULL,
  `module` TEXT NOT NULL,
  `reference` TEXT NULL,
  `description` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `bank_accounts` (
  `id` CHAR(36) NOT NULL,
  `bank_name` TEXT NOT NULL,
  `account_title` TEXT NOT NULL,
  `account_number` TEXT NULL,
  `branch` TEXT NULL,
  `opening_balance` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `bank_transactions` (
  `id` CHAR(36) NOT NULL,
  `bank_account_id` CHAR(36) NOT NULL,
  `txn_date` DATE NOT NULL,
  `type` TEXT NOT NULL,
  `amount` DECIMAL(14,2) NOT NULL,
  `description` TEXT NULL,
  `reference` TEXT NULL,
  `method` TEXT NULL,
  `ref_type` TEXT NULL,
  `ref_id` CHAR(36) NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `brands` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `brands_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `categories` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `categories_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `customer_ledger` (
  `id` CHAR(36) NOT NULL,
  `customer_id` CHAR(36) NOT NULL,
  `entry_date` DATE NOT NULL,
  `ref_type` TEXT NOT NULL,
  `ref_id` CHAR(36) NULL,
  `reference` TEXT NULL,
  `description` TEXT NULL,
  `debit` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `credit` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `customer_vehicles` (
  `id` CHAR(36) NOT NULL,
  `customer_id` CHAR(36) NOT NULL,
  `name` TEXT NOT NULL,
  `make` TEXT NULL,
  `model` TEXT NULL,
  `model_year` INT NULL,
  `registration_no` TEXT NULL,
  `chassis_no` TEXT NULL,
  `engine_no` TEXT NULL,
  `color` TEXT NULL,
  `notes` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `customers` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `phone` VARCHAR(191) NULL,
  `whatsapp` TEXT NULL,
  `email` TEXT NULL,
  `address` TEXT NULL,
  `city` TEXT NULL,
  `notes` TEXT NULL,
  `opening_balance` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `customers_code_key` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `expense_categories` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_categories_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `expenses` (
  `id` CHAR(36) NOT NULL,
  `title` TEXT NOT NULL,
  `category_id` CHAR(36) NULL,
  `amount` DECIMAL(14,2) NOT NULL,
  `expense_date` DATE NOT NULL,
  `method` TEXT NULL DEFAULT 'cash',
  `bank_account_id` CHAR(36) NULL,
  `reference` TEXT NULL,
  `description` TEXT NULL,
  `attachment_url` TEXT NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `invoice_items` (
  `id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `product_id` CHAR(36) NULL,
  `product_name` TEXT NOT NULL,
  `sku` TEXT NULL,
  `quantity` DECIMAL(14,2) NOT NULL,
  `sale_price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `discount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_rate` DECIMAL(6,3) NOT NULL DEFAULT 0,
  `tax_amount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `line_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `invoice_settings` (
  `paper_size` VARCHAR(191) NOT NULL,
  `design` TEXT NOT NULL DEFAULT 'design1',
  `primary_color` TEXT NOT NULL DEFAULT '#b45309',
  `show_logo` TINYINT(1) NOT NULL DEFAULT 1,
  `show_address` TINYINT(1) NOT NULL DEFAULT 1,
  `show_phone` TINYINT(1) NOT NULL DEFAULT 1,
  `show_email` TINYINT(1) NOT NULL DEFAULT 1,
  `show_website` TINYINT(1) NOT NULL DEFAULT 1,
  `show_vehicle` TINYINT(1) NOT NULL DEFAULT 1,
  `show_tax` TINYINT(1) NOT NULL DEFAULT 1,
  `header_note` TEXT NULL,
  `footer_note` TEXT NULL DEFAULT 'Thank you for your business.',
  `terms` TEXT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `show_payment_info` TINYINT(1) NOT NULL DEFAULT 1,
  `show_bank_details` TINYINT(1) NOT NULL DEFAULT 0,
  `show_signature` TINYINT(1) NOT NULL DEFAULT 1,
  `show_discount_column` TINYINT(1) NOT NULL DEFAULT 1,
  `show_terms` TINYINT(1) NOT NULL DEFAULT 1,
  `company_name_override` TEXT NULL,
  `bank_details` TEXT NULL,
  `payment_info` TEXT NULL,
  PRIMARY KEY (`paper_size`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `invoices` (
  `id` CHAR(36) NOT NULL,
  `invoice_no` VARCHAR(191) NOT NULL,
  `customer_id` CHAR(36) NULL,
  `vehicle_id` CHAR(36) NULL,
  `invoice_date` DATE NOT NULL,
  `subtotal` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `discount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_amount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `paid` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `due` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL DEFAULT 'completed',
  `payment_status` TEXT NOT NULL DEFAULT 'due',
  `notes` TEXT NULL,
  `parent_invoice_id` CHAR(36) NULL,
  `is_split` TINYINT(1) NOT NULL DEFAULT 0,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoices_invoice_no_key` (`invoice_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payments` (
  `id` CHAR(36) NOT NULL,
  `customer_id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NULL,
  `amount` DECIMAL(14,2) NOT NULL,
  `payment_date` DATE NOT NULL,
  `method` TEXT NULL DEFAULT 'cash',
  `bank_account_id` CHAR(36) NULL,
  `reference` TEXT NULL,
  `notes` TEXT NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `products` (
  `id` CHAR(36) NOT NULL,
  `name` TEXT NOT NULL,
  `sku` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `brand_id` CHAR(36) NULL,
  `category_id` CHAR(36) NULL,
  `cost_price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `sale_price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_rate` DECIMAL(6,3) NOT NULL DEFAULT 0,
  `quantity` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `alert_level` DECIMAL(14,2) NOT NULL DEFAULT 5,
  `unit` TEXT NULL DEFAULT 'pcs',
  `location` TEXT NULL,
  `image_url` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_sku_key` (`sku`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `profiles` (
  `id` CHAR(36) NOT NULL,
  `username` VARCHAR(191) NOT NULL,
  `full_name` TEXT NULL,
  `email` TEXT NULL,
  `phone` TEXT NULL,
  `address` TEXT NULL,
  `avatar_url` TEXT NULL,
  `status` ENUM('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `profiles_username_key` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_items` (
  `id` CHAR(36) NOT NULL,
  `purchase_id` CHAR(36) NOT NULL,
  `product_id` CHAR(36) NOT NULL,
  `brand_id` CHAR(36) NULL,
  `quantity` DECIMAL(14,2) NOT NULL,
  `cost_price` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_rate` DECIMAL(6,3) NOT NULL DEFAULT 0,
  `tax_amount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `line_total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchases` (
  `id` CHAR(36) NOT NULL,
  `purchase_no` VARCHAR(191) NOT NULL,
  `supplier_id` CHAR(36) NULL,
  `purchase_date` DATE NOT NULL,
  `reference` TEXT NULL,
  `subtotal` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `discount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `tax_amount` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `total` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `paid` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `due` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL DEFAULT 'completed',
  `payment_status` TEXT NOT NULL DEFAULT 'due',
  `notes` TEXT NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchases_purchase_no_key` (`purchase_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `role_meta` (
  `role` VARCHAR(191) NOT NULL,
  `label` TEXT NOT NULL,
  `description` TEXT NULL,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `role_permissions` (
  `id` CHAR(36) NOT NULL,
  `role` ENUM('super_admin','admin','manager','cashier','viewer') NOT NULL,
  `module` VARCHAR(191) NOT NULL,
  `action` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_permissions_role_module_action_key` (`role`,`module`,`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `stock_transactions` (
  `id` CHAR(36) NOT NULL,
  `product_id` CHAR(36) NOT NULL,
  `type` TEXT NOT NULL,
  `quantity` DECIMAL(14,2) NOT NULL,
  `unit_cost` DECIMAL(14,2) NULL,
  `reference` TEXT NULL,
  `ref_id` CHAR(36) NULL,
  `note` TEXT NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `supplier_ledger` (
  `id` CHAR(36) NOT NULL,
  `supplier_id` CHAR(36) NOT NULL,
  `entry_date` DATE NOT NULL,
  `ref_type` TEXT NOT NULL,
  `ref_id` CHAR(36) NULL,
  `reference` TEXT NULL,
  `description` TEXT NULL,
  `debit` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `credit` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `supplier_payments` (
  `id` CHAR(36) NOT NULL,
  `supplier_id` CHAR(36) NOT NULL,
  `purchase_id` CHAR(36) NULL,
  `amount` DECIMAL(14,2) NOT NULL,
  `payment_date` DATE NOT NULL,
  `method` TEXT NULL DEFAULT 'cash',
  `bank_account_id` CHAR(36) NULL,
  `reference` TEXT NULL,
  `notes` TEXT NULL,
  `user_id` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `suppliers` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `company` TEXT NULL,
  `phone` TEXT NULL,
  `email` TEXT NULL,
  `address` TEXT NULL,
  `tax_number` TEXT NULL,
  `notes` TEXT NULL,
  `opening_balance` DECIMAL(14,2) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `suppliers_code_key` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `system_settings` (
  `id` TINYINT(1) NOT NULL DEFAULT 1,
  `company_name` TEXT NOT NULL DEFAULT 'AutoParts POS',
  `company_address` TEXT NULL,
  `company_phone` TEXT NULL,
  `company_email` TEXT NULL,
  `company_website` TEXT NULL,
  `tax_number` TEXT NULL,
  `logo_data` TEXT NULL,
  `favicon_data` TEXT NULL,
  `currency_symbol` TEXT NOT NULL DEFAULT 'Rs.',
  `currency_code` TEXT NOT NULL DEFAULT 'PKR',
  `default_theme` TEXT NOT NULL DEFAULT 'light',
  `accent_color` TEXT NOT NULL DEFAULT 'amber',
  `tax_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `default_tax_rate` DECIMAL(6,3) NOT NULL DEFAULT 0,
  `invoice_prefix` TEXT NOT NULL DEFAULT 'INV',
  `low_stock_default` INT NOT NULL DEFAULT 5,
  `whatsapp_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_permissions` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `module` VARCHAR(191) NOT NULL,
  `action` VARCHAR(191) NOT NULL,
  `allowed` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_permissions_user_id_module_action_key` (`user_id`,`module`,`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_roles` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `role` ENUM('super_admin','admin','manager','cashier','viewer') NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_roles_user_id_role_key` (`user_id`,`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============ VIEWS ============
CREATE OR REPLACE VIEW `customer_balances` AS
SELECT c.id AS customer_id,
       c.opening_balance + COALESCE(SUM(l.debit),0) - COALESCE(SUM(l.credit),0) AS balance,
       COALESCE(SUM(l.debit),0) AS total_debit,
       COALESCE(SUM(l.credit),0) AS total_credit
FROM customers c LEFT JOIN customer_ledger l ON l.customer_id = c.id
GROUP BY c.id, c.opening_balance;

CREATE OR REPLACE VIEW `supplier_balances` AS
SELECT s.id AS supplier_id,
       s.opening_balance + COALESCE(SUM(l.credit),0) - COALESCE(SUM(l.debit),0) AS payable,
       COALESCE(SUM(l.debit),0) AS total_debit,
       COALESCE(SUM(l.credit),0) AS total_credit
FROM suppliers s LEFT JOIN supplier_ledger l ON l.supplier_id = s.id
GROUP BY s.id, s.opening_balance;

CREATE OR REPLACE VIEW `bank_balances` AS
SELECT b.id AS bank_account_id,
       b.opening_balance
         + COALESCE(SUM(CASE WHEN t.type='credit' THEN t.amount ELSE 0 END),0)
         - COALESCE(SUM(CASE WHEN t.type='debit' THEN t.amount ELSE 0 END),0) AS balance,
       COALESCE(SUM(CASE WHEN t.type='credit' THEN t.amount ELSE 0 END),0) AS total_credit,
       COALESCE(SUM(CASE WHEN t.type='debit' THEN t.amount ELSE 0 END),0) AS total_debit
FROM bank_accounts b LEFT JOIN bank_transactions t ON t.bank_account_id = b.id
GROUP BY b.id, b.opening_balance;

-- ============ INDEXES ============
CREATE INDEX `idx_audit_logs_created_at` ON `audit_logs`(`created_at`);
CREATE INDEX `idx_bank_transactions_bank_account_id` ON `bank_transactions`(`bank_account_id`);
CREATE INDEX `idx_bank_transactions_txn_date` ON `bank_transactions`(`txn_date`);
CREATE INDEX `idx_customer_ledger_customer_id` ON `customer_ledger`(`customer_id`);
CREATE INDEX `idx_customer_ledger_entry_date` ON `customer_ledger`(`entry_date`);
CREATE INDEX `idx_customer_vehicles_customer_id` ON `customer_vehicles`(`customer_id`);
CREATE INDEX `idx_customers_phone` ON `customers`(`phone`);
CREATE INDEX `idx_expenses_expense_date` ON `expenses`(`expense_date`);
CREATE INDEX `idx_invoice_items_invoice_id` ON `invoice_items`(`invoice_id`);
CREATE INDEX `idx_invoice_items_product_id` ON `invoice_items`(`product_id`);
CREATE INDEX `idx_invoices_customer_id` ON `invoices`(`customer_id`);
CREATE INDEX `idx_invoices_invoice_date` ON `invoices`(`invoice_date`);
CREATE INDEX `idx_invoices_vehicle_id` ON `invoices`(`vehicle_id`);
CREATE INDEX `idx_payments_customer_id` ON `payments`(`customer_id`);
CREATE INDEX `idx_payments_payment_date` ON `payments`(`payment_date`);
CREATE INDEX `idx_products_brand_id` ON `products`(`brand_id`);
CREATE INDEX `idx_products_category_id` ON `products`(`category_id`);
CREATE INDEX `idx_purchase_items_purchase_id` ON `purchase_items`(`purchase_id`);
CREATE INDEX `idx_purchases_purchase_date` ON `purchases`(`purchase_date`);
CREATE INDEX `idx_purchases_supplier_id` ON `purchases`(`supplier_id`);
CREATE INDEX `idx_stock_transactions_created_at` ON `stock_transactions`(`created_at`);
CREATE INDEX `idx_stock_transactions_product_id` ON `stock_transactions`(`product_id`);
CREATE INDEX `idx_supplier_ledger_entry_date` ON `supplier_ledger`(`entry_date`);
CREATE INDEX `idx_supplier_ledger_supplier_id` ON `supplier_ledger`(`supplier_id`);

-- ============ FOREIGN KEYS ============
ALTER TABLE `products` ADD CONSTRAINT `products_brand_id_fkey` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE SET NULL;
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL;
ALTER TABLE `stock_transactions` ADD CONSTRAINT `stock_transactions_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE;
ALTER TABLE `customer_vehicles` ADD CONSTRAINT `customer_vehicles_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE;
ALTER TABLE `bank_transactions` ADD CONSTRAINT `bank_transactions_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE CASCADE;
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON DELETE SET NULL;
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE SET NULL;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE SET NULL;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `customer_vehicles`(`id`) ON DELETE SET NULL;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_parent_invoice_id_fkey` FOREIGN KEY (`parent_invoice_id`) REFERENCES `invoices`(`id`) ON DELETE SET NULL;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_purchase_id_fkey` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE CASCADE;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_brand_id_fkey` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE SET NULL;
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE CASCADE;
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_purchase_id_fkey` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE SET NULL;
ALTER TABLE `supplier_payments` ADD CONSTRAINT `supplier_payments_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE SET NULL;
ALTER TABLE `invoice_items` ADD CONSTRAINT `invoice_items_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE CASCADE;
ALTER TABLE `invoice_items` ADD CONSTRAINT `invoice_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL;
ALTER TABLE `payments` ADD CONSTRAINT `payments_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE;
ALTER TABLE `payments` ADD CONSTRAINT `payments_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE SET NULL;
ALTER TABLE `payments` ADD CONSTRAINT `payments_bank_account_id_fkey` FOREIGN KEY (`bank_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE SET NULL;
ALTER TABLE `customer_ledger` ADD CONSTRAINT `customer_ledger_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE;
ALTER TABLE `supplier_ledger` ADD CONSTRAINT `supplier_ledger_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE CASCADE;

SET FOREIGN_KEY_CHECKS=1;-- ============================================================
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
-- ============================================================
-- 006 — Custom roles: role columns become open text (MySQL has no
--       "ALTER TYPE ... ADD VALUE"), role catalogue + role routines.
-- ============================================================
SET NAMES utf8mb4;

ALTER TABLE `user_roles`       MODIFY `role` VARCHAR(64) COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE `role_permissions` MODIFY `role` VARCHAR(64) COLLATE utf8mb4_unicode_ci NOT NULL;

INSERT INTO `role_meta` (`role`,`label`,`description`,`is_system`,`is_active`) VALUES
  ('super_admin','Super Admin','Full unrestricted access',1,1),
  ('admin','Administrator','Manages the whole shop except system ownership',1,1),
  ('manager','Manager','Operations, purchasing and reporting',1,1),
  ('cashier','Cashier','Counter billing and customers',1,1),
  ('viewer','Viewer','Read-only access',1,1)
ON DUPLICATE KEY UPDATE `label` = VALUES(`label`);

DROP PROCEDURE IF EXISTS `create_custom_role`;
DROP PROCEDURE IF EXISTS `update_role_meta`;
DROP PROCEDURE IF EXISTS `delete_custom_role`;
DROP PROCEDURE IF EXISTS `set_role_permissions`;

DELIMITER $$

-- Create (or re-activate) a role. Only the Super Admin may do this.
CREATE PROCEDURE `create_custom_role`(
  IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci,
  IN _key VARCHAR(191) COLLATE utf8mb4_unicode_ci,
  IN _label VARCHAR(191) COLLATE utf8mb4_unicode_ci,
  IN _description TEXT)
proc: BEGIN
  DECLARE k VARCHAR(191) COLLATE utf8mb4_unicode_ci;
  IF has_role(p_uid,'super_admin') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only the Super Admin can create roles';
  END IF;
  SET k = LOWER(COALESCE(NULLIF(_key,''), _label));
  SET k = LOWER(REGEXP_REPLACE(k, '[^a-zA-Z0-9]+', '_'));
  SET k = TRIM(BOTH '_' FROM k);
  IF k IS NULL OR k = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid role name';
  END IF;
  IF EXISTS (SELECT 1 FROM role_meta WHERE `role` = k) THEN
    UPDATE role_meta SET label = _label, description = _description, is_active = 1 WHERE `role` = k;
    SELECT k AS `role`, FALSE AS created;
    LEAVE proc;
  END IF;
  INSERT INTO role_meta (`role`,`label`,`description`,`is_system`) VALUES (k,_label,_description,0);
  CALL log_audit(p_uid,'create','roles',k,'Custom role created');
  SELECT k AS `role`, TRUE AS created;
END$$

CREATE PROCEDURE `update_role_meta`(
  IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci,
  IN _role VARCHAR(64) COLLATE utf8mb4_unicode_ci,
  IN _label VARCHAR(191) COLLATE utf8mb4_unicode_ci,
  IN _description TEXT,
  IN _is_active TINYINT(1))
BEGIN
  DECLARE v_system TINYINT(1);
  IF has_permission(p_uid,'users','permissions') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: users.permissions';
  END IF;
  SELECT is_system INTO v_system FROM role_meta WHERE `role` = _role;
  IF v_system IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Role not found';
  END IF;
  UPDATE role_meta
     SET label = COALESCE(NULLIF(_label,''), label),
         description = COALESCE(_description, description),
         is_active = IF(v_system = 1, 1, COALESCE(_is_active, is_active))
   WHERE `role` = _role;
  CALL log_audit(p_uid,'edit','users',_role,'Role updated');
END$$

CREATE PROCEDURE `delete_custom_role`(
  IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci,
  IN _role VARCHAR(64) COLLATE utf8mb4_unicode_ci)
BEGIN
  DECLARE v_system TINYINT(1); DECLARE n INT;
  IF has_permission(p_uid,'users','permissions') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: users.permissions';
  END IF;
  SELECT is_system INTO v_system FROM role_meta WHERE `role` = _role;
  IF v_system IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Role not found';
  END IF;
  IF v_system = 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Built-in roles cannot be deleted';
  END IF;
  SELECT COUNT(*) INTO n FROM user_roles WHERE `role` = _role;
  IF n > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This role is still assigned to one or more users';
  END IF;
  DELETE FROM role_permissions WHERE `role` = _role;
  DELETE FROM role_meta WHERE `role` = _role;
  CALL log_audit(p_uid,'delete','users',_role,'Role deleted');
  SELECT TRUE AS ok;
END$$

-- Replace the whole permission matrix of a role in one call.
-- _perms is a JSON array: [{"module":"invoices","action":"view"}, ...]
CREATE PROCEDURE `set_role_permissions`(
  IN p_uid CHAR(36) COLLATE utf8mb4_unicode_ci,
  IN _role VARCHAR(64) COLLATE utf8mb4_unicode_ci,
  IN _perms JSON)
BEGIN
  DECLARE n INT DEFAULT 0; DECLARE i INT DEFAULT 0;
  DECLARE m VARCHAR(64) COLLATE utf8mb4_unicode_ci;
  DECLARE a VARCHAR(64) COLLATE utf8mb4_unicode_ci;
  IF has_permission(p_uid,'users','permissions') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Permission denied: users.permissions';
  END IF;
  IF _role = 'super_admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Super Admin permissions cannot be changed';
  END IF;
  DELETE FROM role_permissions WHERE `role` = _role;
  SET n = JSON_LENGTH(_perms);
  WHILE i < n DO
    SET m = JSON_UNQUOTE(JSON_EXTRACT(_perms, CONCAT('$[', i, '].module')));
    SET a = JSON_UNQUOTE(JSON_EXTRACT(_perms, CONCAT('$[', i, '].action')));
    IF m IS NOT NULL AND a IS NOT NULL THEN
      INSERT IGNORE INTO role_permissions (`id`,`role`,`module`,`action`) VALUES (UUID(), _role, m, a);
    END IF;
    SET i = i + 1;
  END WHILE;
  CALL log_audit(p_uid,'update','users',_role,'Permissions updated');
END$$

DELIMITER ;
CREATE TABLE IF NOT EXISTS `auth_sessions` (
  `id` CHAR(36) PRIMARY KEY, `user_id` CHAR(36) NOT NULL, `token_hash` CHAR(64) NOT NULL UNIQUE,
  `expires_at` DATETIME(3) NOT NULL, `revoked_at` DATETIME(3) NULL, `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `idx_auth_sessions_user` (`user_id`), INDEX `idx_auth_sessions_expiry` (`expires_at`),
  CONSTRAINT `fk_auth_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `app_users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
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

DELIMITER ;-- ============================================================
-- 007 — Keep login credentials consistent (username OR email login)
-- Safe to run on a live database: no tables or rows are removed.
-- ============================================================
SET NAMES utf8mb4;

-- Repair existing accounts whose profile email is missing, so both lookups agree.
UPDATE `profiles` p JOIN `app_users` u ON u.id = p.id
   SET p.email = u.email
 WHERE p.email IS NULL OR p.email = '';

DELIMITER $$

-- Block a username/email that already belongs to someone else, whichever screen edits it.
DROP TRIGGER IF EXISTS `trg_profiles_identity_bu`$$
CREATE TRIGGER `trg_profiles_identity_bu` BEFORE UPDATE ON `profiles` FOR EACH ROW
BEGIN
  SET NEW.username = TRIM(NEW.username);
  IF NEW.username = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Username cannot be empty';
  END IF;
  IF NEW.email IS NOT NULL AND NEW.email <> '' THEN
    SET NEW.email = LOWER(TRIM(NEW.email));
    IF EXISTS (SELECT 1 FROM `app_users` WHERE LOWER(email) = NEW.email AND id <> NEW.id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This email is already used by another account';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM `app_users` WHERE LOWER(email) = LOWER(NEW.username) AND id <> NEW.id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This username is already taken';
  END IF;
END$$

-- When a profile email changes (Settings, Users screen, import), move the login email with it.
DROP TRIGGER IF EXISTS `trg_profiles_identity_au`$$
CREATE TRIGGER `trg_profiles_identity_au` AFTER UPDATE ON `profiles` FOR EACH ROW
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email <> '' AND NOT (NEW.email <=> OLD.email) THEN
    UPDATE `app_users` SET email = NEW.email, updated_at = NOW(3) WHERE id = NEW.id AND LOWER(email) <> NEW.email;
  END IF;
END$$

DELIMITER ;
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
INSERT IGNORE INTO system_settings (id, company_name, currency_symbol, currency_code) VALUES (1, 'AutoParts POS', 'Rs.', 'PKR');
