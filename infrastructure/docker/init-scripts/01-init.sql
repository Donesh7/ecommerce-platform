-- MySQL Initialization Script
-- This runs automatically when the MySQL container starts for the first time

-- Create database if not exists (handled by MYSQL_DATABASE env var)
-- CREATE DATABASE IF NOT EXISTS `ecommerce` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Keep integration-test data isolated from the development catalog.
CREATE DATABASE IF NOT EXISTS `ecommerce_test` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON `ecommerce_test`.* TO 'ecommerce'@'%';
-- Isolate browser E2E transactions from both development and integration-test data.
CREATE DATABASE IF NOT EXISTS `ecommerce_e2e_test` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON `ecommerce_e2e_test`.* TO 'ecommerce'@'%';
FLUSH PRIVILEGES;

-- Use the database
USE `ecommerce`;

-- Create user if not exists (handled by MYSQL_USER env var)
-- CREATE USER IF NOT EXISTS 'ecommerce'@'%' IDENTIFIED BY 'ecommerce123';
-- GRANT ALL PRIVILEGES ON `ecommerce`.* TO 'ecommerce'@'%';
-- FLUSH PRIVILEGES;

-- Set default character set and collation for the session
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET CHARACTER SET utf8mb4;
SET SESSION collation_connection = 'utf8mb4_unicode_ci';

-- Create UUID function if not exists (MySQL 8.0+ has UUID())
-- Note: MySQL 8.0.13+ supports UUID_TO_BIN and BIN_TO_UUID for binary UUID storage

-- Enable event scheduler for cleanup tasks
SET GLOBAL event_scheduler = ON;

-- Create a stored procedure for cleaning up expired sessions
DELIMITER //

CREATE PROCEDURE IF NOT EXISTS `cleanup_expired_sessions`()
BEGIN
  DELETE FROM `sessions` WHERE `expiresAt` < NOW();
END //

CREATE PROCEDURE IF NOT EXISTS `cleanup_expired_refresh_tokens`()
BEGIN
  DELETE FROM `refresh_tokens` WHERE `expiresAt` < NOW();
END //

CREATE PROCEDURE IF NOT EXISTS `cleanup_old_audit_logs`()
BEGIN
  DELETE FROM `audit_logs` WHERE `createdAt` < DATE_SUB(NOW(), INTERVAL 1 YEAR);
END //

DELIMITER ;

-- Create events for automatic cleanup (run daily)
CREATE EVENT IF NOT EXISTS `daily_cleanup_sessions`
ON SCHEDULE EVERY 1 DAY
STARTS CURRENT_TIMESTAMP
DO CALL `cleanup_expired_sessions`();

CREATE EVENT IF NOT EXISTS `daily_cleanup_refresh_tokens`
ON SCHEDULE EVERY 1 DAY
STARTS CURRENT_TIMESTAMP
DO CALL `cleanup_expired_refresh_tokens`();

CREATE EVENT IF NOT EXISTS `monthly_cleanup_audit_logs`
ON SCHEDULE EVERY 1 MONTH
STARTS CURRENT_TIMESTAMP
DO CALL `cleanup_old_audit_logs`();

-- Show status
SELECT 'MySQL initialization complete' AS status;
