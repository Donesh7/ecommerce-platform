# Enterprise E-Commerce Platform - Architecture & Implementation Plan

## 1. Project Status (reviewed 2026-12-07)

| Component | Status | Version | Notes |
|-----------|--------|---------|-------|
| Node.js | Installed | - | Workspace requires Node.js 20+ |
| pnpm | Installed | 12.x | Workspace and lockfile are present |
| Docker Compose | Verified locally | 5.7.x | MySQL 8, Redis 7, and Mailpit were healthy after the one-worker E2E run on 2026-12-06; the post-integration check on 2026-12-07 showed about 1,000 MiB combined use across MySQL, Redis, and Mailpit, each below its 7.748 GiB container limit; all three remained healthy. |
| API configuration | Verified locally | - | The initial runtime smoke covered 95 route definitions plus the versioned index and direct health endpoints (99 probes total); there were no unmatched-route responses or 5xx errors. The two subsequently added protected admin product list/detail routes are covered by API integration tests. The later `/images/upload` endpoint has authenticated route/RBAC and image-serving integration coverage. Protected routes returned expected auth rejections, invalid public inputs returned validation errors, and missing test resources returned domain 404s. Local SMTP recovery is wired to Mailpit. |
| API tests | Verified locally | Vitest 4 | 75 unit tests passed on 2026-12-07; 48 integration tests across 9 suites passed on 2026-12-07, including cart responses omitting product cost and inventory, catalog responses reporting available stock without total/reserved counts or low-stock thresholds, concurrent same-key order replay, idempotent payment retry, rejection of non-local Razorpay provider selection, provider-ID mismatch rejection, remembered-session lifetime preservation, competing-checkout coupon usage limits, super-admin safeguards, and account credential revocation after deactivation/deletion. The valid admin payment-list route and its bounded query validation are covered. Catalog tests cover indexed prefix search, tag/range/stock filters, supported sort modes, public visibility, omission of internal product cost and inventory data from public responses, permission-checked admin product access, and request IDs on unknown routes. User-limit tests cover allowed/blocked requests, unauthenticated requests, and Redis failure handling; URL validation tests reject unsafe schemes and caller-controlled payment redirects. The 7 focused image-upload unit tests and both full API integration upload cases passed on 2026-12-07, covering supported signatures, multipart parsing, generated filenames, authorization, public image retrieval, cross-origin resource headers, and rejection/cleanup of spoofed files. The full API unit suite passed 75/75. |
| Web unit tests | Verified locally | Vitest 4 | 18 tests passed on 2026-12-07, including the admin image upload field, post-login redirect handling for local paths and rejecting external, protocol-relative, and malformed destinations, readable fallback messages for empty and non-JSON API responses, and the admin search debounce behavior |
| E2E tests | Verified locally | Playwright | All 16 tests passed on 2026-12-07 with one worker: 15 browser journeys plus health/catalog checks and a 64-request/8-concurrent catalog search sample (p50 11.2 ms, p95 16.7 ms, max 19.4 ms). Live API journeys cover customer auth/CSRF/cookie refresh/password recovery, same-origin post-login redirect enforcement, wishlist/review, Buy Now, cart/address checkout, address reuse after reload, and admin views/mutations including dashboard, catalog, customer roles/permissions, analytics, audit history, and local refund approval. |
| Dependency audit | Verified locally | pnpm audit | `pnpm audit --audit-level high` completed on 2026-12-07 and found no known vulnerabilities. This checks the lockfile against npm advisories at audit time; it does not guarantee future advisory status. |
| Backup/restore | Local smoke-tested | Docker MySQL | A SQL dump/restore round trip passed against only the isolated `ecommerce_e2e_test` database. Railway PITR is disabled/unsupported by the current MySQL image and startup command; no PITR schedules or on-demand backups were listed. Separate volume snapshot settings still need dashboard review. |
| Prisma migration | Verified locally; production migration pending | Prisma 5 | All six migrations were applied against a fresh disposable MySQL database and previously showed no schema diff. The integration harness uses `db push`, which retains two redundant indexes (`carts.userId`, `coupon_usages.orderId`) that the cleanup migration removes in migration-managed databases. Railway’s live schema and one-time bootstrap remain in the pre-publication checklist. |
| Workspace lint/build | Verified locally | ESLint 10 / TypeScript | Recursive workspace lint and build passed on 2026-12-07 after the image-upload feature was added. The Vercel web build command also passed on 2026-12-06 after all generated workspace `dist` folders were temporarily stashed, confirming a clean-source build. Prisma seed/bootstrap scripts were separately type-checked; the sample catalog seed now refuses production and remote database configurations. Role permissions share one catalog, the full seed's sample-order snapshot query includes product images, and obsolete generated seed output that held fixed admin credentials was removed |
| Git metadata | Not present in the project folder | - | Do not rely on Git status or commits until metadata is restored |
| Vercel | Project linked | - | Owner is pausing production traffic; do not deploy until explicitly requested |
| Railway | Linked; read-only status checked | - | On 2026-12-06, API was Failed/stopped with zero replicas; MySQL/Redis were Online. The latest build log reported no start command, while current root and API manifests define start scripts; absent Git metadata prevents matching that snapshot. A value-redacted variable audit found required API_URL missing, MOCK_PAYMENT_ENABLED enabled, and production SMTP not configured; other required API config checks passed. Read-only Prisma diff found matching tables/columns but index drift, an older `users.status` default, and no `_prisma_migrations` table. The exact baseline-plus-five-migration path passed against a disposable simulation with no remaining drift. A verified production backup and outstanding-token review are still required before any Railway schema change. PITR is disabled/unsupported with the current MySQL image/custom startup, no PITR schedules or on-demand backups were listed, and volume snapshot settings need dashboard review. No database or service settings were changed. Production recovery configuration and the one-time super-admin bootstrap remain pending. |

