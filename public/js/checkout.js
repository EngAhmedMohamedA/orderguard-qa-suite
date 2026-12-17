import { api, money, statusArea } from './common.js';

const status = statusArea();
const form = document.getElementById('checkout-form');
const button = document.getElementById('place-order');
const cart = await api('/api/cart');
if (!cart.items.length) {
  document.getElementById('empty-cart').hidden = false;
} else {
  document.getElementById('checkout-summary').textContent = `${cart.count} item(s), total ${money(cart.total)}.`;
  if (window.SHOP.user) form.email.value = window.SHOP.user.email;
  form.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  try {
    const order = await api('/api/checkout', { method: 'POST', body: { email: form.email.value.trim() } });
    window.location.assign(`/order-confirmation?id=${order.id}`);
  } catch (e) {
    status(e.message, true);
    button.disabled = false;
  }
});
