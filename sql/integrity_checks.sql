-- OrderGuard: business-rule violation queries against the shop's public tables.
-- Run each SELECT separately. A database that satisfies the rules returns zero rows for every query.
-- Every query starts with a `-- @rule <id>` marker; the QA suite uses the marker to run each query by itself.

-- @rule BR1
-- Every order item belongs to an existing order.
SELECT oi.id AS order_item_id, oi.order_id
FROM public.order_items AS oi
LEFT JOIN public.orders AS o ON o.id = oi.order_id
WHERE o.id IS NULL
ORDER BY oi.id;

-- @rule BR2_NO_ITEMS
-- Every order has at least one item.
SELECT o.id AS order_id, o.total_amount
FROM public.orders AS o
LEFT JOIN public.order_items AS oi ON oi.order_id = o.id
WHERE oi.id IS NULL
ORDER BY o.id;

-- @rule BR2_TOTAL
-- The stored total equals the sum of quantity * unit_price. Orders without items are covered by BR2_NO_ITEMS.
SELECT o.id AS order_id, o.total_amount, SUM(oi.quantity * oi.unit_price) AS items_total
FROM public.orders AS o
JOIN public.order_items AS oi ON oi.order_id = o.id
GROUP BY o.id, o.total_amount
HAVING o.total_amount <> SUM(oi.quantity * oi.unit_price)
ORDER BY o.id;

-- @rule BR3
-- Customer email is unique when letter case is ignored.
SELECT lower(c.email) AS email_key, count(*) AS customer_count, array_agg(c.id ORDER BY c.id) AS customer_ids
FROM public.customers AS c
GROUP BY lower(c.email)
HAVING count(*) > 1
ORDER BY email_key;

-- @rule BR4_QUANTITY
-- Order item quantities are at least 1.
SELECT oi.id AS order_item_id, oi.order_id, oi.quantity
FROM public.order_items AS oi
WHERE oi.quantity < 1
ORDER BY oi.id;

-- @rule BR4_PRICE_STOCK
-- Product prices and stock are never negative.
SELECT p.id AS product_id, p.price, p.stock
FROM public.products AS p
WHERE p.price < 0 OR p.stock < 0
ORDER BY p.id;

-- @rule BR5
-- A shipped order has a shipped_at date; a pending order has none.
SELECT o.id AS order_id, o.status, o.shipped_at
FROM public.orders AS o
WHERE (o.status = 'shipped' AND o.shipped_at IS NULL)
   OR (o.status = 'pending' AND o.shipped_at IS NOT NULL)
ORDER BY o.id;

-- @rule BR6
-- Derived rule: a shipped_at date cannot be earlier than the order's created_at date.
SELECT o.id AS order_id, o.created_at, o.shipped_at
FROM public.orders AS o
WHERE o.shipped_at IS NOT NULL AND o.shipped_at < o.created_at
ORDER BY o.id;
