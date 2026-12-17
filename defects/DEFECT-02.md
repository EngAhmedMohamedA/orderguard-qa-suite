# DEFECT-02: order composition and totals are not enforced in storage

- **Rules:** BR2 (at least one item; stored total equals the sum of lines), BR4 (quantity at least 1)
- **Severity:** High
- **Status:** Open (no schema or application file changed)
- **Component:** `db/schema.sql`, `public.orders`, `public.order_items`, response contract

## Observed

Three sample rows break the rules:

| Check | Row | Stored value | Calculated value |
|---|---|---|---|
| BR2_NO_ITEMS | order 109, paid, total 220.00 | no `order_items` rows | at least one item required |
| BR2_TOTAL | order 106, paid | `total_amount = 1350.00` | `1 × 650.00 + 1 × 550.00 = 1200.00` |
| BR4_QUANTITY | order_item 11 in order 107 | `quantity = 0` | quantity at least 1 |

`GET /api/orders/107` and `GET /api/orders/109` both return `200 application/json`, but their bodies fail
`OrderSchema`: the issue paths are `items.0.quantity` and `items` respectively.

## Expected

Every stored order has at least one item with quantity ≥ 1, and `total_amount` equals the sum of `quantity × unit_price`.
A response with quantity 0 or no items does not match the documented order shape.

## Why it happens

`POST /api/orders` validates incoming quantities and computes the total, but the database has no constraint for the item
count, the total, or `order_items.quantity`. Existing rows and writes outside that endpoint are not checked.

## Reproduction

1. Run `npm run test:integrity`; the `BR2_NO_ITEMS`, `BR2_TOTAL` and `BR4_QUANTITY` tests fail with the rows above.
2. Run `npx playwright test tests/api/contract-faults.spec.ts`; both seeded-fault schema checks pass by detecting the
   invalid responses.
3. Run `npm run test:proof`; the matching proof views return the planted counts from `expected_counts`.

## Suggested fix

Add `CHECK (quantity >= 1)` to `order_items`. Enforce the item count and the stored total with a trigger or a
transaction-level rule in every write path. Correct orders 106 and 109 before adding any constraint.
