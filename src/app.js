// The AMIT demo e-shop web app: pages, JSON API and orders service.
// One code base serves several shop profiles (see src/profiles/). The profile decides the catalogue,
// the currency, which features are switched on, and how a cart is priced.
import express from 'express';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CartStore, cartQuantity } from './carts.js';
import {
  hashPassword,
  issueToken,
  readToken,
  tokenFromRequest,
  parseCookies,
  SESSION_COOKIE,
  CART_COOKIE,
  TOKEN_HOURS,
} from './auth.js';
import { header, footer, clientConfig, esc } from './layout.js';
import { seed } from './db.js';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FIRST_NEW_ORDER_ID = 1001;
export const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'cancelled'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const money = (n) => Math.round(Number(n) * 100) / 100;

export function isPositiveInt(v) {
  return Number.isInteger(v) && v > 0;
}

function parseId(raw) {
  return /^\d{1,9}$/.test(String(raw)) ? Number(raw) : null;
}

export function createApp({ db, profile }) {
  const app = express();
  const carts = new CartStore();
  const dirs = [...(profile.staticDirs || []).map((d) => path.join(ROOT, d)), path.join(ROOT, 'public')];
  const pageCache = new Map();

  app.set('trust proxy', true);
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false }));

  // ---------- helpers ----------
  async function currentUser(req) {
    if (req._userLoaded) return req._user;
    req._userLoaded = true;
    const id = readToken(tokenFromRequest(req));
    if (!id) return (req._user = null);
    const { rows } = await db.query('SELECT id, email, display_name, role, is_sample FROM users WHERE id = $1', [id]);
    return (req._user = rows[0] || null);
  }

  function getCart(req) {
    return carts.get(parseCookies(req.headers.cookie)[CART_COOKIE]);
  }

  function ensureCart(req, res) {
    let cart = getCart(req);
    if (!cart) {
      cart = carts.create();
      res.cookie(CART_COOKIE, cart.id, { httpOnly: true, sameSite: 'lax', path: '/' });
    }
    return cart;
  }

  function dropCart(req, res) {
    const cart = getCart(req);
    if (cart) carts.delete(cart.id);
    res.clearCookie(CART_COOKIE, { path: '/' });
  }

  async function loadProducts() {
    const { rows } = await db.query('SELECT id, name, slug, price, stock, category, description FROM products ORDER BY id');
    return rows.map(productJson);
  }

  async function loadProduct(id) {
    const { rows } = await db.query('SELECT id, name, slug, price, stock, category, description FROM products WHERE id = $1', [id]);
    return rows[0] ? productJson(rows[0]) : null;
  }

  async function cartSummary(cart) {
    const lines = [];
    if (cart && cart.items.size) {
      const ids = [...cart.items.keys()];
      const { rows } = await db.query('SELECT id, name, slug, price, stock FROM products WHERE id = ANY($1::int[]) ORDER BY id', [ids]);
      const byId = new Map(rows.map((r) => [r.id, productJson(r)]));
      for (const [productId, quantity] of cart.items) {
        const p = byId.get(productId);
        if (!p) continue;
        lines.push({ productId, name: p.name, slug: p.slug, price: p.price, stock: p.stock, quantity, lineTotal: money(p.price * quantity) });
      }
    }
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const priced = profile.priceCart(lines, cart);
    return { cartId: cart ? cart.id : null, items: lines.map(({ stock, ...l }) => l), count, ...priced };
  }

  function sendError(res, err) {
    res.status(err.status).json({ error: err.code, message: err.message, ...err.extra });
  }

  async function findFile(rel) {
    for (const dir of dirs) {
      const file = path.join(dir, rel);
      if (existsSync(file)) return file;
    }
    return null;
  }

  async function renderPage(req, res, name, { status = 200, title, user, query, vars = {} } = {}) {
    // Profiles without logins hand out the cart cookie with the first page, so two quick Add to cart clicks share
    // one cart. The others create it on the first add, so a saved login (storage state) never carries a cart.
    if (profile.cartCookieOnPage) ensureCart(req, res);
    let tpl = pageCache.get(name);
    if (!tpl) {
      const file = await findFile(path.join('pages', `${name}.html`));
      if (!file) throw new Error(`Missing page template ${name}`);
      tpl = await readFile(file, 'utf8');
      pageCache.set(name, tpl);
    }
    const u = user === undefined ? await currentUser(req) : user;
    const cfg = clientConfig(profile, u);
    const html = tpl
      .replaceAll('{{title}}', esc(title ? `${title} | ${profile.title}` : profile.title))
      .replaceAll('{{shopTitle}}', esc(profile.title))
      .replaceAll('{{header}}', header(profile, { user: u, cartCount: cartQuantity(getCart(req)), query: query ?? (typeof req.query.q === 'string' ? req.query.q : '') }))
      .replaceAll('{{footer}}', footer(profile))
      .replaceAll('{{config}}', `<script>window.SHOP = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>`)
      .replace(/\{\{var:(\w+)\}\}/g, (_, k) => esc(vars[k] ?? ''));
    res.status(status).type('html').send(html);
  }

  const page = (name, title, access = 'any') => async (req, res) => {
    const user = await currentUser(req);
    if (access !== 'any' && !user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
    if (access === 'admin' && user.role !== 'admin') return renderPage(req, res, 'denied', { status: 403, title: 'Access denied', user });
    return renderPage(req, res, name, { title, user });
  };

  const requireUserApi = async (req, res, next) => {
    const user = await currentUser(req);
    if (!user) return sendError(res, new HttpError(401, 'UNAUTHENTICATED', 'Log in to use this endpoint'));
    next();
  };

  const requireAdminApi = async (req, res, next) => {
    const user = await currentUser(req);
    if (!user) return sendError(res, new HttpError(401, 'UNAUTHENTICATED', 'Log in to use this endpoint'));
    if (user.role !== 'admin') return sendError(res, new HttpError(403, 'FORBIDDEN', 'Access denied'));
    next();
  };

  function setSession(res, userId) {
    const token = issueToken(userId);
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: TOKEN_HOURS * 3600 * 1000 });
    return token;
  }

  async function readOrder(id, q = db.query.bind(db)) {
    const { rows } = await q(
      'SELECT id, customer_id, customer_email, status, total_amount, created_at, shipped_at FROM orders WHERE id = $1',
      [id],
    );
    if (!rows[0]) return null;
    const items = await q(
      `SELECT oi.product_id, p.name, oi.quantity, oi.unit_price
         FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
        WHERE oi.order_id = $1 ORDER BY oi.id`,
      [id],
    );
    return orderJson(rows[0], items.rows);
  }

  async function createOrder({ customerId, email, lines }) {
    const sum = money(lines.reduce((s, l) => s + l.price * l.quantity, 0));
    const total = profile.storedTotal ? profile.storedTotal(sum) : sum;
    return db.tx(async (q) => {
      const { rows } = await q(
        `INSERT INTO orders (customer_id, customer_email, status, total_amount)
         VALUES ($1, $2, 'pending', $3) RETURNING id`,
        [customerId, email, total],
      );
      const orderId = rows[0].id;
      for (const l of lines) {
        await q('INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)', [
          orderId,
          l.productId,
          l.quantity,
          l.price,
        ]);
      }
      return readOrder(orderId, q);
    });
  }

  const ctx = {
    db,
    profile,
    carts,
    currentUser,
    getCart,
    ensureCart,
    dropCart,
    cartSummary,
    loadProduct,
    loadProducts,
    readOrder,
    createOrder,
    renderPage,
    page,
    sendError,
    setSession,
    requireUserApi,
    requireAdminApi,
    HttpError,
  };

  // ---------- health and reset ----------
  app.get('/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', app: profile.app, build: profile.build });
    } catch {
      res.status(503).json({ status: 'unavailable', app: profile.app, build: profile.build, error: 'DATABASE_UNAVAILABLE' });
    }
  });

  app.post('/__reset', async (req, res) => {
    const expected = process.env.RESET_TOKEN;
    if (!expected) return sendError(res, new HttpError(404, 'NOT_FOUND', 'Not found'));
    if (req.get('x-reset-token') !== expected) return sendError(res, new HttpError(403, 'FORBIDDEN', 'Wrong reset token'));
    await seed(db, profile);
    carts.clear();
    res.json({ status: 'reset' });
  });

  app.get('/api/config', async (req, res) => res.json(clientConfig(profile, await currentUser(req))));

  // Profile routes come first, so a profile can replace any common route below.
  if (profile.routes) profile.routes(app, ctx);

  // ---------- products ----------
  app.get('/api/products', async (req, res) => {
    let products = await loadProducts();
    if (typeof req.query.q === 'string') {
      const filter = profile.searchFilter || defaultSearch;
      products = products.filter((p) => filter(p, req.query.q));
    }
    res.json(products);
  });

  app.get('/api/products/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const product = id && (await loadProduct(id));
    if (!product) return sendError(res, new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found'));
    res.json(product);
  });

  app.get('/img/products/:file', async (req, res) => {
    const slug = req.params.file.replace(/\.svg$/, '');
    const { rows } = await db.query('SELECT name FROM products WHERE slug = $1', [slug]);
    if (!rows[0]) return res.status(404).end();
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(productSvg(rows[0].name));
  });

  // ---------- cart ----------
  app.get('/api/cart', async (req, res) => res.json(await cartSummary(getCart(req))));

  async function validateCartLine(productId, quantity, cart) {
    if (!isPositiveInt(productId)) throw new HttpError(400, 'VALIDATION_ERROR', 'productId must be a positive whole number', { field: 'productId' });
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > (profile.maxQuantity || 99))
      throw new HttpError(400, 'VALIDATION_ERROR', `quantity must be a whole number from 1 to ${profile.maxQuantity || 99}`, { field: 'quantity' });
    const product = await loadProduct(productId);
    if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.stock < 1) throw new HttpError(409, 'OUT_OF_STOCK', 'This product is out of stock');
    const limit = profile.stockLimit ? profile.stockLimit(product.stock) : product.stock;
    if (quantity > limit) throw new HttpError(409, 'NOT_ENOUGH_STOCK', `Only ${product.stock} left in stock`, { available: product.stock });
    return product;
  }

  app.post('/api/cart', async (req, res) => {
    const productId = req.body?.productId;
    const add = req.body?.quantity === undefined ? 1 : req.body.quantity;
    const existing = getCart(req);
    const current = existing?.items.get(productId) || 0;
    if (!Number.isInteger(add) || add < 1) throw new HttpError(400, 'VALIDATION_ERROR', 'quantity must be a whole number of at least 1', { field: 'quantity' });
    await validateCartLine(productId, current + add, existing);
    const cart = ensureCart(req, res);
    cart.items.set(productId, current + add);
    cart.updatedAt = Date.now();
    if (profile.onCartChange) profile.onCartChange(cart, 'add');
    res.status(200).json(await cartSummary(cart));
  });

  app.patch('/api/cart/items/:productId', async (req, res) => {
    const productId = parseId(req.params.productId);
    const cart = getCart(req);
    if (!cart || !cart.items.has(productId)) throw new HttpError(404, 'NOT_IN_CART', 'This product is not in your cart');
    const quantity = typeof req.body?.quantity === 'string' && /^-?\d+$/.test(req.body.quantity) ? Number(req.body.quantity) : req.body?.quantity;
    await validateCartLine(productId, quantity, cart);
    cart.items.set(productId, quantity);
    cart.updatedAt = Date.now();
    if (profile.onCartChange) profile.onCartChange(cart, 'quantity');
    res.json(await cartSummary(cart));
  });

  app.delete('/api/cart/items/:productId', async (req, res) => {
    const productId = parseId(req.params.productId);
    const cart = getCart(req);
    if (!cart || !cart.items.has(productId)) throw new HttpError(404, 'NOT_IN_CART', 'This product is not in your cart');
    cart.items.delete(productId);
    if (profile.onCartChange) profile.onCartChange(cart, 'remove');
    res.json(await cartSummary(cart));
  });

  app.delete('/api/cart', async (req, res) => {
    dropCart(req, res);
    res.json(await cartSummary(null));
  });

  // ---------- accounts ----------
  async function authenticate(rawEmail, password) {
    const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
    if (!email || typeof password !== 'string' || !password) throw new HttpError(400, 'VALIDATION_ERROR', 'Enter your email and password.');
    const { rows } = await db.query('SELECT id, email, password_hash, display_name, role FROM users WHERE lower(email) = lower($1)', [email]);
    const user = rows[0];
    if (!user || user.password_hash !== hashPassword(user.email, password)) {
      const e = profile.loginError ? profile.loginError(Boolean(user)) : { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' };
      throw new HttpError(401, e.code, e.message);
    }
    return user;
  }

  app.post('/api/login', async (req, res) => {
    const user = await authenticate(req.body?.email, req.body?.password);
    const token = setSession(res, user.id);
    res.json({ token, expiresIn: TOKEN_HOURS * 3600, user: { id: user.id, email: user.email, name: user.display_name, role: user.role } });
  });

  // The login page posts a normal HTML form, so the browser moves to the next page in the same step.
  const safeNext = (next) => (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '');
  app.post('/login', async (req, res) => {
    const next = safeNext(req.body?.next);
    try {
      const user = await authenticate(req.body?.email, req.body?.password);
      setSession(res, user.id);
      res.redirect(303, next || (user.role === 'admin' && profile.features.admin ? '/admin' : '/account'));
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      return renderPage(req, res, 'login', {
        status: e.status,
        title: 'Log in',
        user: null,
        vars: { loginError: e.message, errorHidden: '', email: typeof req.body?.email === 'string' ? req.body.email : '', next, registerHidden: profile.features.register ? '' : 'hidden' },
      });
    }
  });

  app.post('/api/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    dropCart(req, res);
    res.status(204).end();
  });

  app.get('/api/me', requireUserApi, async (req, res) => {
    const u = await currentUser(req);
    res.json({ id: u.id, email: u.email, name: u.display_name, role: u.role });
  });

  app.post('/api/register', async (req, res) => {
    if (!profile.features.register) throw new HttpError(404, 'NOT_FOUND', 'Not found');
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (name.length < 1 || name.length > 60) throw new HttpError(400, 'VALIDATION_ERROR', 'Name must be 1 to 60 characters', { field: 'name' });
    if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid email address', { field: 'email' });
    if (password.length < 8 || password.length > 72) throw new HttpError(400, 'VALIDATION_ERROR', 'Password must be 8 to 72 characters', { field: 'password' });
    const exists = await db.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
    if (exists.rows.length) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, display_name, role) VALUES ($1, $2, $3, 'customer') RETURNING id, email, display_name, role`,
      [email, hashPassword(email, password), name],
    );
    const token = setSession(res, rows[0].id);
    res.status(201).json({ token, user: { id: rows[0].id, email: rows[0].email, name: rows[0].display_name, role: rows[0].role } });
  });

  app.delete('/api/me', requireUserApi, async (req, res) => {
    const u = await currentUser(req);
    if (u.is_sample) throw new HttpError(403, 'SAMPLE_ACCOUNT', 'The sample accounts cannot be deleted');
    await db.query('DELETE FROM users WHERE id = $1', [u.id]);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.status(204).end();
  });

  app.get('/api/account/orders', requireUserApi, async (req, res) => {
    const u = await currentUser(req);
    const { rows } = await db.query(
      `SELECT id, customer_id, customer_email, status, total_amount, created_at, shipped_at
         FROM orders WHERE lower(customer_email) = lower($1) ORDER BY id DESC`,
      [u.email],
    );
    res.json({ orders: rows.map((r) => orderJson(r)), count: rows.length });
  });

  // ---------- orders service ----------
  app.post('/api/checkout', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'VALIDATION_ERROR', 'Enter a valid email address', { field: 'email' });
    const cart = getCart(req);
    const summary = await cartSummary(cart);
    if (!summary.items.length) throw new HttpError(400, 'CART_EMPTY', 'Your cart is empty');
    const { rows } = await db.query('SELECT id FROM customers WHERE email = $1', [email]);
    const order = await createOrder({ customerId: rows[0]?.id ?? null, email, lines: summary.items });
    dropCart(req, res);
    res.status(201).location(`/api/orders/${order.id}`).json(createdJson(order));
  });

  app.post('/api/orders', async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'VALIDATION_ERROR', 'The body must be a JSON object');
    if (!isPositiveInt(body.customerId)) throw new HttpError(400, 'VALIDATION_ERROR', 'customerId must be a positive whole number', { field: 'customerId' });
    if (!Array.isArray(body.items) || body.items.length === 0) throw new HttpError(400, 'VALIDATION_ERROR', 'items must be a non-empty array', { field: 'items' });
    body.items.forEach((item, i) => {
      if (!item || typeof item !== 'object') throw new HttpError(400, 'VALIDATION_ERROR', `items[${i}] must be an object`, { field: `items[${i}]` });
      if (!isPositiveInt(item.productId)) throw new HttpError(400, 'VALIDATION_ERROR', `items[${i}].productId must be a positive whole number`, { field: `items[${i}].productId` });
      const minQuantity = profile.minOrderQuantity ?? 1;
      if (!Number.isInteger(item.quantity) || item.quantity < minQuantity || item.quantity > 1000)
        throw new HttpError(400, 'VALIDATION_ERROR', `items[${i}].quantity must be a whole number from 1 to 1000`, { field: `items[${i}].quantity` });
    });
    const customer = await db.query('SELECT id, email FROM customers WHERE id = $1', [body.customerId]);
    if (!customer.rows[0]) throw new HttpError(422, 'UNKNOWN_CUSTOMER', `Customer ${body.customerId} does not exist`, { field: 'customerId' });
    const lines = [];
    for (const [i, item] of body.items.entries()) {
      const product = await loadProduct(item.productId);
      if (!product) throw new HttpError(422, 'UNKNOWN_PRODUCT', `Product ${item.productId} does not exist`, { field: `items[${i}].productId` });
      lines.push({ productId: product.id, price: product.price, quantity: item.quantity });
    }
    const order = await createOrder({ customerId: customer.rows[0].id, email: customer.rows[0].email, lines });
    res.status(201).location(`/api/orders/${order.id}`).json(createdJson(order));
  });

  app.get('/api/orders', async (req, res) => {
    const where = [];
    const params = [];
    if (req.query.customerId !== undefined) {
      const id = parseId(req.query.customerId);
      if (!id) throw new HttpError(400, 'VALIDATION_ERROR', 'customerId must be a positive whole number', { field: 'customerId' });
      params.push(id);
      where.push(`customer_id = $${params.length}`);
    }
    if (typeof req.query.email === 'string') {
      params.push(req.query.email);
      where.push(`customer_email = $${params.length}`);
    }
    if (typeof req.query.status === 'string') {
      if (!ORDER_STATUSES.includes(req.query.status)) throw new HttpError(400, 'VALIDATION_ERROR', `status must be one of ${ORDER_STATUSES.join(', ')}`, { field: 'status' });
      params.push(req.query.status);
      where.push(`status = $${params.length}`);
    }
    const limit = req.query.limit === undefined ? 50 : parseId(req.query.limit);
    if (!limit || limit > 200) throw new HttpError(400, 'VALIDATION_ERROR', 'limit must be a whole number from 1 to 200', { field: 'limit' });
    params.push(limit);
    const { rows } = await db.query(
      `SELECT id, customer_id, customer_email, status, total_amount, created_at, shipped_at FROM orders
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id LIMIT $${params.length}`,
      params,
    );
    res.json({ orders: rows.map((r) => orderJson(r)), count: rows.length });
  });

  app.get('/api/orders/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(400, 'VALIDATION_ERROR', 'The order id must be a positive whole number', { field: 'id' });
    const order = await readOrder(id);
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', `Order ${id} does not exist`);
    res.json(order);
  });

  app.delete('/api/orders/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(400, 'VALIDATION_ERROR', 'The order id must be a positive whole number', { field: 'id' });
    const order = await readOrder(id);
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', `Order ${id} does not exist`);
    if (id < FIRST_NEW_ORDER_ID) throw new HttpError(403, 'SAMPLE_ORDER', 'Sample orders cannot be deleted');
    await db.tx(async (q) => {
      await q('DELETE FROM order_items WHERE order_id = $1', [id]);
      await q('DELETE FROM orders WHERE id = $1', [id]);
    });
    res.status(204).end();
  });

  // ---------- admin API ----------
  app.get('/api/admin/orders', requireAdminApi, async (req, res) => {
    const params = [];
    let where = '';
    if (typeof req.query.email === 'string' && req.query.email) {
      params.push(`%${req.query.email.toLowerCase()}%`);
      where = 'WHERE lower(customer_email) LIKE $1';
    }
    const { rows } = await db.query(
      `SELECT id, customer_id, customer_email, status, total_amount, created_at, shipped_at FROM orders ${where} ORDER BY id DESC LIMIT 200`,
      params,
    );
    res.json({ orders: rows.map((r) => orderJson(r)), count: rows.length });
  });

  app.patch('/api/admin/orders/:id', requireAdminApi, async (req, res) => {
    const id = parseId(req.params.id);
    const status = req.body?.status;
    if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'VALIDATION_ERROR', `status must be one of ${ORDER_STATUSES.join(', ')}`, { field: 'status' });
    const order = id && (await readOrder(id));
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', `Order ${req.params.id} does not exist`);
    if (id < FIRST_NEW_ORDER_ID) throw new HttpError(403, 'SAMPLE_ORDER', 'Sample orders are read-only');
    await db.query(
      `UPDATE orders SET status = $2, shipped_at = CASE WHEN $2 = 'shipped' THEN COALESCE(shipped_at, now()) ELSE NULL END WHERE id = $1`,
      [id, status],
    );
    res.json(await readOrder(id));
  });

  app.get('/api/admin/customers', requireAdminApi, async (req, res) => {
    const { rows } = await db.query('SELECT id, full_name, email, city FROM customers ORDER BY id');
    res.json({ customers: rows.map((r) => ({ id: r.id, fullName: r.full_name, email: r.email, city: r.city })), count: rows.length });
  });

  app.get('/api/admin/products', requireAdminApi, async (req, res) => res.json(await loadProducts()));

  // ---------- pages ----------
  app.get('/', page('home'));
  app.get('/products', page('products', 'Products'));
  app.get('/search', async (req, res) => renderPage(req, res, 'search', { title: 'Search results' }));
  app.get('/products/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const product = id && (await loadProduct(id));
    if (!product) return renderPage(req, res, 'notfound', { status: 404, title: 'Page not found' });
    return renderPage(req, res, 'product', { title: product.name });
  });
  app.get('/login', async (req, res) =>
    renderPage(req, res, 'login', { title: 'Log in', vars: { errorHidden: 'hidden', next: safeNext(req.query.next), registerHidden: profile.features.register ? '' : 'hidden' } }),
  );
  if (profile.features.register) app.get('/register', page('register', 'Create an account'));
  app.get('/account', page('account', 'My account', 'user'));
  app.get('/cart', page('cart', 'Your cart'));
  app.get('/checkout', page('checkout', 'Checkout'));
  app.get('/order-confirmation', page('confirmation', 'Order confirmed'));
  if (profile.features.admin) {
    app.get('/admin', page('admin', 'Admin dashboard', 'admin'));
    app.get('/admin/orders', page('admin-orders', 'Orders', 'admin'));
    app.get('/admin/products', page('admin-products', 'Products and stock', 'admin'));
    app.get('/admin/customers', page('admin-customers', 'Customers', 'admin'));
  }
  if (profile.lateRoutes) profile.lateRoutes(app, ctx);

  // Static files (/js, /css). Profile folders first, so a profile can replace a shared file.
  app.use('/pages', (req, res) => res.status(404).end());
  for (const dir of dirs) app.use(express.static(dir, { index: false, fallthrough: true }));

  // ---------- not found and errors ----------
  app.use('/api', (req, res) => sendError(res, new HttpError(404, 'NOT_FOUND', `No endpoint ${req.method} ${req.originalUrl}`)));
  app.use(async (req, res) => {
    if (req.method !== 'GET') return sendError(res, new HttpError(404, 'NOT_FOUND', 'Not found'));
    return renderPage(req, res, 'notfound', { status: 404, title: 'Page not found' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return sendError(res, err);
    if (err.type === 'entity.parse.failed') return sendError(res, new HttpError(400, 'INVALID_JSON', 'The request body is not valid JSON'));
    if (err.type === 'entity.too.large') return sendError(res, new HttpError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large'));
    console.error(err);
    sendError(res, new HttpError(500, 'SERVER_ERROR', 'Something went wrong on the server'));
  });

  app.locals.ctx = ctx;
  return app;
}

export function defaultSearch(product, q) {
  const term = q.trim().toLowerCase();
  return term === '' ? true : product.name.toLowerCase().includes(term);
}

export function productJson(r) {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    price: Number(r.price),
    stock: r.stock,
    inStock: r.stock > 0,
    category: r.category,
    description: r.description,
    image: `/img/products/${r.slug}.svg`,
  };
}

export function orderJson(r, items) {
  const out = {
    id: r.id,
    customerId: r.customer_id,
    customerEmail: r.customer_email,
    status: r.status,
    total: Number(r.total_amount),
    createdAt: new Date(r.created_at).toISOString(),
  };
  if (r.shipped_at) out.shippedAt = new Date(r.shipped_at).toISOString();
  if (items)
    out.items = items.map((i) => ({ productId: i.product_id, productName: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) }));
  return out;
}

function createdJson(order) {
  return { id: order.id, customerId: order.customerId, status: order.status, total: order.total, createdAt: order.createdAt };
}

function productSvg(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="hsl(${h},45%,88%)"/><text x="160" y="118" font-family="Arial, sans-serif" font-size="56" text-anchor="middle" fill="hsl(${h},45%,30%)">${esc(initials)}</text></svg>`;
}
