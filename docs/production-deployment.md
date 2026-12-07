# Production deployment guide

This guide documents the eventual deployment shape. It does not deploy or publish anything. Keep the Vercel and Railway projects paused until the application has been reviewed and the owner authorizes deployment.

## Service layout

- Vercel serves the React/Vite app from the repository root using `vercel.json`.
- Railway runs the Express API from the same pnpm workspace.
- Railway MySQL stores application data; Railway Redis is required by the API at startup and backs shared request rate limits.
- The API serves uploaded product/category images from a Railway volume. Create and mount a persistent volume at `/data`, then set `UPLOAD_DIR=/data/uploads` on the API service. The API rejects relative upload paths in production. This lightweight implementation does not include image resizing, CDN distribution, or malware scanning.
- The API must be public over HTTPS so the Vercel app can call it.

## Railway API service

Use the repository root as the service root so pnpm can resolve workspace packages.

- Build command: `pnpm db:generate && pnpm build`
- Start command: `pnpm --filter=@ecommerce/api start:prod` (runs `prisma migrate deploy` before starting the API)
- Health check path: `/health`
- Add Railway MySQL and Redis services, then set `DATABASE_URL` and `REDIS_URL` on the API service using the private connection URLs provided by Railway.

On 2026-12-06, a read-only Railway check showed the API service in `Failed` state and stopped with zero replicas, while MySQL and Redis were online. Its latest build log says Railpack detected no start command. The current workspace root and `apps/api` package both define start scripts, but this project folder has no Git metadata to match local files to the failed deployment snapshot. A value-redacted production-variable check found required `API_URL` missing; other required API configuration checks passed. `MOCK_PAYMENT_ENABLED` is enabled, while production SMTP is not configured, so password recovery will remain unavailable there until SMTP is chosen and configured. Keep the service paused; when deployment is authorized, verify the selected source snapshot and repository-root setting, set the HTTPS `API_URL`, then explicitly confirm the build command, `pnpm --filter=@ecommerce/api start:prod` start command, and `/health` health check. No Railway settings or deployment were changed during this inspection.

The schema has an initial migration, a composite product full-text index migration, data migrations that hash existing password-reset and refresh tokens while preserving outstanding emailed links and active sessions, and a conditional cleanup migration that removes redundant non-unique indexes covered by unique indexes. For a fresh database, `start:prod` applies all six migrations. If Railway's existing database was initialized with `db:push`, do not apply the initial migration to it as-is: first take a backup and compare the live schema to `apps/api/prisma/schema.prisma`. The current Prisma schema includes the full-text index and omits the redundant indexes. A read-only 2026-12-06 diff of the current Railway database found matching tables and columns but index drift (including the missing full-text and current composite indexes), extra legacy indexes, a `users.status` default of `PENDING_VERIFICATION`, and no `_prisma_migrations` table. A count-only query found two unexpired sessions, two unexpired refresh-token rows, and no unexpired password-reset tokens; the pending token migrations hash stored values and must be applied once after a verified backup. A disposable local database simulating those schema differences reached zero Prisma drift after marking only `20261205000000_initial_schema` applied and applying the five remaining migrations. This tested plan still requires a verified Railway backup and review of outstanding token records before execution: back up first, baseline only the initial schema migration, and leave `20261206000000_products_fulltext_search` pending so it creates the missing index. Do not run `db:push` or apply migrations to Railway while deployments are paused. The legacy email-verification token table remains mapped for data compatibility, but no API route issues or consumes verification tokens.

### First administrator on a fresh production database

Migrations create tables but do not insert role, permission, or administrator records. After migrations have completed and before opening the storefront, run this one-time command from the Railway API service's repository root:

```sh
pnpm --filter=@ecommerce/api bootstrap:super-admin
```

For that one-off execution only, set `BOOTSTRAP_SUPER_ADMIN_CONFIRM=CREATE_INITIAL_SUPER_ADMIN`, `BOOTSTRAP_SUPER_ADMIN_EMAIL`, and `BOOTSTRAP_SUPER_ADMIN_PASSWORD` in the service environment. The password must be unique, at least 20 characters, and meet the application's character requirements. Optional `BOOTSTRAP_SUPER_ADMIN_FIRST_NAME` and `BOOTSTRAP_SUPER_ADMIN_LAST_NAME` default to Store Administrator. The command is restricted to production and a remote MySQL URL, refuses existing admin/super-admin accounts or a registered email, creates the standard roles and permissions in one transaction, and serializes concurrent bootstrap attempts. Remove the one-time confirmation and password variables from Railway immediately after it succeeds. Never run the destructive local `db:seed` command against Railway.

This is for a fresh database with no administrator accounts. A count-only Railway review found one active customer, no admin/super-admin accounts, and no role/permission mappings, so the guarded bootstrap should be suitable after backup and migration if the chosen real email is unused. For an existing Railway database, inspect the current users and role/permission records first; the command intentionally stops if it finds any administrator or super-admin and does not replace accounts. Do not run it while the project remains paused.

### Initial production catalog

A fresh database has no categories or products. After bootstrapping the super-admin, sign in to the storefront and use the protected admin dashboard to create the store's real categories, products, images, prices, and inventory before inviting customers. Do not run `pnpm --filter=@ecommerce/api db:seed` on Railway; it is destructive and development-only. `db:seed:catalog` inserts sample merchandise and is intended for local/E2E environments, not for populating a production store.

Set these API variables:

