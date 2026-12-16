# Production deployment guide

This guide documents the production setup and current deployment observations. It does not deploy or publish anything. The Vercel and Railway services are currently enabled. The latest deployments predate the local chatbot and email-verification changes in this workspace.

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

On 2026-12-16, Railway reports the API service online with a successful deployment, and MySQL and Redis are online. A read-only health request returned HTTP 200 and healthy database/Redis status. The current API project is `reliable-liberation`. The Hugging Face token and all SMTP variables are absent from the API service, so chat replies, email verification, and password-reset email delivery are unavailable until those providers are configured. No Railway deployment or variable changes were made during this inspection.

Vercel reports the latest production deployment as Ready, created nine days before this inspection. Its production environment has no environment variables. In particular, `VITE_API_URL` is missing, so the frontend falls back to same-origin `/api/v1` requests rather than calling Railway. Add `VITE_API_URL` with the Railway API origin and redeploy the frontend after configuring the API. No Vercel settings or deployment were changed during this inspection.

The schema has an initial migration, a composite product full-text index migration, data migrations that hash existing password-reset and refresh tokens while preserving outstanding emailed links and active sessions, and a conditional cleanup migration that removes redundant non-unique indexes covered by unique indexes. For a fresh database, `start:prod` applies all six migrations. If Railway's existing database was initialized with `db:push`, do not apply the initial migration to it as-is: first take a backup and compare the live schema to `apps/api/prisma/schema.prisma`. The current Prisma schema includes the full-text index and omits the redundant indexes. Earlier read-only checks found index drift in the Railway database and no `_prisma_migrations` table. Do not run `db:push` or apply migrations to Railway without first verifying the current schema and migration history. The existing `EmailVerificationToken` table now stores SHA-256 hashes of one-use verification tokens, which are consumed when email is verified.

### First administrator on a fresh production database

Migrations create tables but do not insert role, permission, or administrator records. After migrations have completed and before opening the storefront, run this one-time command from the Railway API service's repository root:

```sh
pnpm --filter=@ecommerce/api bootstrap:super-admin
```

For that one-off execution only, set `BOOTSTRAP_SUPER_ADMIN_CONFIRM=CREATE_INITIAL_SUPER_ADMIN`, `BOOTSTRAP_SUPER_ADMIN_EMAIL`, and `BOOTSTRAP_SUPER_ADMIN_PASSWORD` in the service environment. The password must be unique, at least 20 characters, and meet the application's character requirements. Optional `BOOTSTRAP_SUPER_ADMIN_FIRST_NAME` and `BOOTSTRAP_SUPER_ADMIN_LAST_NAME` default to Store Administrator. The command is restricted to production and a remote MySQL URL, refuses existing admin/super-admin accounts or a registered email, creates the standard roles and permissions in one transaction, and serializes concurrent bootstrap attempts. Remove the one-time confirmation and password variables from Railway immediately after it succeeds. Never run the destructive local `db:seed` command against Railway.

This is for a fresh database with no administrator accounts. A previous count-only Railway review found one active customer, no admin/super-admin accounts, and no role/permission mappings. Recheck the current users and role/permission records before using it; the command intentionally stops if it finds any administrator or super-admin and does not replace accounts.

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
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, and `EMAIL_FROM` for email/password registration verification and password recovery. Use a verified sender domain; production rejects reserved example sender domains. Port 465 uses implicit TLS (`SMTP_SECURE=true`); port 587 uses STARTTLS (`SMTP_SECURE=false`), which the API requires for production SMTP connections.
- `HF_TOKEN` for the Hugging Face Inference Providers chatbot. Keep this token only in Railway, with Inference Providers permission. `HF_MODEL` is optional and defaults to `Qwen/Qwen3-14B`, which is currently listed as publicly accessible and served by DeepInfra. Provider pricing can change, so check the Hugging Face model page before use.
- `MOCK_PAYMENT_ENABLED=true` only when the local payment interface should remain available; this does not connect a real payment provider
- `USER_RATE_LIMIT_MAX=300` and `USER_RATE_LIMIT_WINDOW_MS=60000` are optional per-account limits; Redis shares the counters across API instances, and authenticated API requests fail closed if Redis is unavailable

