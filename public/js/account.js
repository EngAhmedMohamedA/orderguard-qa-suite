import { api, money, el, statusArea } from './common.js';

const user = window.SHOP.user;
document.getElementById('welcome-heading').textContent = `Welcome, ${user.name}`;
document.getElementById('account-email').textContent = user.email;
document.getElementById('account-role').textContent = user.role === 'admin' ? 'Administrator' : 'Customer';
document.getElementById('account-logout').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
  window.location.assign('/');
});

const status = statusArea();
try {
  const { orders } = await api('/api/account/orders');
  if (!orders.length) {
    document.getElementById('no-orders').hidden = false;
  } else {
    const table = document.getElementById('orders-table');
    table.tBodies[0].replaceChildren(
      ...orders.map((o) =>
        el('tr', { 'data-testid': 'account-order' },
          el('td', { text: `#${o.id}` }),
          el('td', { text: o.createdAt.slice(0, 10) }),
          el('td', { text: o.status }),
          el('td', { class: 'num', text: money(o.total) }),
        ),
      ),
    );
    table.hidden = false;
  }
} catch {
  status('We could not load your orders.', true);
}
