CREATE TABLE IF NOT EXISTS `auth_sessions` (
  `id` CHAR(36) PRIMARY KEY, `user_id` CHAR(36) NOT NULL, `token_hash` CHAR(64) NOT NULL UNIQUE,
  `expires_at` DATETIME(3) NOT NULL, `revoked_at` DATETIME(3) NULL, `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `idx_auth_sessions_user` (`user_id`), INDEX `idx_auth_sessions_expiry` (`expires_at`),
  CONSTRAINT `fk_auth_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `app_users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
