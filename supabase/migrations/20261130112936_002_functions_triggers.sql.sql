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
