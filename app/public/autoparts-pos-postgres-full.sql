/*
# Core schema — AutoParts POS (Postgres port)

Port of MySQL migrations 001_schema, 002_auth, 005_sessions, 008_invoice_labor
to PostgreSQL. All CHAR(36) PKs become uuid with gen_random_uuid() defaults.
TINYINT(1) becomes boolean. ENUM becomes varchar. DATETIME(3) becomes timestamptz.

## New tables (30 total)
- app_users, profiles, user_roles, user_permissions, role_meta, role_permissions
- auth_sessions, app_sequences, audit_logs, system_settings, invoice_settings
- brands, categories, products, stock_transactions
- customers, customer_vehicles, customer_ledger
- suppliers, supplier_ledger, supplier_payments
- purchases, purchase_items
- invoices, invoice_items, invoice_labor, payments
- bank_accounts, bank_transactions, expense_categories, expenses

## Views (3)
- customer_balances, supplier_balances, bank_balances

## Security
- RLS enabled on all tables; permissive policies for anon+authenticated
  (the Express server enforces its own auth/permission layer via stored functions).
- Grants: CRUD to anon + authenticated on all tables.
*/

-- ============ AUTH / USER TABLES ============
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(191) UNIQUE NOT NULL,
  encrypted_password varchar(255) NOT NULL,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(191) UNIQUE NOT NULL,
  full_name text,
  email text,
  phone text,
  address text,
  avatar_url text,
  status varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES app_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role),
  CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  module varchar(191) NOT NULL,
  action varchar(191) NOT NULL,
  allowed boolean NOT NULL DEFAULT true,
  CONSTRAINT user_permissions_user_id_module_action_key UNIQUE (user_id, module, action),
  CONSTRAINT user_permissions_user_id_fkey FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS role_meta (
  role varchar(191) PRIMARY KEY,
  label text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role varchar(64) NOT NULL,
  module varchar(191) NOT NULL,
  action varchar(191) NOT NULL,
  CONSTRAINT role_permissions_role_module_action_key UNIQUE (role, module, action)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token_hash char(64) UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_auth_sessions_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS app_sequences (
  name varchar(64) PRIMARY KEY,
  value bigint NOT NULL DEFAULT 0
);

INSERT INTO app_sequences (name, value) VALUES
  ('customer_code_seq', 0), ('supplier_code_seq', 0), ('purchase_no_seq', 0), ('invoice_no_seq', 0)
ON CONFLICT (name) DO NOTHING;

-- ============ AUDIT ============
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  username text,
  action text NOT NULL,
  module text NOT NULL,
  reference text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- ============ SETTINGS ============
CREATE TABLE IF NOT EXISTS system_settings (
  id smallint PRIMARY KEY DEFAULT 1,
  company_name text NOT NULL DEFAULT 'AutoParts POS',
  company_address text,
  company_phone text,
  company_email text,
  company_website text,
  tax_number text,
  logo_data text,
  favicon_data text,
  currency_symbol text NOT NULL DEFAULT 'Rs.',
  currency_code text NOT NULL DEFAULT 'PKR',
  default_theme text NOT NULL DEFAULT 'light',
  accent_color text NOT NULL DEFAULT 'amber',
  tax_enabled boolean NOT NULL DEFAULT false,
  default_tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  invoice_prefix text NOT NULL DEFAULT 'INV',
  low_stock_default integer NOT NULL DEFAULT 5,
  whatsapp_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_settings (
  paper_size varchar(191) PRIMARY KEY,
  design text NOT NULL DEFAULT 'design1',
  primary_color text NOT NULL DEFAULT '#b45309',
  show_logo boolean NOT NULL DEFAULT true,
  show_address boolean NOT NULL DEFAULT true,
  show_phone boolean NOT NULL DEFAULT true,
  show_email boolean NOT NULL DEFAULT true,
  show_website boolean NOT NULL DEFAULT true,
  show_vehicle boolean NOT NULL DEFAULT true,
  show_tax boolean NOT NULL DEFAULT true,
  header_note text,
  footer_note text NOT NULL DEFAULT 'Thank you for your business.',
  terms text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  enabled boolean NOT NULL DEFAULT true,
  show_payment_info boolean NOT NULL DEFAULT true,
  show_bank_details boolean NOT NULL DEFAULT false,
  show_signature boolean NOT NULL DEFAULT true,
  show_discount_column boolean NOT NULL DEFAULT true,
  show_terms boolean NOT NULL DEFAULT true,
  company_name_override text,
  bank_details text,
  payment_info text
);

-- ============ PRODUCT TAXONOMY ============
CREATE TABLE IF NOT EXISTS brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(191) UNIQUE NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(191) UNIQUE NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ PRODUCTS ============
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku varchar(191) UNIQUE NOT NULL,
  description text,
  brand_id uuid,
  category_id uuid,
  cost_price numeric(14,2) NOT NULL DEFAULT 0,
  sale_price numeric(14,2) NOT NULL DEFAULT 0,
  tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  quantity numeric(14,2) NOT NULL DEFAULT 0,
  alert_level numeric(14,2) NOT NULL DEFAULT 5,
  unit text DEFAULT 'pcs',
  location text,
  image_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL,
  CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_products_brand_id ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);

-- ============ STOCK ============
CREATE TABLE IF NOT EXISTS stock_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  type text NOT NULL,
  quantity numeric(14,2) NOT NULL,
  unit_cost numeric(14,2),
  reference text,
  ref_id uuid,
  note text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_transactions_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_product_id ON stock_transactions(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_created_at ON stock_transactions(created_at);

-- ============ CUSTOMERS ============
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(191) UNIQUE NOT NULL,
  name text NOT NULL,
  phone varchar(191),
  whatsapp text,
  email text,
  address text,
  city text,
  notes text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

CREATE TABLE IF NOT EXISTS customer_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  name text NOT NULL,
  make text,
  model text,
  model_year integer,
  registration_no text,
  chassis_no text,
  engine_no text,
  color text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_vehicles_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_customer_vehicles_customer_id ON customer_vehicles(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_vehicles_reg ON customer_vehicles(registration_no);

CREATE TABLE IF NOT EXISTS customer_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  entry_date date NOT NULL,
  ref_type text NOT NULL,
  ref_id uuid,
  reference text,
  description text,
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_ledger_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer_id ON customer_ledger(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_entry_date ON customer_ledger(entry_date);

-- ============ SUPPLIERS ============
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(191) UNIQUE NOT NULL,
  name text NOT NULL,
  company text,
  phone text,
  email text,
  address text,
  tax_number text,
  notes text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS supplier_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  entry_date date NOT NULL,
  ref_type text NOT NULL,
  ref_id uuid,
  reference text,
  description text,
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_ledger_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_supplier_ledger_supplier_id ON supplier_ledger(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_ledger_entry_date ON supplier_ledger(entry_date);

-- ============ PURCHASES (before supplier_payments FK) ============
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_no varchar(191) UNIQUE NOT NULL,
  supplier_id uuid,
  purchase_date date NOT NULL,
  reference text,
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  discount numeric(14,2) NOT NULL DEFAULT 0,
  tax_amount numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL DEFAULT 0,
  paid numeric(14,2) NOT NULL DEFAULT 0,
  due numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  payment_status text NOT NULL DEFAULT 'due',
  notes text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT purchases_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_purchases_purchase_date ON purchases(purchase_date);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier_id ON purchases(supplier_id);

CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL,
  product_id uuid NOT NULL,
  brand_id uuid,
  quantity numeric(14,2) NOT NULL,
  cost_price numeric(14,2) NOT NULL DEFAULT 0,
  tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  tax_amount numeric(14,2) NOT NULL DEFAULT 0,
  line_total numeric(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT purchase_items_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  CONSTRAINT purchase_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  CONSTRAINT purchase_items_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id ON purchase_items(purchase_id);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  purchase_id uuid,
  amount numeric(14,2) NOT NULL,
  payment_date date NOT NULL,
  method text DEFAULT 'cash',
  bank_account_id uuid,
  reference text,
  notes text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_payments_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
  CONSTRAINT supplier_payments_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE SET NULL
);

-- ============ BANK (before payments/expenses FK) ============
CREATE TABLE IF NOT EXISTS bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name text NOT NULL,
  account_title text NOT NULL,
  account_number text,
  branch text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_account_id uuid NOT NULL,
  txn_date date NOT NULL,
  type text NOT NULL,
  amount numeric(14,2) NOT NULL,
  description text,
  reference text,
  method text,
  ref_type text,
  ref_id uuid,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bank_transactions_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_bank_account_id ON bank_transactions(bank_account_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_txn_date ON bank_transactions(txn_date);

-- ============ INVOICES ============
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no varchar(191) UNIQUE NOT NULL,
  customer_id uuid,
  vehicle_id uuid,
  invoice_date date NOT NULL,
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  labor_total numeric(14,2) NOT NULL DEFAULT 0,
  discount numeric(14,2) NOT NULL DEFAULT 0,
  tax_amount numeric(14,2) NOT NULL DEFAULT 0,
  tax_enabled boolean NOT NULL DEFAULT false,
  total numeric(14,2) NOT NULL DEFAULT 0,
  paid numeric(14,2) NOT NULL DEFAULT 0,
  due numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  payment_status text NOT NULL DEFAULT 'due',
  notes text,
  parent_invoice_id uuid,
  is_split boolean NOT NULL DEFAULT false,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoices_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
  CONSTRAINT invoices_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES customer_vehicles(id) ON DELETE SET NULL,
  CONSTRAINT invoices_parent_invoice_id_fkey FOREIGN KEY (parent_invoice_id) REFERENCES invoices(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_date ON invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_vehicle_id ON invoices(vehicle_id);

CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  product_id uuid,
  product_name text NOT NULL,
  sku text,
  quantity numeric(14,2) NOT NULL,
  sale_price numeric(14,2) NOT NULL DEFAULT 0,
  discount numeric(14,2) NOT NULL DEFAULT 0,
  tax_rate numeric(6,3) NOT NULL DEFAULT 0,
  tax_amount numeric(14,2) NOT NULL DEFAULT 0,
  line_total numeric(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT invoice_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_product_id ON invoice_items(product_id);

CREATE TABLE IF NOT EXISTS invoice_labor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  description varchar(255) NOT NULL,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_labor_invoice_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_invoice_labor_invoice ON invoice_labor(invoice_id);

-- ============ PAYMENTS ============
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  invoice_id uuid,
  amount numeric(14,2) NOT NULL,
  payment_date date NOT NULL,
  method text DEFAULT 'cash',
  bank_account_id uuid,
  reference text,
  notes text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  CONSTRAINT payments_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments(payment_date);

-- ============ EXPENSES ============
CREATE TABLE IF NOT EXISTS expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(191) UNIQUE NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category_id uuid,
  amount numeric(14,2) NOT NULL,
  expense_date date NOT NULL,
  method text DEFAULT 'cash',
  bank_account_id uuid,
  reference text,
  description text,
  attachment_url text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT expenses_category_id_fkey FOREIGN KEY (category_id) REFERENCES expense_categories(id) ON DELETE SET NULL,
  CONSTRAINT expenses_bank_account_id_fkey FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_expense_date ON expenses(expense_date);

-- ============ VIEWS ============
CREATE OR REPLACE VIEW customer_balances AS
SELECT c.id AS customer_id,
       c.opening_balance + COALESCE(SUM(l.debit), 0) - COALESCE(SUM(l.credit), 0) AS balance,
       COALESCE(SUM(l.debit), 0) AS total_debit,
       COALESCE(SUM(l.credit), 0) AS total_credit
FROM customers c
LEFT JOIN customer_ledger l ON l.customer_id = c.id
GROUP BY c.id, c.opening_balance;

CREATE OR REPLACE VIEW supplier_balances AS
SELECT s.id AS supplier_id,
       s.opening_balance + COALESCE(SUM(l.credit), 0) - COALESCE(SUM(l.debit), 0) AS payable,
       COALESCE(SUM(l.debit), 0) AS total_debit,
       COALESCE(SUM(l.credit), 0) AS total_credit
FROM suppliers s
LEFT JOIN supplier_ledger l ON l.supplier_id = s.id
GROUP BY s.id, s.opening_balance;

CREATE OR REPLACE VIEW bank_balances AS
SELECT b.id AS bank_account_id,
       b.opening_balance
         + COALESCE(SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN t.type = 'debit' THEN t.amount ELSE 0 END), 0) AS balance,
       COALESCE(SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE 0 END), 0) AS total_credit,
       COALESCE(SUM(CASE WHEN t.type = 'debit' THEN t.amount ELSE 0 END), 0) AS total_debit
FROM bank_accounts b
LEFT JOIN bank_transactions t ON t.bank_account_id = b.id
GROUP BY b.id, b.opening_balance;

-- ============ RLS + GRANTS ============
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'app_users','profiles','user_roles','user_permissions','role_meta','role_permissions',
    'auth_sessions','app_sequences','audit_logs','system_settings','invoice_settings',
    'brands','categories','products','stock_transactions',
    'customers','customer_vehicles','customer_ledger',
    'suppliers','supplier_ledger','supplier_payments',
    'purchases','purchase_items',
    'invoices','invoice_items','invoice_labor','payments',
    'bank_accounts','bank_transactions',
    'expense_categories','expenses'
  ]) LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO anon, authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_select', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO anon, authenticated USING (true)', t || '_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_insert', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT TO anon, authenticated WITH CHECK (true)', t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_update', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true)', t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_delete', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR DELETE TO anon, authenticated USING (true)', t || '_delete', t);
  END LOOP;
END $$;

GRANT SELECT ON customer_balances, supplier_balances, bank_balances TO anon, authenticated;
/*
# Helper functions, auto-codes, triggers, and updated_at maintenance

Port of MySQL migration 002_sequences_triggers + 007_login_identity_sync.

## Functions
- next_val(seq_name): atomically increments and returns a counter from app_sequences
- json_txt(j, p): returns NULL for missing keys / empty strings / JSON null (helper for stored procs)
- has_role(user_id, role): boolean — checks user_roles
- is_active_user(user_id): boolean — checks profiles.status
- has_permission(user_id, module, action): boolean — super_admin bypass, then user override, then role perms

## Triggers
- trg_customers_bi: auto-generate code CUS-##### if empty
- trg_suppliers_bi: auto-generate code SUP-##### if empty
- trg_purchases_bi: auto-generate purchase_no PUR-YYYY-###### if empty
- trg_stock_apply_ai: update products.quantity on stock insert
- trg_stock_apply_ad: reverse products.quantity on stock delete
- set_updated_at(): generic trigger function for updated_at columns
- trg_profiles_identity_bu: validate unique username/email, sync with app_users
- trg_profiles_identity_au: propagate email change to app_users

## Grants
- EXECUTE on helper functions granted to anon, authenticated
*/

-- ============ SEQUENCE HELPER ============
CREATE OR REPLACE FUNCTION next_val(seq_name text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v bigint;
BEGIN
  UPDATE app_sequences SET value = value + 1 WHERE name = seq_name RETURNING value INTO v;
  IF v IS NULL THEN
    INSERT INTO app_sequences (name, value) VALUES (seq_name, 1) ON CONFLICT (name) DO UPDATE SET value = app_sequences.value + 1 RETURNING value INTO v;
  END IF;
  RETURN v;
END $$;

-- ============ JSON HELPER ============
CREATE OR REPLACE FUNCTION json_txt(j jsonb, p text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT NULLIF(NULLIF(NULLIF(j #>> string_to_array(p, '.'), 'null'), ''), NULL);
$$;

-- ============ ROLE / PERMISSION HELPERS ============
CREATE OR REPLACE FUNCTION has_role(_user_id uuid, _role text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION is_active_user(_user_id uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = _user_id AND status = 'active');
$$;

CREATE OR REPLACE FUNCTION has_permission(_user_id uuid, _module text, _action text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE ov boolean;
BEGIN
  IF _user_id IS NULL THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = _user_id AND status = 'active') THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = 'super_admin') THEN RETURN true; END IF;
  SELECT allowed INTO ov FROM user_permissions WHERE user_id = _user_id AND module = _module AND action = _action LIMIT 1;
  IF ov IS NOT NULL THEN RETURN ov; END IF;
  RETURN EXISTS (
    SELECT 1 FROM role_permissions rp
    JOIN user_roles ur ON ur.role = rp.role
    WHERE ur.user_id = _user_id AND rp.module = _module AND rp.action = _action
  );
END $$;

-- ============ AUDIT LOG ============
CREATE OR REPLACE FUNCTION log_audit(p_uid uuid, _action text, _module text, _reference text, _description text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO audit_logs (id, user_id, username, action, module, reference, description)
  VALUES (gen_random_uuid(), p_uid, (SELECT username FROM profiles WHERE id = p_uid), _action, _module, _reference, _description);
END $$;

-- ============ AUTO-CODE TRIGGERS ============
CREATE OR REPLACE FUNCTION trg_customers_bi() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.code IS NULL OR NEW.code = '' THEN
    NEW.code := 'CUS-' || lpad(next_val('customer_code_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_customers_bi ON customers;
CREATE TRIGGER trg_customers_bi BEFORE INSERT ON customers
FOR EACH ROW EXECUTE FUNCTION trg_customers_bi();

CREATE OR REPLACE FUNCTION trg_suppliers_bi() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.code IS NULL OR NEW.code = '' THEN
    NEW.code := 'SUP-' || lpad(next_val('supplier_code_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_suppliers_bi ON suppliers;
CREATE TRIGGER trg_suppliers_bi BEFORE INSERT ON suppliers
FOR EACH ROW EXECUTE FUNCTION trg_suppliers_bi();

CREATE OR REPLACE FUNCTION trg_purchases_bi() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.purchase_no IS NULL OR NEW.purchase_no = '' THEN
    NEW.purchase_no := 'PUR-' || to_char(now(), 'YYYY') || '-' || lpad(next_val('purchase_no_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_purchases_bi ON purchases;
CREATE TRIGGER trg_purchases_bi BEFORE INSERT ON purchases
FOR EACH ROW EXECUTE FUNCTION trg_purchases_bi();

-- ============ STOCK TRIGGERS ============
CREATE OR REPLACE FUNCTION trg_stock_apply_ai() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE products SET quantity = quantity + NEW.quantity, updated_at = now() WHERE id = NEW.product_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_stock_apply_ai ON stock_transactions;
CREATE TRIGGER trg_stock_apply_ai AFTER INSERT ON stock_transactions
FOR EACH ROW EXECUTE FUNCTION trg_stock_apply_ai();

CREATE OR REPLACE FUNCTION trg_stock_apply_ad() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE products SET quantity = quantity - OLD.quantity, updated_at = now() WHERE id = OLD.product_id;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_stock_apply_ad ON stock_transactions;
CREATE TRIGGER trg_stock_apply_ad AFTER DELETE ON stock_transactions
FOR EACH ROW EXECUTE FUNCTION trg_stock_apply_ad();

-- ============ UPDATED_AT MAINTENANCE ============
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'products','customers','customer_vehicles','suppliers','purchases','invoices',
    'profiles','bank_accounts','expenses','system_settings','invoice_settings',
    'role_meta','expense_categories','brands','categories','app_users'
  ]) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_ua ON %s', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_ua BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- ============ LOGIN IDENTITY SYNC (007 port) ============
-- Repair existing accounts whose profile email is missing
UPDATE profiles p SET email = u.email
FROM app_users u WHERE u.id = p.id AND (p.email IS NULL OR p.email = '');

CREATE OR REPLACE FUNCTION trg_profiles_identity_bu() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  NEW.username := btrim(NEW.username);
  IF NEW.username = '' THEN
    RAISE EXCEPTION 'Username cannot be empty';
  END IF;
  IF NEW.email IS NOT NULL AND NEW.email <> '' THEN
    NEW.email := lower(btrim(NEW.email));
    IF EXISTS (SELECT 1 FROM app_users WHERE lower(email) = lower(NEW.email) AND id <> NEW.id) THEN
      RAISE EXCEPTION 'This email is already used by another account';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM app_users WHERE lower(email) = lower(NEW.username) AND id <> NEW.id) THEN
    RAISE EXCEPTION 'This username is already taken';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_profiles_identity_bu ON profiles;
CREATE TRIGGER trg_profiles_identity_bu BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION trg_profiles_identity_bu();

CREATE OR REPLACE FUNCTION trg_profiles_identity_au() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email <> '' AND NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE app_users SET email = NEW.email, updated_at = now()
    WHERE id = NEW.id AND lower(email) <> lower(NEW.email);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_profiles_identity_au ON profiles;
CREATE TRIGGER trg_profiles_identity_au AFTER UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION trg_profiles_identity_au();

-- ============ GRANTS ============
GRANT EXECUTE ON FUNCTION next_val(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION json_txt(jsonb, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION has_role(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION is_active_user(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION has_permission(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION log_audit(uuid, text, text, text, text) TO anon, authenticated;
