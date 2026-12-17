import { api, money, el } from './common.js';

const products = await api('/api/admin/products');
document.querySelector('#products-table tbody').replaceChildren(
  ...products.map((p) => el('tr', {}, el('td', { text: p.id }), el('td', { text: p.name }), el('td', { class: 'num', text: money(p.price) }), el('td', { class: 'num', text: p.stock }))),
);
