-- Add indexed full-text search for public product catalog queries.
CREATE FULLTEXT INDEX `products_catalog_fulltext`
ON `products`(`name`, `shortDescription`, `description`, `sku`);
