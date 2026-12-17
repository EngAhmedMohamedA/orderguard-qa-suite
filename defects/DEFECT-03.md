# DEFECT-03: customer email uniqueness is case-sensitive

- **Rule:** BR3 — customer email is unique ignoring letter case.
- **Severity:** Medium
- **Status:** Open (no schema or application file changed)
- **Component:** `db/schema.sql`, `public.customers`

## Observed

Customers 4 (`youssef.adel@example.com`) and 7 (`Youssef.Adel@example.com`) differ only in letter case.
The `-- @rule BR3` query returns:

```text
email_key                 | customer_count | customer_ids
youssef.adel@example.com  | 2              | {4,7}
```

## Expected

The two addresses denote the same email, so only one customer row should be accepted. A clean database returns zero
groups from the BR3 query.

## Why it happens

`customers.email` is declared `UNIQUE`, which compares text case-sensitively in PostgreSQL. The shop's login lookup uses
`lower(email)`, so the two rows can also be confused by address-based lookups.

## Reproduction

1. Run `npm run test:integrity` and read the `BR3` failure.
2. Run `npm run test:proof`: `v_br3_email` returns one group and `v_br3_email_clean` returns zero.

## Suggested fix

Merge the duplicate customer rows, update references, then replace the case-sensitive constraint with
`CREATE UNIQUE INDEX ... ON customers (lower(email))`.
