import { api, money, setCartCount, statusArea } from './common.js';

const status = statusArea();
const id = new URLSearchParams(window.location.search).get('id');
setCartCount(0);
try {
  const order = await api(`/api/orders/${encodeURIComponent(id)}`);
  document.getElementById('order-number').textContent = `#${order.id}`;
  document.getElementById('order-total').textContent = money(order.total);
  document.getElementById('order-status').textContent = order.status;
  document.getElementById('order-email').textContent = order.customerEmail;
  document.getElementById('confirmation').hidden = false;
} catch {
  status('We could not find this order.', true);
}
