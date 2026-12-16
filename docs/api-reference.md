# API endpoint reference

Base URL for local development: `http://localhost:3000/api/v1`. The service serves a route index at `GET /api/v1` and health checks at `/health`, `/health/ready`, and `/health/live` directly from the API origin. The same health routes are also mounted under `/api/v1`. JSON endpoints use the `{ success, data }` response shape on success; errors use `{ success: false, error: { code, message } }`.

Unless marked public or guest-capable below, send the signed-in user's HTTP-only access cookie. Cookie-authenticated writes also require the CSRF token returned by `GET /auth/csrf-token` in the `X-CSRF-Token` header. Browser registration, login, Google sign-in, and password recovery also require this token to prevent cross-site account claiming, login CSRF, and reset-email abuse. The CSRF cookie is shared across tabs and is not an authentication credential. The API accepts bearer tokens for trusted clients that already hold one; browser authentication keeps tokens out of JavaScript storage. Admin access is permission-based; Super Admin-only routes require that role. IDs in path parameters are UUIDs unless stated otherwise. Request bodies and query parameters are validated by the API schemas.

## Health and authentication

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Database and Redis health |
| GET | `/health/ready` | Public | Readiness probe (database and Redis) |
| GET | `/health/live` | Public | Liveness probe |
| GET | `/api/v1` | Public | API version and route-group index |
| POST | `/auth/register` | Public | Create account |
| POST | `/auth/verify-email` | Public | Verify a 24-hour, single-use registration token |
| POST | `/auth/resend-verification` | Public | Request another verification email |
| POST | `/auth/login` | Public | Sign in |
| POST | `/auth/google` | Public | Google sign-in/account creation |
| POST | `/auth/refresh` | Public | Refresh session/access token |
| POST | `/auth/forgot-password` | Public | Request password reset email |
| POST | `/auth/reset-password` | Public | Set password using reset token |
| POST | `/chat` | Public, rate-limited | Get a Hugging Face shopping-assistant response using recent messages and active catalog context |
| GET | `/auth/csrf-token` | Public | Issue CSRF token cookie and value |
| GET | `/auth/status` | Public/optional session | Check current authentication state |
| GET | `/auth/me` | Signed in | Get authenticated user |
| POST | `/auth/logout` | Signed in | End current session |
| POST | `/auth/logout-all` | Signed in | End all sessions |
| POST | `/auth/change-password` | Signed in | Change password |

## Users, addresses, and notifications

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/users/me` | Signed in | Get profile |
| PATCH | `/users/me` | Signed in | Update profile |
| DELETE | `/users/me` | Signed in | Delete own account |
| GET | `/users/me/addresses` | Signed in | List profile addresses |
| GET | `/users/me/orders` | Signed in | List own orders |
| GET | `/users/me/reviews` | Signed in | List own reviews |
| GET, POST | `/users/me/wishlist` | Signed in | List or add wishlist item (`POST` body: `productId`) |
| DELETE | `/users/me/wishlist/:productId` | Signed in | Remove wishlist item |
| GET | `/users/me/wishlist/check/:productId` | Signed in | Check wishlist membership |
| GET | `/users/me/notifications` | Signed in | List own notifications |
| PATCH | `/users/me/notifications/read-all` | Signed in | Mark all notifications read |
| PATCH | `/users/me/notifications/:notificationId/read` | Signed in | Mark one notification read |
| GET | `/users/roles` | Super Admin | List roles and permissions |
| PATCH | `/users/roles/:roleName/permissions` | Super Admin | Update role permissions |
| GET | `/users` | `user:read` | List users (query: page, limit, role, status, search, startDate, endDate) |
| GET | `/users/:id` | `user:read` | Get user |
| PATCH | `/users/:id/role` | Super Admin | Change user role |
| PATCH | `/users/:id/status` | `user:update` | Change user status |
| DELETE | `/users/:id` | Super Admin | Delete user |
| GET | `/addresses` | Signed in | List own addresses |
| GET | `/addresses/:id` | Signed in, owner | Get own address |
| POST | `/addresses` | Signed in | Create address |
| PATCH | `/addresses/:id` | Signed in, owner | Update own address |
| DELETE | `/addresses/:id` | Signed in, owner | Delete own address |
| POST | `/addresses/:id/default` | Signed in, owner | Set default address |

## Catalog, cart, and reviews

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/products` | Public | List/filter products |
| GET | `/products/admin/list` | `product:read` | List all management statuses and internal product fields, including cost |
| GET | `/products/admin/:id` | `product:read` | Get a product management record, including unpublished products and internal cost |
| GET | `/products/featured/list` | Public | List featured products |
| GET | `/products/search/q` | Public | Search products |
| GET | `/products/slug/:slug` | Public | Get product by slug |
| GET | `/products/:id` | Public | Get product by UUID |
| GET | `/products/:id/related` | Public | Get related products |
| POST | `/products` | `product:create` | Create product |
| PATCH | `/products/:id` | `product:update` | Update product |
| PATCH | `/products/:id/inventory` | `product:update` | Adjust inventory |
| POST | `/products/bulk-update` | `product:update` | Update multiple products |
| GET | `/products/admin/low-stock` | `product:read` | List low-stock products |
| DELETE | `/products/:id` | `product:delete` | Soft-delete product |

