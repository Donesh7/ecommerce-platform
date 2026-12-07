-- Unique constraints already provide indexes for exact lookups. Remove the
-- duplicate non-unique indexes to reduce index storage and write amplification.
-- Conditional DDL also handles databases where db:push already applied the
-- updated Prisma schema before this migration is deployed.

SET @drop_users_email_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'users' AND index_name = 'users_email_idx') > 0,
  'DROP INDEX `users_email_idx` ON `users`',
  'SELECT 1'
);
PREPARE drop_users_email_idx_stmt FROM @drop_users_email_idx;
EXECUTE drop_users_email_idx_stmt;
DEALLOCATE PREPARE drop_users_email_idx_stmt;

SET @drop_categories_slug_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'categories' AND index_name = 'categories_slug_idx') > 0,
  'DROP INDEX `categories_slug_idx` ON `categories`',
  'SELECT 1'
);
PREPARE drop_categories_slug_idx_stmt FROM @drop_categories_slug_idx;
EXECUTE drop_categories_slug_idx_stmt;
DEALLOCATE PREPARE drop_categories_slug_idx_stmt;

SET @drop_products_slug_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'products' AND index_name = 'products_slug_idx') > 0,
  'DROP INDEX `products_slug_idx` ON `products`',
  'SELECT 1'
);
PREPARE drop_products_slug_idx_stmt FROM @drop_products_slug_idx;
EXECUTE drop_products_slug_idx_stmt;
DEALLOCATE PREPARE drop_products_slug_idx_stmt;

SET @drop_products_sku_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'products' AND index_name = 'products_sku_idx') > 0,
  'DROP INDEX `products_sku_idx` ON `products`',
  'SELECT 1'
);
PREPARE drop_products_sku_idx_stmt FROM @drop_products_sku_idx;
EXECUTE drop_products_sku_idx_stmt;
DEALLOCATE PREPARE drop_products_sku_idx_stmt;

SET @drop_coupons_code_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'coupons' AND index_name = 'coupons_code_idx') > 0,
  'DROP INDEX `coupons_code_idx` ON `coupons`',
  'SELECT 1'
);
PREPARE drop_coupons_code_idx_stmt FROM @drop_coupons_code_idx;
EXECUTE drop_coupons_code_idx_stmt;
DEALLOCATE PREPARE drop_coupons_code_idx_stmt;

SET @drop_sessions_token_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'sessions' AND index_name = 'sessions_token_idx') > 0,
  'DROP INDEX `sessions_token_idx` ON `sessions`',
  'SELECT 1'
);
PREPARE drop_sessions_token_idx_stmt FROM @drop_sessions_token_idx;
EXECUTE drop_sessions_token_idx_stmt;
DEALLOCATE PREPARE drop_sessions_token_idx_stmt;

SET @drop_sessions_refresh_token_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'sessions' AND index_name = 'sessions_refreshToken_idx') > 0,
  'DROP INDEX `sessions_refreshToken_idx` ON `sessions`',
  'SELECT 1'
);
PREPARE drop_sessions_refresh_token_idx_stmt FROM @drop_sessions_refresh_token_idx;
EXECUTE drop_sessions_refresh_token_idx_stmt;
DEALLOCATE PREPARE drop_sessions_refresh_token_idx_stmt;

SET @drop_email_verification_token_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'email_verification_tokens' AND index_name = 'email_verification_tokens_token_idx') > 0,
  'DROP INDEX `email_verification_tokens_token_idx` ON `email_verification_tokens`',
  'SELECT 1'
);
PREPARE drop_email_verification_token_idx_stmt FROM @drop_email_verification_token_idx;
EXECUTE drop_email_verification_token_idx_stmt;
DEALLOCATE PREPARE drop_email_verification_token_idx_stmt;

SET @drop_refresh_token_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'refresh_tokens' AND index_name = 'refresh_tokens_token_idx') > 0,
  'DROP INDEX `refresh_tokens_token_idx` ON `refresh_tokens`',
  'SELECT 1'
);
PREPARE drop_refresh_token_idx_stmt FROM @drop_refresh_token_idx;
EXECUTE drop_refresh_token_idx_stmt;
DEALLOCATE PREPARE drop_refresh_token_idx_stmt;

SET @drop_password_reset_token_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'password_reset_tokens' AND index_name = 'password_reset_tokens_token_idx') > 0,
  'DROP INDEX `password_reset_tokens_token_idx` ON `password_reset_tokens`',
  'SELECT 1'
);
PREPARE drop_password_reset_token_idx_stmt FROM @drop_password_reset_token_idx;
EXECUTE drop_password_reset_token_idx_stmt;
DEALLOCATE PREPARE drop_password_reset_token_idx_stmt;

SET @drop_carts_user_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'carts' AND index_name = 'carts_userId_idx') > 0,
  'DROP INDEX `carts_userId_idx` ON `carts`',
  'SELECT 1'
);
PREPARE drop_carts_user_idx_stmt FROM @drop_carts_user_idx;
EXECUTE drop_carts_user_idx_stmt;
DEALLOCATE PREPARE drop_carts_user_idx_stmt;

SET @drop_carts_session_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'carts' AND index_name = 'carts_sessionId_idx') > 0,
  'DROP INDEX `carts_sessionId_idx` ON `carts`',
  'SELECT 1'
);
PREPARE drop_carts_session_idx_stmt FROM @drop_carts_session_idx;
EXECUTE drop_carts_session_idx_stmt;
DEALLOCATE PREPARE drop_carts_session_idx_stmt;

SET @drop_coupon_usages_order_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'coupon_usages' AND index_name = 'coupon_usages_orderId_idx') > 0,
  'DROP INDEX `coupon_usages_orderId_idx` ON `coupon_usages`',
  'SELECT 1'
);
PREPARE drop_coupon_usages_order_idx_stmt FROM @drop_coupon_usages_order_idx;
EXECUTE drop_coupon_usages_order_idx_stmt;
DEALLOCATE PREPARE drop_coupon_usages_order_idx_stmt;

SET @drop_orders_number_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_orderNumber_idx') > 0,
  'DROP INDEX `orders_orderNumber_idx` ON `orders`',
  'SELECT 1'
);
PREPARE drop_orders_number_idx_stmt FROM @drop_orders_number_idx;
EXECUTE drop_orders_number_idx_stmt;
DEALLOCATE PREPARE drop_orders_number_idx_stmt;
