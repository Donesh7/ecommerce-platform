-- Reconcile databases that were initialized with an older db:push schema
-- before the current composite indexes and ACTIVE account default were added.
-- Each index is checked by name so this is safe for fresh schemas as well.

SET @add_addresses_user_default_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'addresses' AND index_name = 'addresses_userId_isDefault_createdAt_idx') = 0,
  'CREATE INDEX `addresses_userId_isDefault_createdAt_idx` ON `addresses` (`userId`, `isDefault`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_addresses_user_default_created_stmt FROM @add_addresses_user_default_created;
EXECUTE add_addresses_user_default_created_stmt;
DEALLOCATE PREPARE add_addresses_user_default_created_stmt;

SET @drop_addresses_user_default = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'addresses' AND index_name = 'addresses_userId_isDefault_idx') > 0,
  'DROP INDEX `addresses_userId_isDefault_idx` ON `addresses`',
  'SELECT 1'
);
PREPARE drop_addresses_user_default_stmt FROM @drop_addresses_user_default;
EXECUTE drop_addresses_user_default_stmt;
DEALLOCATE PREPARE drop_addresses_user_default_stmt;

SET @add_coupons_active_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'coupons' AND index_name = 'coupons_isActive_createdAt_idx') = 0,
  'CREATE INDEX `coupons_isActive_createdAt_idx` ON `coupons` (`isActive`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_coupons_active_created_stmt FROM @add_coupons_active_created;
EXECUTE add_coupons_active_created_stmt;
DEALLOCATE PREPARE add_coupons_active_created_stmt;

SET @add_notifications_user_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'notifications' AND index_name = 'notifications_userId_createdAt_idx') = 0,
  'CREATE INDEX `notifications_userId_createdAt_idx` ON `notifications` (`userId`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_notifications_user_created_stmt FROM @add_notifications_user_created;
EXECUTE add_notifications_user_created_stmt;
DEALLOCATE PREPARE add_notifications_user_created_stmt;

SET @add_notifications_user_read_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'notifications' AND index_name = 'notifications_userId_isRead_createdAt_idx') = 0,
  'CREATE INDEX `notifications_userId_isRead_createdAt_idx` ON `notifications` (`userId`, `isRead`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_notifications_user_read_created_stmt FROM @add_notifications_user_read_created;
EXECUTE add_notifications_user_read_created_stmt;
DEALLOCATE PREPARE add_notifications_user_read_created_stmt;

SET @add_orders_user_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_userId_createdAt_idx') = 0,
  'CREATE INDEX `orders_userId_createdAt_idx` ON `orders` (`userId`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_orders_user_created_stmt FROM @add_orders_user_created;
EXECUTE add_orders_user_created_stmt;
DEALLOCATE PREPARE add_orders_user_created_stmt;

SET @add_orders_user_status_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_userId_status_createdAt_idx') = 0,
  'CREATE INDEX `orders_userId_status_createdAt_idx` ON `orders` (`userId`, `status`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_orders_user_status_created_stmt FROM @add_orders_user_status_created;
EXECUTE add_orders_user_status_created_stmt;
DEALLOCATE PREPARE add_orders_user_status_created_stmt;

SET @add_orders_status_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_status_createdAt_idx') = 0,
  'CREATE INDEX `orders_status_createdAt_idx` ON `orders` (`status`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_orders_status_created_stmt FROM @add_orders_status_created;
EXECUTE add_orders_status_created_stmt;
DEALLOCATE PREPARE add_orders_status_created_stmt;

SET @drop_orders_user_status = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_userId_status_idx') > 0,
  'DROP INDEX `orders_userId_status_idx` ON `orders`',
  'SELECT 1'
);
PREPARE drop_orders_user_status_stmt FROM @drop_orders_user_status;
EXECUTE drop_orders_user_status_stmt;
DEALLOCATE PREPARE drop_orders_user_status_stmt;

SET @add_payments_order_status_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'payments' AND index_name = 'payments_orderId_status_createdAt_idx') = 0,
  'CREATE INDEX `payments_orderId_status_createdAt_idx` ON `payments` (`orderId`, `status`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_payments_order_status_created_stmt FROM @add_payments_order_status_created;