## Images

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/uploads/:generatedFilename` | Public | Serve an uploaded image; directory listing and caller-selected file paths are not supported |
| POST | `/images/upload` | Signed in with any product/category create or update permission | Upload one JPEG, PNG, WebP, or GIF image as multipart field `image`; max size defaults to 5 MB and can be configured up to 20 MB |

The response contains an absolute public URL. Files are served from `/uploads/<generated-name>` and stored in `UPLOAD_DIR`. SVG, PDF, unsupported MIME types, and files whose signatures do not match their declared image type are rejected. Uploads are limited to 10 per minute per client IP. `MAX_FILE_SIZE` controls the maximum file size; its default is 5,242,880 bytes.
| GET | `/categories` | Public | List categories |
| GET | `/categories/tree` | Public | Get category hierarchy |
| GET | `/categories/slug/:slug` | Public | Get category by slug |
| GET | `/categories/:id` | Public | Get category by UUID |
| GET | `/categories/:id/products` | Public | List products in category |
| POST | `/categories` | `category:create` | Create category |
| POST | `/categories/reorder` | `category:update` | Reorder categories |
| PATCH | `/categories/:id` | `category:update` | Update category |
| DELETE | `/categories/:id` | `category:delete` | Soft-delete category |
| GET | `/cart` | Guest session or signed in | Get cart |
| GET | `/cart/summary` | Guest session or signed in | Get checkout summary |
| POST | `/cart/items` | Guest session or signed in | Add item (`productId`, `quantity`) |
| PATCH | `/cart/items/:productId` | Guest session or signed in | Update quantity |
| DELETE | `/cart/items/:productId` | Guest session or signed in | Remove item |
| DELETE | `/cart` | Guest session or signed in | Clear cart |
| POST | `/cart/coupon` | Guest session or signed in | Apply coupon (`code`) |
| DELETE | `/cart/coupon` | Guest session or signed in | Remove coupon |
| POST | `/cart/merge` | Signed in | Merge guest cart after sign-in |
| GET | `/reviews` | Public | List product reviews (required query: `productId`; optional `page`, `limit`) |
| POST | `/reviews` | Signed in | Create review |

Public product list, search, detail, featured, related, and category-product endpoints expose only active products and never return the internal cost field. Public inventory data reports `availableQuantity`, `trackQuantity`, and `allowBackorder`; it omits total quantity, reserved quantity, and the internal low-stock threshold. `/products/admin/list` requires `product:read` and provides management statuses and internal cost/inventory fields. Category list/detail endpoints allow authenticated admin roles to inspect inactive categories; category-product lists still include only active products.

Guest cart mutations require the browser's `session_id` cookie or an `x-session-id` header. The frontend's API client manages this session.
Cart item product data includes only the fields required by the storefront and checkout; internal product `cost` and inventory fields are omitted.

## Orders, payments, and coupons

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/orders` | Signed in | List own orders |
| GET | `/orders/:id` | Signed in, owner or authorized admin | Get order |
| POST | `/orders` | Signed in | Create order from cart or Buy Now payload; optional `X-Idempotency-Key` UUID replays the original order for 24 hours |
| POST | `/orders/:id/cancel` | Signed in, owner | Cancel eligible order |
| POST | `/orders/:id/refund` | Signed in, owner | Request refund |
| GET | `/orders/admin/all` | `order:read` | List all orders |
| GET | `/orders/admin/refunds` | `order:refund` | List refund requests |
| PATCH | `/orders/admin/refunds/:refundId` | `order:refund` | Approve or reject refund |
| PATCH | `/orders/admin/:id/status` | `order:update` | Update order status |
| POST | `/payments` | Signed in | Create or reuse the pending local payment for an order (`orderId`, `provider: "MOCK"`; amount and currency are read from the server-side order) |
| GET | `/payments` | Signed in | List own payments |
| GET | `/payments/:id` | Signed in, owner | Get own payment |
| POST | `/payments/verify` | Signed in | Verify local payment result |
| POST | `/payments/mock/success` | Signed in | Complete local payment flow |
| POST | `/payments/mock/failure` | Signed in | Exercise local failed-payment flow |
| GET | `/payments/admin/all` | `order:read` | List all payments |
| GET | `/coupons/admin` | `coupon:read` | List coupons |
| POST | `/coupons/admin` | `coupon:create` | Create coupon |
| PATCH | `/coupons/admin/:id` | `coupon:update` | Update coupon |
| DELETE | `/coupons/admin/:id` | `coupon:delete` | Delete coupon |

Order idempotency keys are scoped to the authenticated customer. Reusing a key with the same payload within 24 hours returns the original order; reusing it with a different payload returns `409 Conflict`. Use a fresh UUID for a new purchase.

Payments are local application behavior with a Razorpay-styled interface. These endpoints do not call Razorpay or any payment provider.

## Reporting and audit

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/analytics/overview` | `analytics:read` | Sales overview (query: `days`, 7–90) |
| GET | `/audit-logs` | `audit:read` | Search administrative audit history |

## Endpoint smoke checks

With the API running locally:

```sh
curl -i http://localhost:3000/health
curl -i http://localhost:3000/health/ready
curl -i http://localhost:3000/health/live
curl -i http://localhost:3000/api/v1
curl -i http://localhost:3000/api/v1/products
curl -i http://localhost:3000/api/v1/categories
```

These public calls only smoke-check routing and service availability. Exercise signed-in and admin endpoints through the integration tests or with valid local credentials and role permissions; do not infer authorization correctness from a successful public request.
