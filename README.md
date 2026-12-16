# E-commerce Platform

A pnpm workspace containing a React/Vite customer storefront and admin area, an Express API, and shared TypeScript packages. The API uses Prisma with MySQL and Redis. Checkout currently uses the app's local payment simulation; no real payment gateway is configured.

## Local setup

Requirements: Node.js 20 or newer, pnpm 9 or newer, and Docker with Docker Compose.

1. Install workspace dependencies:

   ```sh
   pnpm install
   ```

2. Copy `.env.example` to `apps/api/.env` and set strong local values for the JWT and session secrets. The API and Prisma CLI run from `apps/api`, so this is where their local environment file is loaded. The checked-in Compose configuration uses local MySQL and Redis defaults; use those only for local development.

   Local password recovery and account verification use Mailpit from Docker Compose. Open `http://localhost:8025` to inspect emails. These local SMTP settings are only for development; production needs SMTP settings from the provider you choose. Without SMTP, password recovery and new email/password registration are unavailable, and the pages show the delivery error.

3. Start MySQL, Redis, and the local Mailpit inbox:

   ```sh
   pnpm docker:up
   ```

   Mailpit accepts SMTP on `localhost:1025` and provides its inbox at `http://localhost:8025`. Registration sends a 24-hour, single-use verification link. Password reset links expire after one hour.

4. Generate the Prisma client, apply the current schema, and seed the catalog without clearing existing records:

   ```sh
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed:catalog
   ```

5. Run the API and storefront in separate terminals:

   ```sh
   pnpm dev:api
   pnpm dev:web
   ```

   The Vite app runs at `http://localhost:5173`; the API runs at `http://localhost:3000` with routes under `/api/v1`.

   Alternatively, after Docker services and the database are ready, run both apps in one terminal with `pnpm dev`.

## Useful commands

```sh
pnpm build             # Build all workspace packages/apps
pnpm build:web         # Build the customer/admin web app
pnpm build:api         # Build the API and its workspace dependencies
pnpm test              # Run API and web unit tests
pnpm test:integration  # Run API integration suites against ecommerce_test
pnpm test:e2e          # Run browser journeys (resets only ecommerce_e2e_test)
pnpm --filter=api test:email-integration  # Test reset email through local Mailpit
pnpm db:studio         # Open Prisma Studio
pnpm db:seed           # Optional full local demo seed; clears local ecommerce data
pnpm docker:logs       # Follow local database/cache logs
pnpm docker:down       # Stop local MySQL, Redis, and Mailpit
```

See [docs/api-reference.md](docs/api-reference.md) for the API route and access-control inventory. The public route index is `GET http://localhost:3000/api/v1`; `/health`, `/health/ready`, and `/health/live` are also available directly from the API origin.

The Playwright suite runs with one worker, starts an isolated API on port 3001 and Vite on 5174, and covers 15 browser journeys plus an API health/catalog smoke check and a bounded search-load check (16 tests total). Journeys cover registration/login, password recovery through local Mailpit, HTTP-only cookie refresh, wishlist and reviews, Buy Now, cart checkout, saved-address persistence, guest login redirect, and admin category/product/coupon creation, customer-role and permission changes, analytics, audit history, and local refund approval. The search check sends 64 requests at concurrency 8 against the seeded catalog and records latency percentiles. The admin journeys verify views and mutations against the live API and database; stubbed scenarios also cover dashboard and operational screen states. Browser sessions use HTTP-only auth cookies. The suite creates and resets only the dedicated local `ecommerce_e2e_test` database, seeds the demo catalog, and creates its test-only super-admin fixture there. Keep Docker running while the suite executes. `E2E_DATABASE_URL` can override the local test database URL, but it must point to the local `ecommerce_e2e_test` database; the API startup script refuses other database names.

For a local backup/restore smoke check, use `apps/api/scripts/backup-e2e-db.sh` and `apps/api/scripts/restore-e2e-db.sh` from `apps/api`, with `E2E_DATABASE_URL` set to the local `ecommerce_e2e_test` MySQL URL and `BACKUP_FILE` set to a new SQL file path. Both scripts refuse other database names, schemes, or hosts; backup publishes a completed dump atomically and refuses to overwrite an existing file. Restore replaces data only in the dedicated E2E database. These scripts are for development verification and do not replace a production backup plan.

The optional full demo seed is destructive: it clears the local `ecommerce` database before repopulating sample data. It refuses to run outside `NODE_ENV=development` or against a non-local/non-`ecommerce` database. Set unique `DEMO_SUPER_ADMIN_PASSWORD` and `DEMO_ADMIN_PASSWORD` values (at least 16 characters) in `apps/api/.env` before running it; no shared admin passwords are built into the source. The Playwright suite uses the separate catalog-only seed instead.

Deployment configuration and current service observations are documented in [docs/production-deployment.md](docs/production-deployment.md). That guide does not publish anything.

## Current limitations

- Email/password recovery depends on SMTP being configured in the runtime environment.
- Email/password registration requires SMTP so the account verification link can be delivered. Google sign-in continues to use the Google-verified email flow.
- The shopping assistant requires `HF_TOKEN` on the API service. It reads active product data from the database and sends chat completion requests to Hugging Face Inference Providers. The token must remain server-side.
- Product and category image uploads use local disk; production requires a mounted persistent volume. Image resizing, CDN delivery, malware scanning, and automatic cleanup of unused uploads are not included.
- Some planned capabilities are partial; see the completion plan in [ARCHITECTURE.md](ARCHITECTURE.md).
- Vercel and Railway production services are active, but the chatbot and email-verification code in this workspace is not deployed yet. Check `docs/production-deployment.md` for required settings before publishing it. Never commit `.env` files or paste secrets into chat.

## Project layout

- `apps/web`: storefront, account/checkout, and admin UI
- `apps/api`: Express routes, domain modules, and Prisma schema/seeds
- `packages/config`: shared runtime configuration
- `packages/infrastructure`: Prisma, Redis, logging, and event utilities
- `packages/shared-types`: shared domain/API types
- `packages/validation`: shared Zod validation schemas
- `infrastructure/docker`: local MySQL and Redis Compose setup