This file began as an implementation proposal. The workspace now contains a React/Vite storefront, an Express/Prisma API, shared packages, MySQL/Redis Compose configuration, and customer/admin interfaces in one web app. Treat sections 2–8 as design intent where they differ from the code. Keep the existing local payment simulation and Razorpay-styled interface; do not add real payment gateway behavior as part of this plan.

---

## 2. Recommended Technical Architecture

### 2.1 Architecture Style: Modular Monolith

```
ecommerce-platform/
apps/
  web/                 # Customer-facing React app (port 5173)
  api/                 # Backend Express.js API (port 3000)
packages/
  shared-types/        # TypeScript types shared between apps
  validation/          # Zod schemas for validation
  config/              # Shared configuration
  infrastructure/      # Database, Redis, logging utilities
infrastructure/
  docker/              # Docker Compose files
docs/                  # Documentation
scripts/               # Utility scripts
.github/               # GitHub workflows (later)
CLAUDE.md              # Project context for Claude
package.json           # Root package.json with pnpm workspace
pnpm-workspace.yaml    # pnpm workspace config
docker-compose.yml     # Local development services
.env.example           # Environment template
README.md              # Project overview
```

**Why Modular Monolith?**
- Single deployable unit with clear module boundaries
- Easier local development (no service discovery needed)
- Type-safe cross-module communication via shared packages
- Can evolve to microservices later if needed
- Lower operational complexity for portfolio project

### 2.2 Technology Stack Justification

