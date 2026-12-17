-- OrderGuard: proof of the eight integrity queries in integrity_checks.sql.
-- This script builds a separate schema with small, hand-calculable tables. It never touches public tables.
-- Each rule has a view over the planted faults and a matching view over a clean copy of the same rows.
-- expected_counts gives the row count each view must return: faulty > 0, clean = 0.

DROP SCHEMA IF EXISTS orderguard_proof CASCADE;
CREATE SCHEMA orderguard_proof;

CREATE TABLE orderguard_proof.customers (
  id integer PRIMARY KEY,
  email text NOT NULL
);
CREATE TABLE orderguard_proof.products (
  id integer PRIMARY KEY,
  price numeric(10,2) NOT NULL,
  stock integer NOT NULL
);
CREATE TABLE orderguard_proof.orders (
  id integer PRIMARY KEY,
  customer_id integer,
  customer_email text NOT NULL,
  status text NOT NULL,
  total_amount numeric(10,2) NOT NULL,
  created_at timestamptz NOT NULL,
  shipped_at timestamptz
);
CREATE TABLE orderguard_proof.order_items (
  id integer PRIMARY KEY,
  order_id integer NOT NULL,
  product_id integer NOT NULL,
  quantity integer NOT NULL,
  unit_price numeric(10,2) NOT NULL
);

-- Planted faults in four orders and four customers/products:
--   customer 1 'ada@example.test' and customer 2 'Ada@example.test' -> one BR3 group.
--   product 11 price -1 -> one BR4_PRICE_STOCK row.
--   order 1: items 2*5 + 2*5 = 20, stored 20 -> clean example.
--   order 2: items 1*5 + 2*5 = 15, stored 16 -> one BR2_TOTAL row; shipped_at precedes created_at -> one BR6 row.
--   order 3: no items -> one BR2_NO_ITEMS row; pending with shipped_at -> one BR5 row.
--   order 4: shipped with no shipped_at -> one BR5 row; item 5 has quantity 0 and total 0 -> one BR4_QUANTITY row, no BR2_TOTAL row.
--   order_item 6 points to order 99, which does not exist -> one BR1 row.
INSERT INTO orderguard_proof.customers (id, email) VALUES
  (1, 'ada@example.test'),
  (2, 'Ada@example.test');

INSERT INTO orderguard_proof.products (id, price, stock) VALUES
  (10, 5.00, 10),
  (11, -1.00, 5);

INSERT INTO orderguard_proof.orders (id, customer_id, customer_email, status, total_amount, created_at, shipped_at) VALUES
  (1, 1, 'ada@example.test', 'paid',    20.00, '2026-01-01 10:00:00+00', NULL),
  (2, 2, 'Ada@example.test', 'shipped', 16.00, '2026-01-02 10:00:00+00', '2026-01-01 10:00:00+00'),
  (3, NULL, 'guest@example.test', 'pending', 15.00, '2026-01-03 10:00:00+00', '2026-01-04 10:00:00+00'),
  (4, 1, 'ada@example.test', 'shipped',  0.00, '2026-01-04 10:00:00+00', NULL);

INSERT INTO orderguard_proof.order_items (id, order_id, product_id, quantity, unit_price) VALUES
  (1, 1, 10, 2, 5.00),
  (2, 1, 10, 2, 5.00),
  (3, 2, 10, 1, 5.00),
  (4, 2, 10, 2, 5.00),
  (5, 4, 10, 0, 5.00),
  (6, 99, 10, 1, 5.00);

-- Clean copies: same shape and similar values, with each fault corrected.
--   customer 2 renamed; product 11 price fixed; order 2 total 15 and shipped_at after created_at;
--   order 3 gets one item and no shipped_at; order 4 gets shipped_at and quantity 1; order_item 6 removed.
CREATE TABLE orderguard_proof.customers_clean AS SELECT * FROM orderguard_proof.customers WHERE false;
INSERT INTO orderguard_proof.customers_clean (id, email) VALUES
  (1, 'ada@example.test'),
  (2, 'grace@example.test');

CREATE TABLE orderguard_proof.products_clean AS SELECT * FROM orderguard_proof.products WHERE false;
INSERT INTO orderguard_proof.products_clean (id, price, stock) VALUES
  (10, 5.00, 10),
  (11, 1.00, 5);

CREATE TABLE orderguard_proof.orders_clean AS SELECT * FROM orderguard_proof.orders WHERE false;
INSERT INTO orderguard_proof.orders_clean (id, customer_id, customer_email, status, total_amount, created_at, shipped_at) VALUES
  (1, 1, 'ada@example.test', 'paid',    20.00, '2026-01-01 10:00:00+00', NULL),
  (2, 2, 'grace@example.test', 'shipped', 15.00, '2026-01-02 10:00:00+00', '2026-01-03 10:00:00+00'),
  (3, NULL, 'guest@example.test', 'pending', 5.00, '2026-01-03 10:00:00+00', NULL),
  (4, 1, 'ada@example.test', 'shipped',  5.00, '2026-01-04 10:00:00+00', '2026-01-05 10:00:00+00');

CREATE TABLE orderguard_proof.order_items_clean AS SELECT * FROM orderguard_proof.order_items WHERE false;
INSERT INTO orderguard_proof.order_items_clean (id, order_id, product_id, quantity, unit_price) VALUES
  (1, 1, 10, 2, 5.00),
  (2, 1, 10, 2, 5.00),
  (3, 2, 10, 1, 5.00),
  (4, 2, 10, 2, 5.00),
  (5, 4, 10, 1, 5.00),
  (6, 3, 10, 1, 5.00);

