// The AMIT demo e-shop used in Course 3 and Course 4 (practice apps folder, starter pack, ShopGate).
import { money } from '../app.js';

export default function eshopProfile() {
  return {
    name: 'eshop',
    app: 'eshop',
    title: 'AMIT Demo Shop',
    build: process.env.APP_BUILD_NUMBER || '3.0.0',
    currency: { code: 'EGP', prefix: 'EGP ', suffix: '', decimals: 'auto' },
    features: { search: true, login: true, register: true, admin: true, coupons: false, shipping: false, myOrders: false, assistant: false },
    cardTestId: 'product-card',
    schemaFiles: ['schema.sql'],
    seedFiles: ['seed.sql'],
    staticDirs: [],
    footerLinks: [],
    priceCart(lines) {
      const subtotal = money(lines.reduce((s, l) => s + l.lineTotal, 0));
      return { subtotal, total: subtotal };
    },
  };
}
