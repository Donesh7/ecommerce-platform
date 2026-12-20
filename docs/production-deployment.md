# Production deployment

Deploy the storefront to Vercel, the API to Render, and the database to TiDB Cloud. The API also requires a Redis compatible service for shared rate limits. These steps describe a fresh deployment; existing databases require a reviewed migration plan.

## 1. TiDB Cloud

1. Open [TiDB Cloud](https://tidbcloud.com/) and select the `ecommerce-db` cluster. Check its status and region. Create an application database and a user with the permissions needed for the application and migrations.
2. Open **Connect**, select **Public Endpoint** and **Prisma**, and copy the connection string into Render's secret environment settings. Use the TLS settings and CA instructions provided by TiDB. URL encode special characters in the password. Allow the Render outbound IP ranges in TiDB's network settings.
3. Use a fresh database for the baseline in `apps/api/prisma-tidb/migrations`. This baseline is separate from the historical MySQL migrations. Do not apply it to a populated database. Back up and compare schemas and migration histories before planning any data transfer or baselining.

TiDB does not support MySQL full text indexes in every region. Catalog search uses Prisma substring filters. The TiDB baseline excludes the historical full text index. Future schema changes need new migrations in the TiDB migration directory; do not edit an applied baseline.

[TiDB Prisma guide](https://docs.pingcap.com/tidb/dev/dev-guide-sample-application-nodejs-prisma/)

## 2. Render API

Connect the GitHub repository to a Render Blueprint using `render.yaml`. The blueprint uses free web and Key Value instances. Free web services sleep after inactivity and lose uploaded files on restart. Use external image URLs for durable catalog images. Select a region near TiDB and Redis before creation.

The blueprint provisions a free Render Key Value instance and supplies `REDIS_URL`. Its data is lost on restart. Set the following environment variables in Render:

- `DATABASE_URL`: TiDB Prisma connection string with strict TLS.
- `APP_URL`: public Vercel origin, for example `https://ecommerce-web-bay-ten.vercel.app`.
- `API_URL`: public Render service origin, without a path.
- `CORS_ORIGIN`: exact Vercel origin, without a trailing slash.
- `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET`: separate random secrets. The blueprint generates values.
- `UPLOAD_DIR=/tmp/uploads`: temporary storage. Uploaded files are lost on restart or redeploy.
- `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `CORS_CREDENTIALS=true`: needed for the separate origins. Leave `COOKIE_DOMAIN` unset.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, and `EMAIL_FROM` with your mail provider for verification and password recovery.
- Set `HF_TOKEN` for the shopping assistant and optionally `HF_MODEL`. Set `GOOGLE_CLIENT_ID` if enabling Google sign in.

The build installs the workspace, generates Prisma Client and compiles packages. The start command runs the TiDB migrations before starting the compiled API because free services do not support predeploy commands. Render supplies `PORT`; `/health` checks database and Redis connectivity.

After the first successful migration, use the Render shell to run `pnpm --filter=@ecommerce/api bootstrap:super-admin` with temporary `BOOTSTRAP_SUPER_ADMIN_CONFIRM=CREATE_INITIAL_SUPER_ADMIN`, `BOOTSTRAP_SUPER_ADMIN_EMAIL`, and `BOOTSTRAP_SUPER_ADMIN_PASSWORD` environment variables. Use a unique password of at least 20 characters satisfying the application policy. Remove temporary variables afterward. Never use the destructive demo seed in production.

The blueprint enables the local mock payment interface so demo checkout completes. It records simulated payments and collects no money. Disable `MOCK_PAYMENT_ENABLED` for public production until a real gateway is integrated, and keep checkout closed during that period. Docker starts with the TiDB migration command.

[Render disks](https://render.com/docs/disks) · [Render blueprints](https://render.com/docs/blueprint-spec)

## 3. Vercel storefront

Use the existing Vercel project or import the repository with the repository root as the root directory. `vercel.json` sets the install command, web build, output and SPA fallback.

Set `VITE_API_URL` to the public Render origin without `/api/v1`. If Google sign in is enabled, set `VITE_GOOGLE_CLIENT_ID` to the same client ID as the API and authorize the Vercel origin in Google Cloud. Redeploy Vercel after changing build variables.

## 4. Verify and cut over

Check Render `/health` returns 200 with healthy database and Redis status. Open the Vercel storefront and verify catalog search, login, cookie behavior, email delivery, admin access and image persistence across a redeploy. Configure database backups and verify a restore. Review browser cookie restrictions for cross-site cookies; custom domains under the same parent domain can help.

Keep the old deployment and database available until any required data transfer and the new deployment have been verified. Remove the old services only after the cutover and rollback window. Never commit credentials or put server secrets in Vercel's `VITE_` variables.
