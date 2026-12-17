import { api, productCard, statusArea } from './common.js';

const params = new URLSearchParams(window.location.search);
const q = params.get('q') ?? '';
const heading = document.getElementById('results-heading');
const list = document.getElementById('product-list');
const loading = document.getElementById('loading');
const none = document.getElementById('no-results');
const status = statusArea();

heading.textContent = `Results for "${q}"`;
heading.hidden = false;
loading.hidden = false;
try {
  const products = await api(`/api/products?q=${encodeURIComponent(q)}`);
  loading.hidden = true;
  if (!Array.isArray(products) || products.length === 0) {
    none.hidden = false;
    list.replaceChildren();
  } else {
    list.replaceChildren(...products.map((p) => productCard(p, status)));
  }
} catch {
  loading.hidden = true;
  status('We could not search the products. Please try again.', true);
}
