-- AMIT demo e-shop: sample data. Running it again returns the database to this starting state.
-- All names and addresses are made up.

TRUNCATE order_items, orders, customers, products, users RESTART IDENTITY CASCADE;

INSERT INTO products (id, name, slug, price, stock, category, description) VALUES
  (1,  'Wireless Mouse',      'wireless-mouse',      450.00,  25, 'Accessories', 'Quiet two-button mouse with a USB receiver.'),
  (2,  'Wireless Keyboard',   'wireless-keyboard',   650.00,  30, 'Accessories', 'Full-size keyboard with Arabic and English keys.'),
  (3,  'Gaming Mouse',        'gaming-mouse',        900.00,  12, 'Accessories', 'Wired mouse with six programmable buttons.'),
  (4,  'Wireless Headphones', 'wireless-headphones', 1200.00, 15, 'Audio',       'Over-ear headphones with 30 hours of battery.'),
  (5,  'AMIT Coffee Mug',     'amit-coffee-mug',     150.00,  40, 'Gifts',       'Ceramic mug with the AMIT logo, 350 ml.'),
  (6,  'USB-C Hub',           'usb-c-hub',           350.00,  20, 'Accessories', 'Four ports: two USB-A, one HDMI, one USB-C.'),
  (7,  'Laptop Stand',        'laptop-stand',        550.00,  10, 'Office',      'Aluminium stand with six height settings.'),
  (8,  'Webcam HD',           'webcam-hd',           800.00,   0, 'Accessories', '1080p webcam with a built-in microphone.'),
  (9,  'A5 Notebook',         'a5-notebook',          60.00, 100, 'Office',      'Dotted notebook, 120 pages.'),
  (10, 'Desk Lamp',           'desk-lamp',           400.00,  18, 'Office',      'LED lamp with three brightness levels.');

INSERT INTO customers (id, full_name, email, city, created_at) VALUES
  (1,  'Mona Ibrahim',  'mona.ibrahim@example.com',  'Cairo',      '2026-08-01 10:00:00+02'),
  (2,  'Karim Saleh',   'karim.saleh@example.com',   'Giza',       '2026-08-03 11:30:00+02'),
  (3,  'Hana Lotfy',    'hana.lotfy@example.com',    'Alexandria', '2026-08-05 09:15:00+02'),
  (4,  'Youssef Adel',  'youssef.adel@example.com',  'Cairo',      '2026-08-07 14:00:00+02'),
  (5,  'Laila Samir',   'laila.samir@example.com',   'Tanta',      '2026-08-10 16:45:00+02'),
  (6,  'Tarek Fouad',   'tarek.fouad@example.com',   'Mansoura',   '2026-08-12 12:00:00+02'),
  (7,  'Youssef Adel',  'Youssef.Adel@example.com',  'Cairo',      '2026-09-02 18:20:00+02'),
  (8,  'Nadia Hamdy',   'nadia.hamdy@example.com',   'Aswan',      '2026-09-04 08:05:00+02'),
  (9,  'Ziad Mahmoud',  'ziad.mahmoud@example.com',  'Luxor',      '2026-09-06 13:10:00+02'),
  (10, 'Rania Helmy',   'rania.helmy@example.com',   'Port Said',  '2026-09-08 15:30:00+02');

INSERT INTO orders (id, customer_id, customer_email, status, total_amount, created_at, shipped_at) VALUES
  (100, 2,  'karim.saleh@example.com',  'paid',      1100.00, '2026-10-01 10:00:00+02', NULL),
  (101, 1,  'mona.ibrahim@example.com', 'paid',       300.00, '2026-10-02 11:00:00+02', NULL),
  (102, 3,  'hana.lotfy@example.com',   'shipped',   1200.00, '2026-10-03 09:30:00+02', '2026-10-05 12:00:00+02'),
  (103, 4,  'youssef.adel@example.com', 'shipped',    350.00, '2026-10-10 15:00:00+02', '2026-10-08 10:00:00+02'),
  (104, 5,  'laila.samir@example.com',  'paid',       920.00, '2026-10-11 17:20:00+02', NULL),
  (105, 6,  'tarek.fouad@example.com',  'shipped',    550.00, '2026-10-12 08:40:00+02', NULL),
  (106, 9,  'ziad.mahmoud@example.com', 'paid',      1350.00, '2026-10-14 19:05:00+02', NULL),
  (107, 10, 'rania.helmy@example.com',  'pending',    150.00, '2026-10-15 13:00:00+02', NULL),
  (108, 2,  'karim.saleh@example.com',  'cancelled',  900.00, '2026-10-16 10:10:00+02', NULL),
  (109, 3,  'hana.lotfy@example.com',   'paid',       220.00, '2026-10-18 16:00:00+02', NULL),
  (110, 1,  'mona.ibrahim@example.com', 'pending',    450.00, '2026-10-20 09:00:00+02', NULL),
  (111, 5,  'laila.samir@example.com',  'pending',     60.00, '2026-10-21 11:45:00+02', '2026-10-23 10:00:00+02'),
  (112, 7,  'Youssef.Adel@example.com', 'paid',       800.00, '2026-10-22 14:30:00+02', NULL),
  (113, 4,  'youssef.adel@example.com', 'paid',      1300.00, '2026-10-25 18:00:00+02', NULL);

INSERT INTO order_items (id, order_id, product_id, quantity, unit_price) VALUES
  (1,  100, 1,  1, 450.00),
  (2,  100, 2,  1, 650.00),
  (3,  101, 5,  2, 150.00),
  (4,  102, 4,  1, 1200.00),
  (5,  103, 6,  1, 350.00),
  (6,  104, 10, 2, 400.00),
  (7,  104, 9,  2, 60.00),
  (8,  105, 7,  1, 550.00),
  (9,  106, 2,  1, 650.00),
  (10, 106, 7,  1, 550.00),
  (11, 107, 1,  0, 450.00),
  (12, 107, 5,  1, 150.00),
  (13, 108, 3,  1, 900.00),
  (14, 110, 1,  1, 450.00),
  (15, 111, 9,  1, 60.00),
  (16, 112, 8,  1, 800.00),
  (17, 113, 2,  2, 650.00),
  (18, 140, 10, 1, 400.00);

INSERT INTO users (id, email, password_hash, display_name, role, is_sample) VALUES
  (1, 'student@amit.test',   'da2101763049e5b3132fb13b8b2ded0b1771e1a878d76ae9355c005d2d3d1aeb', 'Student', 'customer', true),
  (2, 'student@example.com', '51b08baf2b335956a526b4addd181c808104ba4f6c26d2cf1b5aaf4e92f78ea4', 'Student', 'customer', true),
  (3, 'buyer@amit.test',     'aae35ddaf987d78adf3733b522b3f0a3e6cc562b7e908cd54d60fec5fee6e4df', 'Buyer',   'customer', true),
  (4, 'admin@amit.test',     'e4c15cae1600568487708bdc07bd2c95f1c7dc43413a55ec1ca924ee0041a377', 'Admin',   'admin',    true);

-- New rows created by the shop and by tests get ids far above the sample rows.
SELECT setval('products_id_seq', 100);
SELECT setval('customers_id_seq', 100);
SELECT setval('orders_id_seq', 1000);
SELECT setval('order_items_id_seq', 1000);
SELECT setval('users_id_seq', 100);
