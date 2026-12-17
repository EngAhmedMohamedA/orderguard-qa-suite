// Shopping carts live in memory, one per browser. The `cart` cookie is created when the first item is
// added, so a saved sign-in state (cookies) never shares a cart between parallel tests.
import crypto from 'node:crypto';

export class CartStore {
  constructor() {
    this.carts = new Map();
  }
  create() {
    const id = crypto.randomUUID();
    const cart = { id, items: new Map(), coupon: null, updatedAt: Date.now() };
    this.carts.set(id, cart);
    this.prune();
    return cart;
  }
  get(id) {
    return id ? this.carts.get(id) || null : null;
  }
  delete(id) {
    this.carts.delete(id);
  }
  clear() {
    this.carts.clear();
  }
  prune(maxAgeMs = 24 * 3600 * 1000) {
    if (this.carts.size < 5000) return;
    const limit = Date.now() - maxAgeMs;
    for (const [id, cart] of this.carts) if (cart.updatedAt < limit) this.carts.delete(id);
  }
}

export function cartQuantity(cart) {
  if (!cart) return 0;
  let n = 0;
  for (const q of cart.items.values()) n += q;
  return n;
}