| Category | Choice | Version | Rationale |
|----------|--------|---------|-----------|
| Frontend Framework | React 18 | 18.3.x | Mature, excellent ecosystem, concurrent features |
| Build Tool | Vite 5 | 5.4.x | Fast HMR, optimized builds, TypeScript native |
| Language | TypeScript | 5.6.x | Type safety across full stack |
| Styling | Tailwind CSS 3 | 3.4.x | Utility-first, consistent design system, small bundle |
| Routing | React Router 7 | 7.18.x | Client-side routing for the React storefront/admin app |
| State Management | Zustand 5 | 5.0.x | Shared client state with TypeScript support |
| HTTP Client | Axios 1 | 1.7.x | Interceptors, request/response transforms |
| Forms | React Hook Form 7 | 7.53.x | Performance, validation integration |
| Validation | Zod 4 | 4.6.x | TypeScript-first, runtime validation |
| Backend Runtime | Node.js | 20+ | Workspace requires Node 20 or newer; local verification used Node 26 |
| API Framework | Express.js 4 | 4.21.x | Mature, middleware ecosystem, minimal overhead |
| Database | MySQL 8 | 8.0.x | ACID, JSON support, CTEs, window functions |
| ORM | Prisma 5 | 5.22.x | Type-safe queries, migrations, excellent DX |
| Cache/Rate Limiting | Redis 7 | 7.x | Cache and shared rate-limit counters; sessions persist in MySQL |
| Containerization | Docker Compose | 5.7.x | Local MySQL, Redis, and Mailpit service orchestration |
| Package Manager | pnpm 12 | 12.23.x | Workspace and lockfile package manager |
| Testing | Vitest 4 | 4.1.x | Fast, Vite-native, Jest-compatible API |
| E2E Testing | Playwright 1 | 1.65.x | Browser coverage for customer and admin flows |
| API Testing | Supertest 7 | 7.0.x | Express integration testing |
| Password Hashing | Argon2id | via @node-rs/argon2 | Memory-hard, side-channel resistant |
| Session | JWT + HTTP-only Cookies | Prisma-backed sessions in MySQL | Secure cookies with CSRF protection and token-version revocation |
| Rate Limiting | Custom Redis-backed Express middleware | - | Global, auth, and authenticated-user limits share Redis counters and fail closed if Redis is unavailable |

---

## 3. Database Design - Entity Relationships

### 3.1 Core Entities

```
Users                 Roles                  Permissions
-----                 -----                  -----------
id (PK)               id (PK)                id (PK)
email (UK)            name (UK)              name (UK)
password              description            description
firstName             UserRoles              RolePerms
lastName              -----------            -----------
phone                 userId (FK)            roleId (FK)
isActive              roleId (FK)            permId (FK)
emailVerified
createdAt
updatedAt
      |
      v
Addresses             Sessions               AuditLogs
---------             --------               ---------
id (PK)               id (PK)                id (PK)
userId (FK)           userId (FK)            userId (FK)
type                  token (UK)             action
street                refreshToken           entity
city                  userAgent              entityId
state                 ipAddress              oldValues
postalCode            expiresAt              newValues
country               createdAt              ipAddress
isDefault                                userAgent

Categories            Products               ProductImages
----------            --------               -------------
id (PK)               id (PK)                id (PK)
name (UK)             sku (UK)               productId (FK)
slug (UK)             name                   url
description           description            altText
parentId (FK)         price                  sortOrder
isActive              compareAt
sortOrder             cost
                      weight
                      status
                      categoryId
                      inventoryQty
                      trackInventory
                      createdAt
                      updatedAt
                              |
                              v
Inventory             Reviews
---------             -------
id (PK)               id (PK)
productId (FK)        productId (FK)
quantity              userId (FK)
reservedQty           rating
lowStockThresh        title
updatedAt             comment
                      isApproved

Carts                 CartItems              Coupons
-----                 ---------              -------
id (PK)               id (PK)                id (PK)
userId (FK)           cartId (FK)            code (UK)
sessionId             productId (FK)         type
createdAt             quantity               value
updatedAt             unitPrice              minAmount
                                         maxUses
                                         usedCount
                                         startsAt
                                         expiresAt
                                         isActive

Orders                OrderItems             Payments       Refunds
-----                 ----------             --------       -------
id (PK)               id (PK)                id (PK)        id (PK)
orderNo (UK)          orderId (FK)           orderId (FK)   orderId (FK)
userId (FK)           productId (FK)         amount         paymentId (FK)
status                productName            currency       amount
subtotal              productSku             status         reason
taxAmount             quantity               provider       status
shippingAmt           unitPrice              providerId     processedAt
discountAmt           totalPrice             metadata
total                 snapshot               createdAt
currency
shippingAddr
billingAddr
notes
createdAt
updatedAt

Wishlist              Notifications          Settings
--------              -----------            --------
id (PK)               id (PK)                id (PK)
userId (FK)           userId (FK)            key (UK)
productId (FK)        type                   value
createdAt             title                  description
                      message
                      isRead
                      relatedId
                      createdAt
```

