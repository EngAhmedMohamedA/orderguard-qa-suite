# Verification log

Recorded on 2026-12-17 against the local stack (`amit-eshop` on port 3001, `amit-eshop-db` on port 5432).
Commands ran from the project root. A local `.env` supplied the values in `README.md`; it is git-ignored and the
repository ships `.env.example` only.

| Command | Result |
|---|---|
| `npm ci` | Lock file in sync; dependencies installed |
| `npx tsc --noEmit` | Exit 0, no diagnostics |
| `npx playwright test --list` | 50 tests in 9 files |
| `npm test -- --workers=4 --fully-parallel`, three consecutive runs | 43 passed and 7 failed each time; 4.5–6.0 s per run |
| Fresh clone from GitHub: `npm ci`, `npx tsc --noEmit`, same test command | 89 packages installed; typecheck clean; 43 passed and 7 failed; counts unchanged |

The seven failures are the intended detections of the seeded violations, one per rule tag:
`BR1`, `BR2_NO_ITEMS`, `BR2_TOTAL`, `BR3`, `BR4_QUANTITY`, `BR5`, `BR6`.
`BR4_PRICE_STOCK` passed on the sample data. The failure messages name the offending rows, for example
`BR4_QUANTITY returned 1 violation(s): [{"order_item_id":11,"order_id":107,"quantity":0}]`.

Additional checks in the same runs:

- `contract-faults.spec.ts`: both checks passed; `OrderSchema` rejected order 107 at `items.0.quantity` and order 109 at `items`.
- `proof.spec.ts`: all eight views returned the counts in `orderguard_proof.expected_counts` (faulty 1, 1, 1, 1, 1, 1, 2, 1; clean 0 each). The describe block is serial so its shared schema is not dropped by another worker.
- `layered-order.spec.ts`: all four layer steps and the cleanup step passed; the confirmation page showed `#<id>`, `EGP 900` and `pending`.
- `api-to-db.spec.ts`: both tests passed; stored totals and item prices matched the API responses.
- `orders-negative.spec.ts`: all eight tests passed. Instead of total table counts, each test counts orders for a customer id that no other test uses (or inspects sample order 101), so parallel workers cannot cause a false failure. Every rejected request left that count unchanged.
- A temporary failing test created one order, asserted `1 === 2`, then let `orderCleanup` tear down. The test failed as expected and the public counts returned to `orders=14`, `order_items=18`, `customers=10`; the temporary spec was removed.

Public row counts before the three runs and after every run were identical:

| Table | Before | After run 1 | After run 2 | After run 3 |
|---|---:|---:|---:|---:|
| `public.orders` | 14 | 14 | 14 | 14 |
| `public.order_items` | 18 | 18 | 18 | 18 |
| `public.customers` | 10 | 10 | 10 | 10 |
| `public.products` | 10 | 10 | 10 | 10 |
| `public.users` | 4 | 4 | 4 | 4 |

The `orderguard_proof` schema was absent after every run (the proof fixture drops it in `afterAll`).

Four points from earlier runs were resolved before the final runs: the layered test had used the standalone `request`
fixture, which does not share the browser's cart cookie (it now uses `page.request` through `pageApi`); the proof
schema's order 4 stored a total that produced a second `BR2_TOTAL` row (its stored total is now 0.00 to match its
zero-quantity line); the list contract test asserted the order direction described in `API-REFERENCE.md`, while the
running service returns ascending ids, so it now checks count, schema, distinct ids and id range without asserting
direction; and order ids are registered with `orderCleanup` immediately after the response is parsed, before value
assertions, so a failing assertion still removes the order.