-- Violation views over the planted faults.
CREATE VIEW orderguard_proof.v_br1_orphan_item AS
SELECT oi.id AS order_item_id, oi.order_id
FROM orderguard_proof.order_items AS oi
LEFT JOIN orderguard_proof.orders AS o ON o.id = oi.order_id
WHERE o.id IS NULL;

CREATE VIEW orderguard_proof.v_br2_no_items AS
SELECT o.id AS order_id, o.total_amount
FROM orderguard_proof.orders AS o
LEFT JOIN orderguard_proof.order_items AS oi ON oi.order_id = o.id
WHERE oi.id IS NULL;

CREATE VIEW orderguard_proof.v_br2_total AS
SELECT o.id AS order_id, o.total_amount, SUM(oi.quantity * oi.unit_price) AS items_total
FROM orderguard_proof.orders AS o
JOIN orderguard_proof.order_items AS oi ON oi.order_id = o.id
GROUP BY o.id, o.total_amount
HAVING o.total_amount <> SUM(oi.quantity * oi.unit_price);

CREATE VIEW orderguard_proof.v_br3_email AS
SELECT lower(c.email) AS email_key, count(*) AS customer_count, array_agg(c.id ORDER BY c.id) AS customer_ids
FROM orderguard_proof.customers AS c
GROUP BY lower(c.email)
HAVING count(*) > 1;

CREATE VIEW orderguard_proof.v_br4_quantity AS
SELECT oi.id AS order_item_id, oi.order_id, oi.quantity
FROM orderguard_proof.order_items AS oi
WHERE oi.quantity < 1;

CREATE VIEW orderguard_proof.v_br4_price_stock AS
SELECT p.id AS product_id, p.price, p.stock
FROM orderguard_proof.products AS p
WHERE p.price < 0 OR p.stock < 0;

CREATE VIEW orderguard_proof.v_br5_shipping AS
SELECT o.id AS order_id, o.status, o.shipped_at
FROM orderguard_proof.orders AS o
WHERE (o.status = 'shipped' AND o.shipped_at IS NULL)
   OR (o.status = 'pending' AND o.shipped_at IS NOT NULL);

CREATE VIEW orderguard_proof.v_br6_timeline AS
SELECT o.id AS order_id, o.created_at, o.shipped_at
FROM orderguard_proof.orders AS o
WHERE o.shipped_at IS NOT NULL AND o.shipped_at < o.created_at;

-- Matching views over the clean copies. Every one must return zero rows.
CREATE VIEW orderguard_proof.v_br1_orphan_item_clean AS
SELECT oi.id AS order_item_id, oi.order_id
FROM orderguard_proof.order_items_clean AS oi
LEFT JOIN orderguard_proof.orders_clean AS o ON o.id = oi.order_id
WHERE o.id IS NULL;

CREATE VIEW orderguard_proof.v_br2_no_items_clean AS
SELECT o.id AS order_id, o.total_amount
FROM orderguard_proof.orders_clean AS o
LEFT JOIN orderguard_proof.order_items_clean AS oi ON oi.order_id = o.id
WHERE oi.id IS NULL;

CREATE VIEW orderguard_proof.v_br2_total_clean AS
SELECT o.id AS order_id, o.total_amount, SUM(oi.quantity * oi.unit_price) AS items_total
FROM orderguard_proof.orders_clean AS o
JOIN orderguard_proof.order_items_clean AS oi ON oi.order_id = o.id
GROUP BY o.id, o.total_amount
HAVING o.total_amount <> SUM(oi.quantity * oi.unit_price);

CREATE VIEW orderguard_proof.v_br3_email_clean AS
SELECT lower(c.email) AS email_key, count(*) AS customer_count, array_agg(c.id ORDER BY c.id) AS customer_ids
FROM orderguard_proof.customers_clean AS c
GROUP BY lower(c.email)
HAVING count(*) > 1;

CREATE VIEW orderguard_proof.v_br4_quantity_clean AS
SELECT oi.id AS order_item_id, oi.order_id, oi.quantity
FROM orderguard_proof.order_items_clean AS oi
WHERE oi.quantity < 1;

CREATE VIEW orderguard_proof.v_br4_price_stock_clean AS
SELECT p.id AS product_id, p.price, p.stock
FROM orderguard_proof.products_clean AS p
WHERE p.price < 0 OR p.stock < 0;

CREATE VIEW orderguard_proof.v_br5_shipping_clean AS
SELECT o.id AS order_id, o.status, o.shipped_at
FROM orderguard_proof.orders_clean AS o
WHERE (o.status = 'shipped' AND o.shipped_at IS NULL)
   OR (o.status = 'pending' AND o.shipped_at IS NOT NULL);

CREATE VIEW orderguard_proof.v_br6_timeline_clean AS
SELECT o.id AS order_id, o.created_at, o.shipped_at
FROM orderguard_proof.orders_clean AS o
WHERE o.shipped_at IS NOT NULL AND o.shipped_at < o.created_at;

CREATE TABLE orderguard_proof.expected_counts (
  rule_id text PRIMARY KEY,
  faulty_count integer NOT NULL,
  clean_count integer NOT NULL
);

INSERT INTO orderguard_proof.expected_counts (rule_id, faulty_count, clean_count) VALUES
  ('BR1', 1, 0),
  ('BR2_NO_ITEMS', 1, 0),
  ('BR2_TOTAL', 1, 0),
  ('BR3', 1, 0),
  ('BR4_QUANTITY', 1, 0),
  ('BR4_PRICE_STOCK', 1, 0),
  ('BR5', 2, 0),
  ('BR6', 1, 0);

SELECT rule_id, faulty_count, clean_count FROM orderguard_proof.expected_counts ORDER BY rule_id;