### 3.2 Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| UUID primary keys | Distributed-friendly, no enumeration attacks |
| Decimal(12,2) for money | Precision for financial calculations |
| Order item snapshots | Immutable order history when products change |
| Reserved quantity in Inventory | Atomic stock reservation prevents overselling |
| Soft deletes (deletedAt) | Audit trail, data recovery |
| JSON columns for flexible data | Payment metadata, address snapshots, order notes |
| Indexes on foreign keys + query patterns | Optimize JOINs and WHERE clauses |

---

## 4. Backend Module Architecture

### 4.1 Module Structure (per domain)

```
apps/api/src/modules/<module>/
routes.ts              # Route definitions
controllers/           # HTTP layer (thin)
  <module>.controller.ts
services/              # Business logic (fat)
  <module>.service.ts
repositories/          # Data access
  <module>.repository.ts
validators/            # Zod schemas
  <module>.validator.ts
types.ts               # Module-specific types
events.ts              # Domain events (optional)
index.ts               # Public exports
```

### 4.2 Module Communication Pattern

```
API Gateway (Express)
Routes -> Controllers -> Services -> Repositories -> Database

Module Communication:
Direct service calls - Synchronous, within same transaction
Domain events - Async, eventual consistency (order placed -> inventory reserved, notification sent)
Shared repositories - Rare, only for read-only cross-module queries
```

### 4.3 Module List & Responsibilities

| Module | Responsibility | Key Dependencies |
|--------|----------------|------------------|
| auth | Login, register, tokens, sessions, password reset | users, sessions |
| users | Profile, addresses, preferences | auth, roles |
| roles-permissions | RBAC, permission checks | - |
| products | CRUD, search, variants | categories, images, inventory |
| categories | Hierarchical categories | - |
| images | Upload, CDN, optimization | products |
| inventory | Stock levels, reservations, low-stock alerts | products, orders |
| cart | Session/user cart, persistence | products, inventory |
| addresses | CRUD, validation, defaults | users |
| coupons | Validation, application, usage tracking | orders |
| checkout | Order creation, price calculation, transactions | cart, addresses, coupons, inventory, payments |
| orders | Lifecycle, history, tracking, cancellation | products, payments, inventory |
| payments | Provider abstraction, webhooks, verification | orders, refunds |
| refunds | Request, approval, processing | payments, orders, inventory |
| reviews | CRUD, moderation, ratings aggregation | products, users |
| wishlist | Add/remove, notifications | products, users |
| images | Permission-checked JPEG/PNG/WebP/GIF upload, file-signature validation, local disk delivery | product/category permissions, persistent volume |
| notifications | Email, in-app, preferences | all modules |
| admin | Dashboard, analytics, management | all modules |
| analytics | Reports, metrics, aggregations | orders, products, users |
| audit-logs | Immutable action tracking | all modules |

---

## 5. Frontend Module Architecture

### 5.1 Customer App Structure

```
apps/web/src/
app/                    # App shell, providers
  providers.tsx         # QueryClient, Auth, Theme
  routes.tsx            # Route definitions
features/               # Feature-based modules
  auth/
    components/
    hooks/
    api.ts
    types.ts
  products/
    components/
    hooks/
    api.ts
    types.ts
  cart/
  checkout/
  orders/
  account/
  wishlist/
shared/                 # Cross-feature code
  components/           # UI primitives (Button, Input, Card...)
  hooks/                # useAuth, useCart, useDebounce...
  utils/                # formatters, validators
  constants/            # enums, config
  types/                # Shared TypeScript types
layouts/                # Page layouts
  CustomerLayout.tsx
  AuthLayout.tsx
pages/                  # Route components
  Home.tsx
  ProductList.tsx
  ProductDetail.tsx
  Cart.tsx
  Checkout.tsx
  OrderHistory.tsx
  Account.tsx
styles/                 # Tailwind, global CSS
```

