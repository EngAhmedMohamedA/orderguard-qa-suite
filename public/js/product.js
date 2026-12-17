import { api, money, addToCart, statusArea } from './common.js';

const id = window.location.pathname.split('/').pop();
const status = statusArea();
const loading = document.getElementById('loading');
try {
  const p = await api(`/api/products/${id}`);
  loading.hidden = true;
  document.getElementById('product-name').textContent = p.name;
  const img = document.getElementById('product-image');
  img.src = p.image;
  img.alt = p.name;
  document.getElementById('product-price').textContent = money(p.price);
  const stock = document.getElementById('stock-status');
  stock.textContent = p.inStock ? 'In stock' : 'Out of stock';
  stock.className = p.inStock ? 'stock-in' : 'stock-out';
  document.getElementById('product-description').textContent = p.description;
  const button = document.getElementById('add-to-cart');
  button.disabled = !p.inStock;
  button.addEventListener('click', async () => {
    try {
      await addToCart(p.id, button);
      status(`${p.name} was added to your cart.`, false);
    } catch (e) {
      status(e.message, true);
    }
  });
  document.getElementById('product').hidden = false;
} catch {
  loading.hidden = true;
  status('We could not load this product. Please try again.', true);
}
