// Shared browser code: settings, API calls, money format, cart badge, product cards and log out.
const SHOP = window.SHOP;

export function money(value) {
  const c = SHOP.currency;
  const n = Number(value);
  const text = c.decimals === 'auto' && Number.isInteger(n) ? String(n) : n.toFixed(2);
  return `${c.prefix}${text}${c.suffix}`;
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    const err = new Error((data && data.message) || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function setCartCount(count) {
  const badge = document.querySelector('[data-testid="cart-count"]');
  if (badge) badge.textContent = String(count);
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined) node.append(c);
  return node;
}

export async function addToCart(productId, button) {
  if (button) button.disabled = true;
  try {
    const cart = await api('/api/cart', { method: 'POST', body: { productId, quantity: 1 } });
    setCartCount(cart.count);
    return cart;
  } finally {
    if (button) button.disabled = false;
  }
}

export function productCard(p, onStatus) {
  const testId = SHOP.cardTestId === 'slug' ? `product-${p.slug}` : 'product-card';
  const button = el('button', { type: 'button', disabled: !p.inStock, text: p.inStock ? 'Add to cart' : 'Out of stock' });
  button.addEventListener('click', async () => {
    try {
      await addToCart(p.id, button);
      onStatus?.(`${p.name} was added to your cart.`, false);
    } catch (e) {
      onStatus?.(e.message, true);
    }
  });
  return el(
    'li',
    { class: 'card', 'data-testid': testId },
    el('img', { src: p.image, alt: '', width: 320, height: 200, loading: 'lazy' }),
    el('h3', {}, el('a', { href: `/products/${p.id}`, text: p.name })),
    el('p', { class: 'price', 'data-testid': 'product-card-price', text: money(p.price) }),
    button,
  );
}

export function statusArea() {
  const box = document.getElementById('status');
  return (message, isError) => {
    if (!box) return;
    box.textContent = message;
    box.className = isError ? 'alert' : 'notice';
    box.setAttribute('role', isError ? 'alert' : 'status');
    box.hidden = false;
  };
}

const logout = document.getElementById('logout-button');
if (logout) {
  logout.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    window.location.assign('/');
  });
}
