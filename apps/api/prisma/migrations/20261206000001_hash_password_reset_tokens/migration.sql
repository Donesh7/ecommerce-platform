-- Preserve any outstanding reset links while moving stored tokens to one-way hashes.
UPDATE `password_reset_tokens`
SET `token` = LOWER(SHA2(`token`, 256));
