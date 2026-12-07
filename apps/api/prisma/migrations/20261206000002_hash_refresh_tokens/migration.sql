-- Preserve active refresh-token cookies while removing bearer secrets from database rows.
UPDATE `sessions`
SET `refreshToken` = LOWER(SHA2(`refreshToken`, 256));

UPDATE `refresh_tokens`
SET `token` = LOWER(SHA2(`token`, 256));
