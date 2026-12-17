import { api, productCard, statusArea } from './common.js';

const list = document.getElementById('product-list');
const loading = document.getElementById('loading');
const status = statusArea();

try {
  const products = await api('/api/products');
  loading.hidden = true;
  if (!Array.isArray(products) || products.length === 0) {
    status('No products are available right now.', false);
  } else {
    list.replaceChildren(...products.map((p) => productCard(p, status)));
  }
} catch {
  loading.hidden = true;
  status('We could not load the products. Please try again.', true);
}