EXECUTE add_payments_order_status_created_stmt;
DEALLOCATE PREPARE add_payments_order_status_created_stmt;

SET @add_products_category_status_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'products' AND index_name = 'products_categoryId_status_createdAt_idx') = 0,
  'CREATE INDEX `products_categoryId_status_createdAt_idx` ON `products` (`categoryId`, `status`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_products_category_status_created_stmt FROM @add_products_category_status_created;
EXECUTE add_products_category_status_created_stmt;
DEALLOCATE PREPARE add_products_category_status_created_stmt;

SET @add_products_status_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'products' AND index_name = 'products_status_createdAt_idx') = 0,
  'CREATE INDEX `products_status_createdAt_idx` ON `products` (`status`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_products_status_created_stmt FROM @add_products_status_created;
EXECUTE add_products_status_created_stmt;
DEALLOCATE PREPARE add_products_status_created_stmt;

SET @add_refunds_order_status = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'refunds' AND index_name = 'refunds_orderId_status_idx') = 0,
  'CREATE INDEX `refunds_orderId_status_idx` ON `refunds` (`orderId`, `status`)',
  'SELECT 1'
);
PREPARE add_refunds_order_status_stmt FROM @add_refunds_order_status;
EXECUTE add_refunds_order_status_stmt;
DEALLOCATE PREPARE add_refunds_order_status_stmt;

SET @add_refunds_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'refunds' AND index_name = 'refunds_createdAt_idx') = 0,
  'CREATE INDEX `refunds_createdAt_idx` ON `refunds` (`createdAt`)',
  'SELECT 1'
);
PREPARE add_refunds_created_stmt FROM @add_refunds_created;
EXECUTE add_refunds_created_stmt;
DEALLOCATE PREPARE add_refunds_created_stmt;

SET @add_reviews_product_approved_created = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'reviews' AND index_name = 'reviews_productId_isApproved_createdAt_idx') = 0,
  'CREATE INDEX `reviews_productId_isApproved_createdAt_idx` ON `reviews` (`productId`, `isApproved`, `createdAt`)',
  'SELECT 1'
);
PREPARE add_reviews_product_approved_created_stmt FROM @add_reviews_product_approved_created;
EXECUTE add_reviews_product_approved_created_stmt;
DEALLOCATE PREPARE add_reviews_product_approved_created_stmt;

-- The FK support index in older db:push schemas has a different name. Add
-- Prisma's expected index before removing the old one, so the FK stays indexed.
SET @add_orders_coupon_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_couponId_idx') = 0,
  'CREATE INDEX `orders_couponId_idx` ON `orders` (`couponId`)',
  'SELECT 1'
);
PREPARE add_orders_coupon_idx_stmt FROM @add_orders_coupon_idx;
EXECUTE add_orders_coupon_idx_stmt;
DEALLOCATE PREPARE add_orders_coupon_idx_stmt;

SET @drop_orders_coupon_fkey_idx = IF(
  (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'orders' AND index_name = 'orders_couponId_fkey') > 0,
  'DROP INDEX `orders_couponId_fkey` ON `orders`',
  'SELECT 1'
);
PREPARE drop_orders_coupon_fkey_idx_stmt FROM @drop_orders_coupon_fkey_idx;
EXECUTE drop_orders_coupon_fkey_idx_stmt;
DEALLOCATE PREPARE drop_orders_coupon_fkey_idx_stmt;

SET @user_status_default = (
  SELECT column_default FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'status'
);
SET @set_user_status_default = IF(
  LOWER(COALESCE(@user_status_default, '')) <> 'active',
  'ALTER TABLE `users` ALTER COLUMN `status` SET DEFAULT ''ACTIVE''',
  'SELECT 1'
);
PREPARE set_user_status_default_stmt FROM @set_user_status_default;
EXECUTE set_user_status_default_stmt;
DEALLOCATE PREPARE set_user_status_default_stmt;