### 5.2 Admin Dashboard Structure

```
apps/admin/src/         # Separate Vite app
app/
features/
  dashboard/
  products/
  categories/
  orders/
  customers/
  coupons/
  refunds/
  analytics/
  users-permissions/
  audit-logs/
shared/                 # Shared with customer app via packages/
layouts/
  AdminLayout.tsx
pages/
```

### 5.3 State Management Strategy

| State Type | Solution | Example |
|------------|----------|---------|
| Server State | TanStack Query (React Query) | Products, orders, user data |
| Client State | Zustand | Cart, UI state, form data |
| Auth State | Zustand + HTTP-only cookies | User session, permissions |
| Form State | React Hook Form + Zod | Login, checkout, admin forms |

---

## 6. Local macOS Setup Requirements

### 6.1 Prerequisites Installation

```bash
# 1. Install pnpm (via Homebrew)
brew install pnpm

# 2. Install Docker Desktop for Mac
# Download from https://www.docker.com/products/docker-desktop/
# Or via Homebrew:
brew install --cask docker

# 3. Start Docker Desktop (GUI application)
# Open /Applications/Docker.app and complete setup

# 4. Verify installations
pnpm --version          # Should show 9.x
docker --version        # Should show 27.x
docker compose version  # Should show 2.x
```

### 6.2 Project Initialization

```bash
# Navigate to project directory
cd /Users/sivaponaka/Desktop/E-commerce

# Initialize pnpm workspace
pnpm init -y

# Create workspace config
cat > pnpm-workspace.yaml << 'EOF'
packages:
  - apps/*
  - packages/*
EOF

# Create root package.json with workspace scripts
```

### 6.3 Docker Compose Configuration

```yaml
# docker-compose.yml
services:
  mysql:
    image: mysql:8.0
    container_name: ecommerce-mysql
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: ecommerce
      MYSQL_USER: ecommerce
      MYSQL_PASSWORD: ecommerce123
    ports:
      - "3306:3306"
    volumes:
      - mysql_data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: ecommerce-redis
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  mysql_data:
  redis_data:
```

### 6.4 Environment Variables Template

```
# Copy .env.example to apps/api/.env
# App
NODE_ENV=development
APP_URL=http://localhost:5173
API_URL=http://localhost:3000

# Database
DATABASE_URL="mysql://ecommerce:ecommerce123@localhost:3306/ecommerce?schema=public"

# Redis
REDIS_URL="redis://localhost:6379"

# Auth
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
SESSION_SECRET=your-session-secret-min-32-chars

# Cookies
COOKIE_DOMAIN=localhost
COOKIE_SECURE=false

# Email (configure for production)
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=

# Local payment interface (no payment gateway)
MOCK_PAYMENT_ENABLED=true

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
AUTH_RATE_LIMIT_MAX=10
USER_RATE_LIMIT_WINDOW_MS=60000
USER_RATE_LIMIT_MAX=300
```

---

## 7. Development Roadmap

### Phase 1: Foundation
- [x] Project structure & pnpm workspace
- [x] Docker Compose configuration (verify local services when available)
- [x] Prisma schema and generated client
- [x] Database seed scripts
- [x] Shared packages (types, validation, config)
- [x] Backend foundation (Express, middleware, error handling)

### Phase 2: Core Backend
- [x] Auth module (register, login, JWT, refresh tokens, cookies)
- [x] Users module (profile, addresses)
- [x] Roles & Permissions (admin route guards use database role-permission assignments; super-admin UI can manage assignments)
- [x] Products & Categories
- [x] Inventory management (atomic reservation/release/commit, payment rollback, and end-to-end backorder behavior)
- [x] Cart module

### Phase 3: Order Flow
- [x] Addresses module
- [x] Coupons & Discounts (customer validation and admin CRUD)
- [x] Checkout & Orders (transactions, snapshots)
- [x] Local payment simulation (preserve; no real payment gateway)
- [x] Local refund workflow (customer request, admin review, audit entry; real gateway refunds are out of scope)

