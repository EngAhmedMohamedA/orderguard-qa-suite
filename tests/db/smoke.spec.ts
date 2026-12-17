import { test, expect } from '../../fixtures';

test.describe('database smoke', () => {
  test('worker pool connects and the seeded tables have data', async ({ dbPool }) => {
    const ping = await dbPool.query('SELECT 1 AS ok');
    expect(ping.rows[0].ok).toBe(1);

    for (const [table, minimum] of [
      ['customers', 10],
      ['products', 10],
      ['orders', 14],
      ['order_items', 18],
      ['users', 4],
    ] as const) {
      const result = await dbPool.query(`SELECT count(*)::int AS n FROM public.${table}`);
      expect(result.rows[0].n, `${table} has fewer rows than the seed`).toBeGreaterThanOrEqual(minimum);
    }
  });

  test('reference rows keep their seeded values', async ({ dbPool }) => {
    const product = await dbPool.query('SELECT name, price, stock FROM public.products WHERE id = $1', [1]);
    expect(product.rows[0]).toMatchObject({ name: 'Wireless Mouse', stock: 25 });
    expect(Number(product.rows[0].price)).toBe(450);

    const customer = await dbPool.query('SELECT email, city FROM public.customers WHERE id = $1', [1]);
    expect(customer.rows[0]).toEqual({ email: 'mona.ibrahim@example.com', city: 'Cairo' });

    const order = await dbPool.query('SELECT status, total_amount FROM public.orders WHERE id = $1', [101]);
    expect(order.rows[0].status).toBe('paid');
    expect(Number(order.rows[0].total_amount)).toBe(300);

    const item = await dbPool.query('SELECT quantity, unit_price FROM public.order_items WHERE id = $1', [3]);
    expect(item.rows[0].quantity).toBe(2);
    expect(Number(item.rows[0].unit_price)).toBe(150);
  });
});
