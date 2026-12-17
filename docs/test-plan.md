# Test plan and traceability

## Purpose and scope

OrderGuard verifies the AMIT demo e-shop at three layers: the orders REST API, the PostgreSQL tables behind it, and the
checkout flow in Chromium. The suite reads the shipped seed data as-is; it does not modify `db/schema.sql`, `db/seed.sql`
or the application source. Tests that find seeded violations are expected to fail and are listed in `README.md`.

## Environment

- Node 22.9 or later, npm, a local PostgreSQL 16 database and the shop on the same host as the tests.
- Configuration comes from `.env` (copy of `.env.example`) or from shell variables. `DB_HOST` must be `localhost`,
  `127.0.0.1` or `::1`; the pool fixture refuses any other host. All values used in queries are passed as parameters.
- The local run used `BASE_URL=http://localhost:3001`, `DB_HOST=localhost`, `DB_PORT=5432`, `DB_USER=qa_user`,
  `DB_PASSWORD=qa_pass`, `DB_NAME=shop`. The shipped `compose.yaml` maps the shop port with `SHOP_PORT`.

## Test inventory

| Area | File | Tests | What it covers |
|---|---|---:|---|
| API happy path | `tests/api/orders-positive.spec.ts` | 11 | Create, total, read-back, fixture, filters, limit, health, products, delete |
| API rejections | `tests/api/orders-negative.spec.ts` | 8 | Documented status/code/field and unchanged table counts |
| API contract | `tests/api/orders-contract.spec.ts` | 6 | Status, content type, Zod schema, values, `Location` header |
| Seeded-fault contract | `tests/api/contract-faults.spec.ts` | 2 | Schema rejects invalid seeded responses 107 and 109 |
| API to database | `tests/db/api-to-db.spec.ts` | 2 | Stored order and lines match `POST /api/orders` and `POST /api/checkout` |
| Database smoke | `tests/db/smoke.spec.ts` | 2 | Pool connectivity, seeded counts and reference rows |
| Rule checks | `tests/db/integrity.spec.ts` | 9 | Eight tagged queries plus tag inventory |
| Query proof | `tests/db/proof.spec.ts` | 9 | Planted faults and clean copies in a separate schema |
| Layered flow | `tests/layered/layered-order.spec.ts` | 1 | API arrange, UI checkout, API read, database check, cleanup |

Total: 50 tests in 9 files.

## Requirement traceability

| Requirement | Artifact |
|---|---|
| Assertion-free API client | `api/orders-client.ts` — returns status, headers, content type, text and parsed body |
| Typed order builder | `helpers/order-data.ts` — `buildOrder(overrides)` returns unique defaults plus fluent methods and an overrides parameter |
| 8+ positive API tests | `tests/api/orders-positive.spec.ts` (11) |
| 3+ negative API tests with status and no order created | `tests/api/orders-negative.spec.ts` (8) |
| Zod schemas for order, create-order and error | `schemas/order.schema.ts` |
| Contract tests: status, content type, schema, values | `tests/api/orders-contract.spec.ts` (6) |
| 2 seeded-fault schema tests | `tests/api/contract-faults.spec.ts` (2) |
| Self-cleaning fixture with cleanup verification | `fixtures/index.ts` — `OrderCleanup` deletes through the API and checks both public tables |
| Worker-scoped pg pool, local-host guard, parameterized queries | `fixtures/index.ts`, `helpers/db.ts` |
| `sql/integrity_checks.sql` with 7+ tagged queries | Eight queries tagged `BR1`, `BR2_NO_ITEMS`, `BR2_TOTAL`, `BR3`, `BR4_QUANTITY`, `BR4_PRICE_STOCK`, `BR5`, `BR6` |
| Constraint review | `docs/constraint-review.md` |
| Database smoke, per-query zero-row tests with rule IDs | `tests/db/smoke.spec.ts`, `tests/db/integrity.spec.ts` |
| 2 API-to-DB tests | `tests/db/api-to-db.spec.ts` |
| Proof schema with planted faults and clean copies | `sql/check_proof.sql`, `tests/db/proof.spec.ts` |
| Layered UI/API/DB test with steps and cleanup | `tests/layered/layered-order.spec.ts` |
| Verification record | `docs/verification-log.md` |
| Defect reports | `defects/DEFECT-01.md` to `DEFECT-04.md`, `docs/test-defects.md` |
| Setup, commands, expected failures, timing, row counts | `README.md` |
| Configuration and scripts | `.env.example`, `.gitignore`, `package.json`, `playwright.config.ts`, `tsconfig.json` |

## Rule and defect traceability

| Rule | Query tag | Seeded evidence | Report |
|---|---|---|---|
| BR1 | `BR1` | order_item 18 â†’ missing order 140 | DEFECT-01 |
| BR2 | `BR2_NO_ITEMS`, `BR2_TOTAL` | orders 109 and 106 | DEFECT-02 |
| BR3 | `BR3` | customers 4 and 7 | DEFECT-03 |
| BR4 | `BR4_QUANTITY`, `BR4_PRICE_STOCK` | order_item 11; no product violation | DEFECT-02 |
| BR5 | `BR5` | orders 105 and 111 | DEFECT-04 |
| BR6 (derived) | `BR6` | order 103 | DEFECT-04 |

## Data handling

Each test that creates an order registers its id with `orderCleanup`. The fixture deletes the order through
`DELETE /api/orders/:id` and verifies that neither `public.orders` nor `public.order_items` still has rows for that id.
The layered test performs the same work in its `cleanup` step. The proof script uses only `orderguard_proof` and drops
that schema afterwards. `sql/integrity_checks.sql` is read-only.

## Execution

Run `npm run typecheck` then `npm test -- --workers=4 --fully-parallel`. A clean run on the sample database reports
43 passed and 7 failed; the seven failures are the rule checks that detect the seeded defects. See `README.md` for
commands, timing and row counts.