- `NODE_ENV=production`
- `PORT` to Railway's injected port, if required by the service configuration
- `APP_URL` to the public Vercel site origin
- `API_URL` to the public Railway API origin
- `UPLOAD_DIR=/data/uploads` on the API service, with a persistent Railway volume mounted at `/data`; uploaded image URLs use the API's public origin
- `CORS_ORIGIN` to the exact public Vercel origin, without a trailing slash
- `CORS_CREDENTIALS=true`
- `COOKIE_SECURE=true`
- `COOKIE_SAME_SITE=none` because the Vercel and Railway default domains are cross-site
- Leave `COOKIE_DOMAIN` blank when using unrelated Vercel and Railway domains
- Generate separate, strong `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `SESSION_SECRET` values; do not reuse them between environments
- `GOOGLE_CLIENT_ID` only if Google sign-in should be available. Create a Google OAuth 2.0 Web client, add the exact Vercel origin as an authorized JavaScript origin, and use its client ID for both this API variable and Vercel's `VITE_GOOGLE_CLIENT_ID`. The API verifies the signed Google ID token and requires its audience to match this client ID; no Google client secret is used by this flow.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, and `EMAIL_FROM` only if password-reset email should be enabled. Use a verified sender domain; production rejects reserved example sender domains. Port 465 uses implicit TLS (`SMTP_SECURE=true`); port 587 uses STARTTLS (`SMTP_SECURE=false`), which the API requires for production SMTP connections.
- `MOCK_PAYMENT_ENABLED=true` only when the local payment interface should remain available; this does not connect a real payment provider
- `USER_RATE_LIMIT_MAX=300` and `USER_RATE_LIMIT_WINDOW_MS=60000` are optional per-account limits; Redis shares the counters across API instances, and authenticated API requests fail closed if Redis is unavailable

Do not add `.env` files to either service or expose server credentials through Vercel variables.

## Vercel storefront

Import the repository with the root directory set to the repository root. `vercel.json` configures the workspace install, web build, output directory, and SPA fallback.

Set this build-time variable in Vercel:

- `VITE_API_URL`: the public Railway API origin, without `/api/v1` (the app adds that path itself)
- `VITE_GOOGLE_CLIENT_ID`: the same Google OAuth 2.0 Web client ID as the API's `GOOGLE_CLIENT_ID`, only if Google sign-in is enabled

`vercel.json` adds the storefront's response security headers. Its CSP limits executable scripts to the same origin and Google Identity Services, disallows framing and plugin content, and allows HTTPS API and product-image origins. The policy permits inline styles for the current UI. The remaining headers disable MIME sniffing, restrict referrers, and turn off unused camera, microphone, and location permissions.

The Vercel origin must exactly match `CORS_ORIGIN` in Railway. Redeploy the frontend after changing `VITE_API_URL`, because Vite embeds it during the build.

## Railway MySQL backup and recovery

Database dumps do not include uploaded files. Include the API volume in the backup and restore plan so product and category images are restored with the database.

Do not enable or change Railway database recovery settings while the project is paused. A read-only check on 2026-12-06 found Railway MySQL PITR disabled, with no PITR backup schedule or on-demand backups listed. Railway reports its current `mysql:8` image and custom startup command are unsupported for PITR; enabling it would require changing the image/startup configuration and a service rollout. The CLI check does not establish whether separate volume snapshots are scheduled, so review the service’s **Backups** tab before accepting customer data. No backup configuration was changed. Before accepting customer data, the owner should review the current database service and enable backups from its **Backups** tab. Railway supports manual snapshots and daily, weekly, and monthly schedules; its current documented default retention is 6 days for daily, 27 days for weekly, and 89 days for monthly snapshots. Confirm the retention and storage cost against the required recovery point and recovery time.

For point-in-time recovery (PITR), Railway's current MySQL feature archives binlogs to a Railway bucket and retains a 7-day recovery window. The latest restorable point trails writes by about one minute. Enabling PITR on the stock MySQL template changes it to Railway's MySQL image and redeploys the database service; Railway documents a brief service downtime for this change. PITR storage and database-to-bucket egress are billed. Do not enable it until a maintenance window and its platform-side effects are approved.

A Railway volume-backup restore stages a new volume and requires review before the owner clicks **Deploy**. A MySQL PITR restore creates a separate sibling database service and leaves the original untouched; changing `DATABASE_URL` to cut over is a separate, manual step. Test restores in a non-production environment, verify connectivity, schema, row counts, and application reads, and keep the original service until the recovered database has been validated. Record the chosen schedule, retention, RPO/RTO, restore owner, and cutover/rollback steps before going live.

Official references: [Railway volume backups](https://docs.railway.com/volumes/backups), [Railway MySQL](https://docs.railway.com/databases/mysql), and [Railway point-in-time recovery](https://docs.railway.com/volumes/point-in-time-recovery). These settings have not been enabled or tested in the paused project.

## Before opening the site

1. Confirm the API `/health` response reports both database and Redis healthy.
2. Confirm product catalog, account registration/login, address save, checkout, order history, and admin access against the deployed services.
3. Confirm cookie login works across the Vercel and Railway origins and the browser reports secure cookies.
4. Confirm password recovery only if SMTP is configured.
5. Confirm the payment screen describes the local payment interface accurately; no real Razorpay behavior is implemented.
6. Configure and test the Railway backup/recovery plan, then review schema migration operations before accepting customer data.

Keep all environment values in the service secret stores. Never paste secrets into chat or commit them to the repository.
