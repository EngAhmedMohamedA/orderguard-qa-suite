import { test, expect } from '../../fixtures';
import { OrderSchema } from '../../schemas/order.schema';

test('cart API -> checkout UI -> order API -> database', async ({ page, pageApi, api, dbPool, orderCleanup }) => {
  let orderId = 0;

  await test.step('arrange: build a cart through the API', async () => {
    expect((await pageApi.clearCart()).status).toBe(200);
    const cart = await pageApi.addToCart(1, 2);
    expect(cart.status).toBe(200);
    expect(cart.body).toMatchObject({ count: 2, subtotal: 900, total: 900 });
  });

  await test.step('UI: place the order from the checkout page', async () => {
    await page.goto('/checkout');
    await expect(page.getByTestId('cart-count')).toHaveText('2');
    await expect(page.locator('#checkout-form')).toBeVisible();
    await page.locator('#email').fill('orderguard-layered@example.test');
    await page.locator('#place-order').click();

    await expect(page).toHaveURL(/\/order-confirmation\?id=\d+$/);
    const id = Number(new URL(page.url()).searchParams.get('id'));
    orderId = id;
    if (id) orderCleanup.track(orderId);
    expect(id).toBeGreaterThan(1000);

    await expect(page.getByTestId('order-number')).toHaveText(`#${orderId}`);
    await expect(page.getByTestId('order-total')).toHaveText('EGP 900');
    await expect(page.getByTestId('order-status')).toHaveText('pending');
  });

  await test.step('API: read the order that the UI created', async () => {
    const response = await api.getOrder(orderId);
    expect(response.status).toBe(200);
    const order = OrderSchema.parse(response.body);
    expect(order).toMatchObject({
      id: orderId,
      customerId: null,
      customerEmail: 'orderguard-layered@example.test',
      status: 'pending',
      total: 900,
    });
    expect(order.items).toEqual([
      { productId: 1, productName: 'Wireless Mouse', quantity: 2, unitPrice: 450 },
    ]);
  });

  await test.step('database: check the stored order and item', async () => {
    const order = await dbPool.query(
      'SELECT customer_id, customer_email, status, total_amount FROM public.orders WHERE id = $1',
      [orderId],
    );
    expect(order.rows).toHaveLength(1);
    expect(order.rows[0]).toMatchObject({
      customer_id: null,
      customer_email: 'orderguard-layered@example.test',
      status: 'pending',
    });
    expect(Number(order.rows[0].total_amount)).toBe(900);

    const items = await dbPool.query(
      'SELECT product_id, quantity, unit_price FROM public.order_items WHERE order_id = $1',
      [orderId],
    );
    expect(items.rows).toEqual([{ product_id: 1, quantity: 2, unit_price: '450.00' }]);
  });

  await test.step('cleanup: delete the order and confirm it is gone', async () => {
    await orderCleanup.cleanupNow();
    expect(orderCleanup.tracked).toHaveLength(0);
    expect((await api.getOrder(orderId)).status).toBe(404);
    const rows = await dbPool.query('SELECT id FROM public.orders WHERE id = $1', [orderId]);
    expect(rows.rows).toHaveLength(0);
  });
});
