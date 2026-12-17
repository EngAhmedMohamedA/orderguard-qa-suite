import { api, money, el, setCartCount, statusArea } from './common.js';

const status = statusArea();
const table = document.getElementById('cart-table');
const lines = document.getElementById('cart-lines');
const summary = document.getElementById('cart-summary');
const rows = document.getElementById('summary-rows');
const empty = document.getElementById('empty-cart');

function row(label, value, testId, cls) {
  return [el('dt', { text: label }), el('dd', { 'data-testid': testId, class: cls, text: value })];
}

function render(cart) {
  setCartCount(cart.count);
  document.getElementById('loading').hidden = true;
  const hasItems = cart.items.length > 0;
  empty.hidden = hasItems;
  table.hidden = !hasItems;
  summary.hidden = !hasItems;
  lines.replaceChildren(
    ...cart.items.map((item) => {
      const qtyId = `qty-${item.productId}`;
      const input = el('input', { id: qtyId, class: 'qty', type: 'number', min: 1, max: 99, value: item.quantity, inputmode: 'numeric' });
      input.addEventListener('change', () => changeQuantity(item.productId, input.value));
      const remove = el('button', { type: 'button', class: 'secondary', text: 'Remove', 'aria-label': `Remove ${item.name}` });
      remove.addEventListener('click', () => removeLine(item.productId));
      return el('tr', { 'data-testid': 'cart-line' },
        el('td', {}, el('a', { href: `/products/${item.productId}`, text: item.name })),
        el('td', { class: 'num', text: money(item.price) }),
        el('td', {}, el('label', { for: qtyId, class: 'visually-hidden', text: `Quantity for ${item.name}` }), input),
        el('td', { class: 'num', 'data-testid': 'line-total', text: money(item.lineTotal) }),
        el('td', {}, remove),
      );
    }),
  );
  const parts = [row('Subtotal', money(cart.subtotal), 'cart-subtotal')];
  if (cart.discount !== undefined) parts.push(row('Discount', money(cart.discount), 'cart-discount'));
  parts.push(row('Total', money(cart.total), 'cart-total', 'grand'));
  rows.replaceChildren(...parts.flat());
}

async function changeQuantity(productId, value) {
  try {
    render(await api(`/api/cart/items/${productId}`, { method: 'PATCH', body: { quantity: Number(value) } }));
  } catch (e) {
    status(e.message, true);
    render(await api('/api/cart'));
  }
}

async function removeLine(productId) {
  render(await api(`/api/cart/items/${productId}`, { method: 'DELETE' }));
}

document.getElementById('checkout-button').addEventListener('click', () => window.location.assign('/checkout'));

try {
  render(await api('/api/cart'));
} catch {
  status('We could not load your cart. Please try again.', true);
}
