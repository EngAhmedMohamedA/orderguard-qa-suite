# DEFECT-04: shipping status and dates are inconsistent

- **Rules:** BR5 (shipped orders have a shipping date, pending orders do not), BR6 derived (shipping cannot precede creation)
- **Severity:** Medium
- **Status:** Open (no schema or application file changed)
- **Component:** `db/schema.sql`, `public.orders`

## Observed

| Order | Status | `created_at` (UTC) | `shipped_at` (UTC) | Broken rule |
|---|---|---|---|---|
| 103 | shipped | 2026-10-10T13:00:00Z | 2026-10-08T08:00:00Z | BR6 |
| 105 | shipped | 2026-10-12T06:40:00Z | NULL | BR5 |
| 111 | pending | 2026-10-21T09:45:00Z | 2026-10-23T08:00:00Z | BR5 |

The `-- @rule BR5` query returns orders 105 and 111; the `-- @rule BR6` query returns order 103.

## Expected

A shipped order has a `shipped_at` date after `created_at`; a pending order has no shipping date.

## Why it happens

`status` is restricted to four values and `shipped_at` is nullable, but no constraint relates the two columns or their
order in time. New orders created through the API are `pending` with no shipping date, and the admin endpoint sets a date
when moving an order to `shipped`, so the violations come from data written outside those paths.

## Reproduction

1. Run `npm run test:integrity`; the `BR5` and `BR6` tests fail with the rows above.
2. Run `npm run test:proof`: `v_br5_shipping` returns two rows, `v_br6_timeline` returns one, and both clean views return zero.

## Suggested fix

Correct the three sample rows, then add `CHECK` constraints for the status/date combination and for
`shipped_at >= created_at`.