Do not add `.env` files to either service or expose server credentials through Vercel variables.

## Vercel storefront

Import the repository with the root directory set to the repository root. `vercel.json` configures the workspace install, web build, output directory, and SPA fallback.

Set this build-time variable in Vercel:

- `VITE_API_URL`: `https://ecommerce-platform-production-17341d68.up.railway.app` (the public Railway API origin, without `/api/v1`; the app adds that path itself)
- `VITE_GOOGLE_CLIENT_ID`: the same Google OAuth 2.0 Web client ID as the API's `GOOGLE_CLIENT_ID`, only if Google sign-in is enabled

`vercel.json` adds the storefront's response security headers. Its CSP limits executable scripts to the same origin and Google Identity Services, disallows framing and plugin content, and allows HTTPS API and product-image origins. The policy permits inline styles for the current UI. The remaining headers disable MIME sniffing, restrict referrers, and turn off unused camera, microphone, and location permissions.

The Vercel origin must exactly match `CORS_ORIGIN` in Railway. Redeploy the frontend after changing `VITE_API_URL`, because Vite embeds it during the build.

## Railway MySQL backup and recovery

Database dumps do not include uploaded files. Include the API volume in the backup and restore plan so product and category images are restored with the database.

An earlier read-only check on 2026-12-06 found Railway MySQL PITR disabled, with no PITR backup schedule or on-demand backups listed. Railway reports its current `mysql:8` image and custom startup command are unsupported for PITR; enabling it would require changing the image/startup configuration and a service rollout. The CLI check does not establish whether separate volume snapshots are scheduled, so review the service’s **Backups** tab before accepting customer data. No backup configuration was changed. Before accepting customer data, review the current database service and backup settings. Railway supports manual snapshots and daily, weekly, and monthly schedules; its current documented default retention is 6 days for daily, 27 days for weekly, and 89 days for monthly snapshots. Confirm the retention and storage cost against the required recovery point and recovery time.

For point-in-time recovery (PITR), Railway's current MySQL feature archives binlogs to a Railway bucket and retains a 7-day recovery window. The latest restorable point trails writes by about one minute. Enabling PITR on the stock MySQL template changes it to Railway's MySQL image and redeploys the database service; Railway documents a brief service downtime for this change. PITR storage and database-to-bucket egress are billed. Do not enable it until a maintenance window and its platform-side effects are approved.

A Railway volume-backup restore stages a new volume and requires review before the owner clicks **Deploy**. A MySQL PITR restore creates a separate sibling database service and leaves the original untouched; changing `DATABASE_URL` to cut over is a separate, manual step. Test restores in a non-production environment, verify connectivity, schema, row counts, and application reads, and keep the original service until the recovered database has been validated. Record the chosen schedule, retention, RPO/RTO, restore owner, and cutover/rollback steps before going live.

Official references: [Railway volume backups](https://docs.railway.com/volumes/backups), [Railway MySQL](https://docs.railway.com/databases/mysql), and [Railway point-in-time recovery](https://docs.railway.com/volumes/point-in-time-recovery). Backup configuration was not inspected during the 2026-12-16 deployment check.

## Before opening the site

1. Confirm the API `/health` response reports both database and Redis healthy. This returned HTTP 200 during the 2026-12-16 check.
2. Confirm product catalog, account registration/login, address save, checkout, order history, and admin access against the deployed services.
3. Confirm cookie login works across the Vercel and Railway origins and the browser reports secure cookies.
4. Configure production SMTP, then verify a real registration email and password-reset email. Both flows are currently blocked because the Railway API has no SMTP settings.
5. Configure `HF_TOKEN`, then verify a chat request. The widget is currently blocked because the Railway API has no token.
6. Confirm the payment screen describes the local payment interface accurately; no real Razorpay behavior is implemented.
7. Configure and test the Railway backup/recovery plan, then review schema migration operations before accepting customer data.

Keep all environment values in the service secret stores. Never paste secrets into chat or commit them to the repository.
