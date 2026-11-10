-- ============================================================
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
