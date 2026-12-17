import { api, el } from './common.js';

const { customers } = await api('/api/admin/customers');
document.querySelector('#customers-table tbody').replaceChildren(
  ...customers.map((c) => el('tr', {}, el('td', { text: c.id }), el('td', { text: c.fullName }), el('td', { text: c.email }), el('td', { text: c.city ?? '' }))),
);
