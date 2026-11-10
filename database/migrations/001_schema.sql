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

SET FOREIGN_KEY_CHECKS=1;