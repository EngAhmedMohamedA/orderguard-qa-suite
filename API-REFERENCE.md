# AMIT demo e-shop: API reference

Base URL: `http://localhost:3000` (the shop UI and the API share this address).
All request and response bodies are JSON (`content-type: application/json`). Money values are numbers in Egyptian
pounds (EGP), for example `450` or `1950.5`. Dates are ISO 8601 strings in UTC.

## Errors

Every error has the same shape and a JSON content type:

```json
{ "error": "VALIDATION_ERROR", "message": "items[0].quantity must be a whole number from 1 to 1000", "field": "items[0].quantity" }
```

| Field | Type | Always present | Meaning |
|---|---|---|---|
| `error` | string | yes | A stable code, listed per endpoint below |
| `message` | string | yes | A sentence for people. Do not assert on the exact words in API tests; assert on `error` |
| `field` | string | no | The request field that caused the error |

Common codes: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
`NOT_FOUND` / `PRODUCT_NOT_FOUND` / `ORDER_NOT_FOUND` (404), `PAYLOAD_TOO_LARGE` (413), `SERVER_ERROR` (500).

## Health

`GET /health` â†’ `200 {"status":"ok","app":"eshop","build":"3.0.0"}`, or `503` with `"status":"unavailable"` when the
database cannot be reached.

## Orders service

The orders endpoints need no login.

### POST /api/orders: create an order

Request:

```json
{ "customerId": 1, "items": [{ "productId": 2, "quantity": 3 }] }
```

| Field | Rule |
|---|---|
| `customerId` | Required. A whole number above 0. The customer must exist |
| `items` | Required. An array with at least one item |
| `items[].productId` | Required. A whole number above 0. The product must exist |
| `items[].quantity` | Required. A whole number from 1 to 1000 |

The service copies each product's current price into `order_items.unit_price` and stores
`orders.total_amount` = the sum of `quantity × unit_price`. A new order has status `pending`.

| Status | When | Body |
|---|---|---|
| 201 | Created. The `Location` header is `/api/orders/<id>` | `{ "id": 1001, "customerId": 1, "status": "pending", "total": 1950, "createdAt": "2026-12-06T10:00:00.000Z" }` |
| 400 `VALIDATION_ERROR` | A rule in the table above is broken | error |
| 400 `INVALID_JSON` | The body is not valid JSON | error |
| 422 `UNKNOWN_CUSTOMER` | `customerId` does not exist | error |
| 422 `UNKNOWN_PRODUCT` | A `productId` does not exist | error |

A rejected request writes nothing: no `orders`, `order_items` or `customers` rows.

### GET /api/orders/:id: read one order

`200`:

