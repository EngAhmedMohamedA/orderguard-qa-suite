import { api, money, el, statusArea } from './common.js';

const status = statusArea();
const tbody = document.querySelector('#orders-table tbody');
const form = document.getElementById('filter-form');

async function load() {
  const email = form.email.value.trim();
  const { orders } = await api(`/api/admin/orders${email ? `?email=${encodeURIComponent(email)}` : ''}`);
  tbody.replaceChildren(
    ...orders.map((o) => {
      const actions = el('td', { class: 'actions' });
      for (const [next, label] of [['paid', 'Mark as paid'], ['shipped', 'Mark as shipped'], ['cancelled', 'Cancel order']]) {
        if (o.status === next) continue;
        const b = el('button', { type: 'button', class: 'secondary', text: label, 'aria-label': `${label} #${o.id}` });
        b.addEventListener('click', async () => {
          try {
            await api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { status: next } });
            status(`Order #${o.id} is now ${next}.`, false);
            await load();
          } catch (e) {
            status(e.message, true);
          }
        });
        actions.append(b);
      }
      return el('tr', { 'data-testid': 'admin-order' },
        el('td', { text: `#${o.id}` }),
        el('td', { text: o.customerEmail }),
        el('td', { 'data-testid': 'admin-order-status', text: o.status }),
        el('td', { class: 'num', text: money(o.total) }),
        actions,
      );
    }),
  );
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  load().catch((e) => status(e.message, true));
});
form.email.value = new URLSearchParams(window.location.search).get('email') ?? '';
load().catch((e) => status(e.message, true));