### Phase 4: Customer Frontend
- [x] Shared components and styling
- [x] Authentication pages (registration/login and password reset are verified end-to-end through local Mailpit; production email delivery is deployment configuration and needs an SMTP provider selected by the owner)
- [x] Product catalog (list, detail, search, filters)
- [x] Shopping cart
- [x] Checkout flow
- [x] Order history & account

### Phase 5: Admin Dashboard
- [x] Admin authentication guards
- [x] Dashboard & analytics (live database KPIs, recent orders, reporting period, captured sales, top products)
- [x] Product/Category management (admin UI supports catalog/category CRUD and category filters)
- [x] Order management
- [x] Customer management
- [x] Coupon/Refund management (admin coupon CRUD and refund queue; role-based access and refund processing are integration-tested)
- [x] User/Permission management (customer/status/role UI and super-admin permission editor; role assignment and permission enforcement are integration-tested)
- [x] Audit logs (protected viewer; product, category, coupon, role-permission, order, and refund admin actions persist audit records)

### Phase 6: Cross-Cutting
- [x] In-app notifications (authenticated inbox, payment/order/refund updates, admin low-stock alerts, read/unread actions; outbound email is not part of these alerts)
- [x] Product/category image upload (permission-checked multipart endpoint, configurable size cap, byte-signature validation, generated filenames, and admin upload/URL fields; production uses a mounted persistent volume)
- [x] Reviews & Wishlist
- [x] Analytics & Reports (database-backed reporting with 7/30/90-day sales and top product views)
- [x] Search optimization for this project (public product search uses a composite MySQL full-text index and parameterized `MATCH ... AGAINST` query with bounded terms and filters. Integration tests pass and `EXPLAIN` selected the index on the seeded local catalog. Admin search inputs debounce requests by 250 ms; a web unit test covers the behavior. The latest bounded E2E sample returned p95 16.7 ms on 2026-12-07. Admin substring matching is retained for compatibility; no production-scale measurement is claimed.)