```json
{
  "id": 101,
  "customerId": 1,
  "customerEmail": "mona.ibrahim@example.com",
  "status": "paid",
  "total": 300,
  "createdAt": "2026-10-02T09:00:00.000Z",
  "items": [{ "productId": 5, "productName": "AMIT Coffee Mug", "quantity": 2, "unitPrice": 150 }]
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `customerId` | number or `null` | `null` for a guest checkout whose email is not a customer |
| `customerEmail` | string | |
| `status` | string | One of `pending`, `paid`, `shipped`, `cancelled` |
| `total` | number | `orders.total_amount` |
| `createdAt` | string | |
| `shippedAt` | string | Only present when the order has a shipping date |
| `items` | array | `productId`, `productName`, `quantity`, `unitPrice` |

Errors: `400 VALIDATION_ERROR` (the id is not a positive whole number), `404 ORDER_NOT_FOUND`.

### GET /api/orders: list orders

Optional query filters: `customerId`, `email` (exact, ignoring letter case), `status`, `limit` (1 to 200, default 50).
`200 { "orders": [ ...order without items... ], "count": 2 }`, newest first. `400 VALIDATION_ERROR` for a bad filter.

### DELETE /api/orders/:id: delete an order you created

Deletes the order's `order_items` rows and then the order. `204` with no body. `404 ORDER_NOT_FOUND`.
The sample orders that come with the shop (ids below 1001) cannot be deleted: `403 SAMPLE_ORDER`.
Without this endpoint, clean up with SQL in child-to-parent order: `order_items`, then `orders`.

## Products

| Request | Response |
|---|---|
| `GET /api/products` | `200` array of products |
| `GET /api/products?q=mouse` | `200` products whose name contains the text, ignoring letter case and spaces around it. `[]` when nothing matches |
| `GET /api/products/:id` | `200` one product, `404 PRODUCT_NOT_FOUND` |

Product: `{ "id": 1, "name": "Wireless Mouse", "slug": "wireless-mouse", "price": 450, "stock": 25, "inStock": true, "category": "Accessories", "description": "…", "image": "/img/products/wireless-mouse.svg" }`

## Cart

The cart belongs to the browser: the first `POST /api/cart` sets a `cart` cookie, and later requests with that
cookie see the same cart. Playwright's `page.request` shares cookies with the page, so a cart built through the API
is the cart the page shows. A cart does not need a login, and it does not reserve stock.

| Request | Body | Response |
|---|---|---|
| `GET /api/cart` | | `200` cart |
| `POST /api/cart` | `{ "productId": 1, "quantity": 2 }` (`quantity` optional, default 1; adds to what is there) | `200` cart |
| `PATCH /api/cart/items/:productId` | `{ "quantity": 3 }` | `200` cart |
| `DELETE /api/cart/items/:productId` | | `200` cart |
| `DELETE /api/cart` | | `200` empty cart |

Cart: `{ "cartId": "…", "items": [{ "productId": 1, "name": "Wireless Mouse", "slug": "wireless-mouse", "price": 450, "quantity": 2, "lineTotal": 900 }], "count": 1, "subtotal": 900, "total": 900 }`.
`count` is the number of different products (the number on the Cart badge).

Errors: `400 VALIDATION_ERROR` (quantity not a whole number from 1 to 99), `404 PRODUCT_NOT_FOUND`,
`409 OUT_OF_STOCK`, `409 NOT_ENOUGH_STOCK`.

### POST /api/checkout: place the cart as an order

This is what the **Place order** button on `/checkout` calls. Body `{ "email": "layered-1733480000000@example.test" }`.
The order is linked to the customer with exactly that email if one exists; otherwise `customerId` is `null`
(no customer row is created). The cart is emptied. `201` with the same body as `POST /api/orders`.
Errors: `400 VALIDATION_ERROR` (email), `400 CART_EMPTY`.

## Accounts

| Request | Body | Response |
|---|---|---|
| `POST /api/login` | `{ "email", "password" }` | `200 { "token", "expiresIn": 28800, "user": { "id", "email", "name", "role" } }` and a `session` cookie. `401 INVALID_CREDENTIALS` |
| `POST /api/logout` | | `204`, clears the cookie in this browser only |
| `GET /api/me` | | `200 { "id", "email", "name", "role" }`, `401 UNAUTHENTICATED` |
| `POST /api/register` | `{ "name", "email", "password" }` (password 8 to 72 characters) | `201 { "token", "user" }`, `409 EMAIL_TAKEN` |
| `DELETE /api/me` | | `204` deletes an account you registered; `403 SAMPLE_ACCOUNT` for the accounts listed in the README |
| `GET /api/account/orders` | | `200 { "orders" }`: orders placed with the signed-in account's email |

Send the token as the `session` cookie or as `Authorization: Bearer <token>`. Tokens last 8 hours. Logging out in
one browser does not sign out other browsers that use the same account, so parallel tests can share one login.

## Admin (role `admin`)

| Request | Response |
|---|---|
| `GET /api/admin/orders?email=part` | `200 { "orders", "count" }` |
| `PATCH /api/admin/orders/:id` with `{ "status": "paid" }` | `200` the order. `403 SAMPLE_ORDER` for ids below 1001 |
| `GET /api/admin/customers` | `200 { "customers": [{ "id", "fullName", "email", "city" }], "count" }` |
| `GET /api/admin/products` | `200` array of products |

No login: `401 UNAUTHENTICATED`. A customer account: `403 FORBIDDEN`.

## Business rules

The database and the service are expected to follow these rules:

| ID | Rule |
|---|---|
| BR1 | Every order item belongs to an existing order |
| BR2 | An order's `total_amount` equals the sum of `quantity × unit_price` of its items, and every order has at least one item |
| BR3 | A customer email is unique, ignoring letter case |
| BR4 | Quantities are at least 1; prices and stock are never negative |
| BR5 | A `shipped` order has a `shipped_at` date; a `pending` order has none |

## Database

PostgreSQL 16. Tables: `customers (id, full_name, email, city, created_at)`,
`products (id, name, slug, price, stock, category, description)`,
`orders (id, customer_id, customer_email, status, total_amount, created_at, shipped_at)`,
`order_items (id, order_id, product_id, quantity, unit_price)`, and `users` (the shop's login accounts).
Money columns are `NUMERIC(10,2)`; the `pg` driver returns them as strings such as `'300.00'`.
