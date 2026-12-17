import { test, expect } from '../../fixtures';
import { buildOrder } from '../../helpers/order-data';
import { CreateOrderResponseSchema, HealthSchema, OrderListSchema, OrderSchema, ProductSchema } from '../../schemas/order.schema';

test.describe('orders API: documented happy paths', () => {
  test('creates a one-line order and returns 201 with a Location header', async ({ api, orderCleanup }) => {
    const body = buildOrder().withCustomer(1).addItem(2, 3).build();
    const response = await api.createOrder(body);

    expect(response.status).toBe(201);
    expect(response.contentType).toContain('application/json');
    const created = CreateOrderResponseSchema.parse(response.body);
    orderCleanup.track(created.id);
    expect(response.headers['location']).toBe(`/api/orders/${created.id}`);
    expect(created.customerId).toBe(1);
    expect(created.status).toBe('pending');
    expect(created.total).toBe(1950);
  });

  test('sums two lines when storing the order total', async ({ api, orderCleanup }) => {
    const response = await api.createOrder(buildOrder().withCustomer(2).addItem(1, 2).addItem(5, 1).build());

    expect(response.status).toBe(201);
    const created = CreateOrderResponseSchema.parse(response.body);
    orderCleanup.track(created.id);
    expect(created.total).toBe(1050);
  });

  test('reads a newly created order back with its items', async ({ api, orderCleanup }) => {
    const created = CreateOrderResponseSchema.parse(
      (await api.createOrder(buildOrder().withCustomer(3).addItem(9, 2).build())).body,
    );
    orderCleanup.track(created.id);

    const response = await api.getOrder(created.id);
    expect(response.status).toBe(200);
    const order = OrderSchema.parse(response.body);
    expect(order.id).toBe(created.id);
    expect(order.customerId).toBe(3);
    expect(order.customerEmail).toBe('hana.lotfy@example.com');
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({ productId: 9, quantity: 2, unitPrice: 60, productName: 'A5 Notebook' });
    expect(order.total).toBe(120);
  });

  test('lists orders filtered by customerId', async ({ api, orderCleanup }) => {
    const created = CreateOrderResponseSchema.parse(
      (await api.createOrder(buildOrder().withCustomer(10).addItem(6, 1).build())).body,
    );
    orderCleanup.track(created.id);

    const response = await api.listOrders({ customerId: 10 });
    expect(response.status).toBe(200);
    const list = OrderListSchema.parse(response.body);
    expect(list.count).toBe(list.orders.length);
    expect(list.orders.map((order) => order.id)).toContain(created.id);
  });

  test('lists orders filtered by customer email', async ({ api, orderCleanup }) => {
    const created = CreateOrderResponseSchema.parse(
      (await api.createOrder(buildOrder().withCustomer(5).addItem(5, 1).build())).body,
    );
    orderCleanup.track(created.id);

    const response = await api.listOrders({ email: 'laila.samir@example.com' });
    expect(response.status).toBe(200);
    const list = OrderListSchema.parse(response.body);
    expect(list.orders.map((order) => order.id)).toContain(created.id);
    expect(list.orders.every((order) => order.customerEmail === 'laila.samir@example.com')).toBe(true);
  });

  test('lists orders filtered by status', async ({ api, orderCleanup }) => {
    const created = CreateOrderResponseSchema.parse(
      (await api.createOrder(buildOrder().withCustomer(8).addItem(7, 1).build())).body,
    );
    orderCleanup.track(created.id);

    const response = await api.listOrders({ status: 'pending', limit: 200 });
    expect(response.status).toBe(200);
    const list = OrderListSchema.parse(response.body);
    expect(list.orders.map((order) => order.id)).toContain(created.id);
    expect(list.orders.every((order) => order.status === 'pending')).toBe(true);
  });

  test('limits the number of orders returned', async ({ api }) => {
    const response = await api.listOrders({ limit: 1 });
    expect(response.status).toBe(200);
    const list = OrderListSchema.parse(response.body);
    expect(list.count).toBe(1);
    expect(list.orders).toHaveLength(1);
  });

  test('reports a healthy shop', async ({ api }) => {
    const response = await api.health();
    expect(response.status).toBe(200);
    expect(HealthSchema.parse(response.body)).toMatchObject({ status: 'ok', app: 'eshop', build: '3.0.0' });
  });

  test('returns the seeded product catalogue', async ({ api }) => {
    const response = await api.listProducts();
    expect(response.status).toBe(200);
    const products = ProductSchema.array().parse(response.body);
    expect(products).toHaveLength(10);
    expect(products.find((product) => product.id === 1)).toMatchObject({ name: 'Wireless Mouse', price: 450 });
  });

  test('seeded order fixture creates data before the test and removes it afterwards', async ({ api, seededOrder }) => {
    expect(seededOrder.status).toBe('pending');
    const response = await api.getOrder(seededOrder.id);
    expect(response.status).toBe(200);
    const order = OrderSchema.parse(response.body);
    expect(order.id).toBe(seededOrder.id);
    expect(order.total).toBe(60);
  });

  test('deletes an order created by the test', async ({ api, orderCleanup }) => {
    const created = CreateOrderResponseSchema.parse(
      (await api.createOrder(buildOrder().withCustomer(6).addItem(9, 1).build())).body,
    );
    orderCleanup.track(created.id);

    const deleted = await api.deleteOrder(created.id);
    expect(deleted.status).toBe(204);
    expect(deleted.text).toBe('');
    orderCleanup.forget(created.id);

    const after = await api.getOrder(created.id);
    expect(after.status).toBe(404);
  });
});
