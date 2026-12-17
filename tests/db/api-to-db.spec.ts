import { test, expect } from '../../fixtures';
import { buildOrder } from '../../helpers/order-data';
import { CreateOrderResponseSchema } from '../../schemas/order.schema';

type CreatedOrder = {
  id: number;
  customerId: number | null;
  total: number;
  status: string;
  createdAt: string;
};

test.describe('API to database consistency', () => {
  test('POST /api/orders rows match the response', async ({ api, dbPool, orderCleanup }) => {
    const response = await api.createOrder(buildOrder().withCustomer(1).addItem(5, 2).addItem(6, 3).build());
    expect(response.status).toBe(201);
    const created = CreateOrderResponseSchema.parse(response.body);
    orderCleanup.track(created.id);

    const order = await dbPool.query(
      'SELECT customer_id, customer_email, status, total_amount, created_at FROM public.orders WHERE id = $1',
      [created.id],
    );
    expect(order.rows).toHaveLength(1);
    expect(order.rows[0]).toMatchObject({
      customer_id: 1,
      customer_email: 'mona.ibrahim@example.com',
      status: 'pending',
    });
    expect(Number(order.rows[0].total_amount)).toBe(1350);
    expect(new Date(order.rows[0].created_at).toISOString()).toBe(created.createdAt);

    const items = await dbPool.query(
      'SELECT product_id, quantity, unit_price FROM public.order_items WHERE order_id = $1 ORDER BY id',
      [created.id],
    );
    expect(items.rows).toHaveLength(2);
    expect(items.rows.map((row) => ({ productId: row.product_id, quantity: row.quantity, unitPrice: Number(row.unit_price) }))).toEqual([
      { productId: 5, quantity: 2, unitPrice: 150 },
      { productId: 6, quantity: 3, unitPrice: 350 },
    ]);
  });

  test('POST /api/checkout stores the cart lines and the guest email', async ({ api, dbPool, orderCleanup }) => {
    const cart = await api.addToCart(3, 2);
    expect(cart.status).toBe(200);

    const email = 'orderguard-guest@example.test';
    const response = await api.checkout(email);
    expect(response.status).toBe(201);
    const created = response.body as CreatedOrder;
    orderCleanup.track(created.id);

    const order = await dbPool.query(
      'SELECT customer_id, customer_email, status, total_amount FROM public.orders WHERE id = $1',
      [created.id],
    );
    expect(order.rows).toHaveLength(1);
    expect(order.rows[0]).toMatchObject({ customer_id: null, customer_email: email, status: 'pending' });
    expect(Number(order.rows[0].total_amount)).toBe(1800);

    const items = await dbPool.query(
      'SELECT product_id, quantity, unit_price FROM public.order_items WHERE order_id = $1',
      [created.id],
    );
    expect(items.rows).toEqual([{ product_id: 3, quantity: 2, unit_price: '900.00' }]);
  });
});
