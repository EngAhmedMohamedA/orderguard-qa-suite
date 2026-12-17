# OrderGuard QA suite — AMIT demo e-shop

This project contains the AMIT demo e-shop (Node.js/Express UI and REST API, PostgreSQL 16, sample data) and the
OrderGuard test suite. `db/schema.sql`, `db/seed.sql`, `src/` and `public/` are the shipped application files; the
schema and seed files are unchanged.

- `API-REFERENCE.md`: endpoints, fields, status codes and business rules BR1–BR5.
- `sql/integrity_checks.sql`: eight rule-tagged violation queries for `public` tables.
- `sql/check_proof.sql`: planted faults and clean copies in a separate `orderguard_proof` schema.
- `tests/`: API, database and browser tests, fixtures, schemas and helpers.
- `docs/`: test plan, constraint review, defect index and verification log.
- `defects/`: four defect reports.

## 1. Setup

Requirements: Docker Desktop/Engine, Node 22.9 or later and npm.

```
cd amit-eshop-qa
Copy-Item .env.example .env          # PowerShell
docker compose up -d
docker ps
```

`.env.example` lists variable names and local defaults; fill `DB_USER` and `DB_PASSWORD` in your own `.env`. The example
sets `SHOP_PORT=3001` and `BASE_URL=http://localhost:3001` because port 3000 is often occupied. The database uses a
tmpfs, so `docker compose down` followed by `docker compose up -d` restores the original sample data.

| Variable | Local value |
|---|---|
| `DB_HOST` | `localhost` |
| `DB_PORT` | `5432` |
| `DB_USER` | `qa_user` |
| `DB_PASSWORD` | `qa_pass` |
| `DB_NAME` | `shop` |
| `BASE_URL` | `http://localhost:3001` |
| `SHOP_PORT` | `3001` |

If the shop and database are already running from another folder, reuse them and set the same variables in the shell;
do not start a second stack with the same container names. `.env` is listed in `.gitignore`.

Install the QA dependencies:

```
npm ci
npx playwright install chromium       # only if the browser is not present
```

## 2. Run the checks

```
npm run typecheck                     # tsc --noEmit
npm test                              # all 50 tests
npm run test:api                      # API specs
npm run test:db                       # database specs
npm run test:layered                  # layered browser spec
npm run test:contract                 # contract and seeded-fault specs
npm run test:integrity                # eight public-table rule checks
npm run test:proof                    # planted-fault proof schema
npm run test:list                     # list collected tests
npm run report                        # open the HTML report
```

Workers default to 4; set `PW_WORKERS=2` (or another number) to change that. Set `BASE_URL`, `DB_HOST`, `DB_PORT`,
`DB_USER`, `DB_PASSWORD` and `DB_NAME` in the shell when no `.env` is present. The pool fixture accepts only local
database hosts and refuses to connect elsewhere.

## 3. Expected result

A run on the sample data reports **43 passed and 7 failed** in about 5 seconds. The seven failures are the zero-row rule
checks that detect the seeded violations. They are expected and are documented in `docs/verification-log.md`.

| Failing test | Rule | Evidence |
|---|---|---|
| `BR1: no violations in public tables` | BR1 | order_item 18 â†’ order 140 missing |
| `BR2_NO_ITEMS: no violations in public tables` | BR2 | order 109 has no items |
| `BR2_TOTAL: no violations in public tables` | BR2 | order 106 stores 1350.00, items total 1200.00 |
| `BR3: no violations in public tables` | BR3 | customers 4 and 7, same email ignoring case |
| `BR4_QUANTITY: no violations in public tables` | BR4 | order_item 11 in order 107 has quantity 0 |
| `BR5: no violations in public tables` | BR5 | orders 105 and 111 |
| `BR6: no violations in public tables` | BR6 (derived) | order 103 shipped before creation |

`BR4_PRICE_STOCK: no violations in public tables` passes: the sample products have no negative price or stock.
The proof tests pass by checking that the same queries find planted faults and return zero rows on clean copies.
The two `contract-faults.spec.ts` tests pass by confirming the Zod schema rejects the invalid seeded responses.
After fixing the sample data and adding constraints, all 50 tests should pass.

## 4. Data and cleanup

Tests that create orders register them with the `orderCleanup` fixture. Teardown deletes each order through
`DELETE /api/orders/:id` and checks that no matching rows remain in `public.orders` or `public.order_items`. The layered
test does the same in its `cleanup` step. The proof script only writes to `orderguard_proof` and drops that schema after
the run. `sql/integrity_checks.sql` is read-only. Three consecutive runs leave these public row counts:

| Table | Before | After one run | After three runs |
|---|---:|---:|---:|
| `orders` | 14 | 14 | 14 |
| `order_items` | 18 | 18 | 18 |
| `customers` | 10 | 10 | 10 |
| `products` | 10 | 10 | 10 |
| `users` | 4 | 4 | 4 |

## 5. Shop reference

The shop and API share `http://localhost:3001` (or the port set with `SHOP_PORT`). Checkout does not require a login.

| Page | Address |
|---|---|
| Home and products | `/`, `/products`, `/products/1` |
| Cart and checkout | `/cart`, `/checkout` |
| Confirmation | `/order-confirmation?id=…` |
| Log in | `/login` |
| Admin | `/admin`, `/admin/orders`, `/admin/products`, `/admin/customers` |

Test accounts: `student@amit.test` / `Passw0rd!`, `buyer@amit.test` / `Passw0rd!`, `admin@amit.test` / `Admin123!`.

Useful API calls:

```
POST http://localhost:3001/api/orders   {"customerId":1,"items":[{"productId":2,"quantity":3}]}
GET  http://localhost:3001/api/orders/1001
POST http://localhost:3001/api/cart     {"productId":1,"quantity":2}
GET  http://localhost:3001/health
```

Full details are in `API-REFERENCE.md`. For SQL inspection: `docker exec -it amit-eshop-db psql -U qa_user -d shop`.

## 6. Documentation index

- `docs/test-plan.md` — scope, inventory and requirement traceability.
- `docs/constraint-review.md` — schema constraints versus BR1–BR6.
- `docs/test-defects.md` — defect index.
- `docs/verification-log.md` — commands, results and row counts.
- `defects/DEFECT-01.md` … `defects/DEFECT-04.md` — individual findings.