### Phase 7: Testing & Hardening
- [x] Unit tests (75 API tests passed on 2026-12-07 across analytics/auth/CSRF/schema/config/error-handler/rate-limit/image-upload and query-shape suites; 18 web tests passed. Coverage includes strict bearer parsing, auth data minimization, SMTP log redaction, anonymous-auth CSRF, shared CSRF cookies, Redis throttling, safe media URLs, upload signatures, and admin search debounce.)
- [x] Integration tests (48 tests across 9 suites passed on 2026-12-07 against isolated local `ecommerce_test`, covering auth, addresses, catalog, checkout and local payments, admin/RBAC, customer features, coupon concurrency, refunds, and upload authorization/retrieval.)
- [x] E2E tests (16 tests passed with one worker against isolated `ecommerce_e2e_test`: 15 browser scenarios plus health/catalog checks and a bounded 64-request search run. The 2026-12-07 sample returned 64 HTTP 200 responses at concurrency 8 with p50 11.2 ms, p95 16.7 ms, and max 19.4 ms. Journeys cover auth/recovery, saved address reuse, Buy Now/cart checkout, customer features, and admin operations.)
- [x] Local security review (the Vercel storefront now sends a CSP that limits scripts to the app and Google Identity, blocks framing/plugins, plus nosniff, referrer, and permissions headers; HTTPS API and product-image hosts remain allowed because their deployment origins are configured separately. Production config now rejects disabled credentialed CORS, which is required for cookie-based browser auth. Registration/login responses expose only the safe user profile, not password hashes, token versions, or soft-delete metadata; browser access/refresh tokens are HTTP-only cookies and no longer persist in localStorage; production startup rejects placeholder secrets and local DB/cache URLs; CSRF, secure-cookie, Redis-backed IP and account limits, last-super-admin safeguards, database-backed RBAC, public catalog visibility, omission of internal product cost from public responses, and public stock availability without total/reserved counts or thresholds are covered by tests. Public cart product data excludes both cost and inventory relations. Admin product status/cost data now uses product:read-protected list and detail routes. CSRF is now required for anonymous registration, login, Google sign-in, and password recovery requests; stable valid CSRF tokens are shared across tabs. Bearer headers require a single token after the Bearer scheme and are parsed case-insensitively. Refresh-token lookup selects only the user fields required to mint the next access token; password-reset lookup selects only account status; session validation selects a safe user profile and returns no stored session token, IP, or user-agent. Order detail selects explicit payment/refund display fields and omits provider identifiers and payment metadata. These auth/order data boundaries are covered by unit tests. Raw exception text and cache key/pattern values are omitted from SMTP, Redis/cache, audit, event, startup, and shutdown logs; health helper errors return generic service-unavailable details. Password-reset failure logging has a focused redaction test. Post-auth redirect targets are restricted to same-origin paths and covered by frontend unit tests. Customer and admin list endpoints validate bounded pagination and enum filters before database queries. Password-reset and refresh tokens are SHA-256 hashed in storage; reset and refresh tokens are atomically consumed; logout revokes only its session's refresh token. Account self-deletion, admin deletion, and admin deactivation revoke all sessions, refresh tokens, and outstanding password-reset links in the same transaction; focused integration tests cover these paths and confirm old access credentials stay invalid after an account is reactivated. Routine cart logs omit guest-session identifiers and coupon codes, and cancellation logs omit customer-supplied reason text. Access JWT verification pins HS256, issuer, and audience; the checkout client persists a user-scoped order key across retries, order creation enforces transactional 24-hour idempotency and payload matching, and payment creation reuses an existing pending local payment. Only the local payment provider is implemented; integration coverage verifies non-local Razorpay provider selection is rejected and local payment IDs are unique and matched to persisted records. Coupon limits are rechecked atomically during checkout; image/avatar URLs are restricted to HTTP(S); uploaded catalog images accept only JPEG/PNG/WebP/GIF, enforce configurable size limits and file signatures, use generated filenames, and have a per-IP rate limit; local payments derive amount/currency from the stored order and accept no caller-controlled return URL. Production SMTP requires STARTTLS or implicit TLS and a non-example sender domain. API request limits run before body parsing; routine request logs omit client IP, user-agent, query strings, request bodies, and auth email addresses. Rate-limit failure logs contain only an error type and request ID rather than raw infrastructure messages or account identifiers. Request IDs are validated, including on 404 responses, and production error logs redact exception details. The destructive full seed and sample catalog seed are restricted to the intended local development/test databases. A separate production-only one-time bootstrap provisions role/permission records and the initial super-admin without exposing it through an API route; it refuses local databases and existing administrator/super-admin accounts. The refreshed `pnpm audit --audit-level high` on 2026-12-07 found no known vulnerabilities. Local source, route, test, and dependency review is complete for this project; deployed environments are not verified.)
- Focused source scans on 2026-12-06 and 2026-12-07 found no `dangerouslySetInnerHTML`, direct `.innerHTML` assignments, `eval`/`Function` execution, Prisma unsafe raw-query methods, or browser storage of auth tokens. Remaining `Prisma.raw` uses interpolate only fixed sort directions selected from allowlists; raw SQL uses Prisma tagged templates. Reviewed password-reset and CSRF logs contain user IDs or token-presence flags, not credentials. The production web build previously contained none of the three long configured secret values from local `.env` and emitted no public source maps; `.vercelignore` excludes `.env` files. Guest-cart IDs use browser UUIDs or a cryptographic-random fallback covered by web unit tests. These checks supplement the local project security review; they do not verify a deployment.
- [x] Performance optimization (public search uses a composite full-text index; `EXPLAIN`, live endpoint behavior, and a repeatable 64-request/8-concurrent baseline are verified locally against the seeded catalog; latest p95 is 16.7 ms on 2026-12-07. Fourteen redundant single-column indexes covered by unique indexes were removed. Customer order/review history and wishlist reads and the add-to-wishlist response fetch only primary related-product image/card fields, verified by query-shape unit tests. Admin list search retains contains matching for compatibility; production-scale latency measurement is outside this local project scope. Current `ecommerce_test` schema diff reports two redundant indexes which its integration harness's `db push` retains; the migration explicitly removes them in migration-managed environments.)
- [x] Documentation (local setup, API endpoint reference, paused deployment guide, and isolated local backup/restore steps are documented)

---

## 8. Major Security & Technical Risks

### 8.1 Security Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| SQL Injection | Critical | Prisma parameterized queries, including parameterized `$queryRaw`; dynamic sort direction is restricted to validated enum values |
| XSS | High | React auto-escaping, CSP headers, sanitize inputs |
| CSRF | High | SameSite cookie policy, CSRF tokens for cookie-authenticated state-changing ops and anonymous auth/recovery endpoints |
| Session Hijacking | High | HTTP-only, Secure, SameSite cookies; short JWT expiry |
| Password Breach | Critical | Argon2id with high memory cost, rate limiting |
| Local Payment Integrity | High | Local payments only; order amount and currency come from the stored order, provider IDs are unique and matched to persisted payments, and retries are idempotent. No live gateway or webhook is configured |
| Overselling | High | Atomic inventory reservation, DB transactions |
| IDOR | High | Authorization checks on every request, ownership validation |
| Rate Limiting Bypass | Medium | Redis-backed global and auth limits per client IP plus account-wide authenticated-user limits |

### 8.2 Technical Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Database Migrations | Medium | Prisma migrations, review before apply, backup strategy |
| Concurrent Orders | High | Row-level locking, optimistic locking with version field |
| External Payment Webhook Reliability | Out of scope | No real payment gateway or webhook behavior is implemented; the storefront uses the local payment interface |
| Image Upload | Implemented locally; production volume pending | Admins can upload JPEG, PNG, WebP, or GIF files to the API directory; MIME and byte signatures are checked, unsupported formats are rejected, names are generated, and uploads are rate-limited. Production needs a mounted persistent volume. Resizing, CDN delivery, and malware scanning are outside this lightweight project scope. |
| N+1 Queries | Medium | Prisma include/select, DataLoader pattern |
| Cache Invalidation | Medium | Event-driven invalidation, TTL fallback |
| Type Safety Drift | Low | Shared types package, CI type checking |

---

## 9. Before Publishing (Keep Deployments Paused)

The local project has been built and verified. The following items are deployment preparation for a later owner-authorized publication, not requirements for running the local project. Keep Vercel and Railway paused until the owner explicitly authorizes deployment.

Priority order:
1. For publishing only, select and configure a production SMTP relay; local password recovery is verified through Mailpit and requires no Resend account.
2. Local security review is complete for this project: RBAC, auth, payment, upload, rate-limit, query-safety, and data-exposure checks are covered by source review and tests; the 2026-12-07 dependency audit found no known vulnerabilities. Recheck advisories before publication.
3. Local inventory concurrency, catalog search, and performance checks are complete: concurrent checkout integration coverage passes, `EXPLAIN` selects the catalog full-text index, and a bounded 64-request run recorded p95 16.7 ms. Admin search retains compatible substring behavior; no production-scale measurement is claimed.
4. Live admin browser coverage now exercises the dashboard, catalog and coupon creation, customer role/permission changes, analytics, audit history, orders, and refund approval against the local API.
5. Local backup/restore and all six fresh-schema migrations are verified with no schema drift. Railway’s live database has been compared read-only; its index/default drift was simulated locally, and baseline-initial-plus-five-pending-migrations produced no schema diff. Before any production migration, verify a backup, review outstanding token records, and schedule the change. Railway PITR is disabled and unsupported by the current MySQL image/custom startup; no PITR schedules or on-demand backups were listed, while separate volume snapshot scheduling still needs dashboard review. Keep Vercel and Railway paused until the owner confirms completion and authorizes deployment.
6. On a fresh Railway database after schema migration and backup, run the documented one-time `bootstrap:super-admin` command using temporary secret variables. It has not been run against the paused Railway project.
7. The lightweight image upload API and admin controls are implemented and locally verified. Before deployment, mount persistent Railway storage at `/data` and set `UPLOAD_DIR=/data/uploads`; image resizing, CDN, and malware scanning are not included.
