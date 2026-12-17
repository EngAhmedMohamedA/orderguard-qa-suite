# DEFECT-01: order item can reference a missing order

- **Rule:** BR1 — every order item belongs to an existing order.
- **Severity:** High
- **Status:** Open (no schema or application file changed)
- **Component:** `db/schema.sql`, `public.order_items`

## Observed

`public.order_items` row 18 has `order_id = 140`. No row with id 140 exists in `public.orders`.
The row is returned by the `-- @rule BR1` query in `sql/integrity_checks.sql`:

```text
order_item_id | order_id
18            | 140
```

## Expected

An order item must have a parent order. A database that satisfies BR1 returns zero rows for this query.

## Why it happens

`order_items.product_id` references `products(id)`, but `order_items.order_id` has no foreign key. Rows written outside
the API can point at an order that does not exist. The `DELETE /api/orders/:id` endpoint removes children before parents,
so it does not create this state, but nothing prevents other writers.

## Reproduction

1. Start the shop and database.
2. Run `npm run test:integrity` and read the `BR1` failure, or run the first query in `sql/integrity_checks.sql`.
3. Run `npm run test:proof` for the planted version: view `v_br1_orphan_item` returns one row and its clean copy returns zero.

## Suggested fix

Add `order_items.order_id` as a foreign key to `orders(id)` and remove or re-parent the existing orphan row before
applying the constraint.
