# Constraint review

Scope: the shipped `db/schema.sql` compared with the rules in `API-REFERENCE.md`. The shipped files were not changed.
BR6 is derived from BR5 and the meaning of the two timestamps: shipping cannot happen before an order is created.

| Rule | Expected behaviour | Enforced by `db/schema.sql` | Gap | Detection |
|---|---|---|---|---|
| BR1 | Every order item belongs to an existing order | `order_items.product_id` has a foreign key; `order_items.order_id` has none | Orphan item rows are accepted | `-- @rule BR1`; seeded item 18 points to order 140 |
| BR2 | Every order has at least one item; total = sum of quantity × unit_price | `total_amount` is `NUMERIC NOT NULL`; no cross-row rule | Empty orders and stored totals disagreeing with their lines are accepted | `-- @rule BR2_NO_ITEMS`, `-- @rule BR2_TOTAL`; seeded orders 109 and 106 |
| BR3 | Customer email unique ignoring letter case | `customers.email` has a case-sensitive `UNIQUE` constraint | Case variants can be inserted | `-- @rule BR3`; seeded customers 4 and 7 |
| BR4 | Quantities at least 1; prices and stock never negative | `products.price >= 0`; no rule for `stock` or `order_items.quantity` | Zero or negative quantities and negative stock are accepted | `-- @rule BR4_QUANTITY`, `-- @rule BR4_PRICE_STOCK`; seeded item 11 has quantity 0 |
| BR5 | A shipped order has `shipped_at`; a pending order has none | `status` is checked against four values; `shipped_at` is nullable with no status rule | Both invalid combinations are accepted | `-- @rule BR5`; seeded orders 105 and 111 |
| BR6 (derived) | `shipped_at` is not earlier than `created_at` | No constraint | A shipping date before the creation date is accepted | `-- @rule BR6`; seeded order 103 |

The API rejects invalid values on new `POST /api/orders` requests, so the gaps are in stored data: sample rows, imported rows,
or rows written outside the API. `sql/integrity_checks.sql` contains one query per row of the table above (eight queries in
total). All queries return zero rows on a database that satisfies the rules. On the sample data, seven return violations
and `BR4_PRICE_STOCK` returns none.

Suggested fixes, not applied here: add `order_items.order_id` as a foreign key, a `CHECK (quantity >= 1)`, a unique index
on `lower(customers.email)`, and status/timestamp `CHECK` constraints. Enforcing the item count and the stored total needs
a trigger or a transaction-level service rule because it spans two tables.

See `defects/DEFECT-01.md` through `defects/DEFECT-04.md` for the individual findings.
