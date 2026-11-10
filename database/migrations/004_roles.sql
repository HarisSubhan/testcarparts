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
