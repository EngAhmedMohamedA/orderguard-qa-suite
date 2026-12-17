import { test, expect } from '../../fixtures';
import { buildOrder } from '../../helpers/order-data';
import {
  CreateOrderResponseSchema,
  ErrorResponseSchema,
  HealthSchema,
  OrderListSchema,
  OrderSchema,
} from '../../schemas/order.schema';

const JSON_TYPE = /application\/json/;

test.describe('orders API contract', () => {
  test('POST /api/orders: status, content type, schema and values', async ({ api, orderCleanup }) => {
    const response = await api.createOrder(buildOrder().withCustomer(1).addItem(4, 1).build());

    expect(response.status).toBe(201);
    expect(response.contentType).toMatch(JSON_TYPE);
    const created = CreateOrderResponseSchema.parse(response.body);
    orderCleanup.track(created.id);
    expect(response.headers['location']).toBe(`/api/orders/${created.id}`);
    expect(created).toMatchObject({ customerId: 1, status: 'pending', total: 1200 });
    expect(Number.isNaN(Date.parse(created.createdAt))).toBe(false);
  });

  test('GET /api/orders/:id: status, content type, schema and values', async ({ api }) => {
    const response = await api.getOrder(101);

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(JSON_TYPE);
    const order = OrderSchema.parse(response.body);
    expect(order).toMatchObject({
      id: 101,
      customerId: 1,
      customerEmail: 'mona.ibrahim@example.com',
      status: 'paid',
      total: 300,
    });
    expect(order.items).toEqual([
      { productId: 5, productName: 'AMIT Coffee Mug', quantity: 2, unitPrice: 150 },
    ]);
  });

  test('GET /api/orders: status, content type, schema and returned values', async ({ api }) => {
    const response = await api.listOrders({ limit: 2 });

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(JSON_TYPE);
    const list = OrderListSchema.parse(response.body);
    expect(list.count).toBe(2);
    expect(list.orders).toHaveLength(2);
    expect(new Set(list.orders.map((order) => order.id)).size).toBe(2);
    expect(list.orders.every((order) => order.id >= 100)).toBe(true);
  });

  test('400 error body: status, content type, schema and documented code', async ({ api }) => {
    const response = await api.createOrder(buildOrder().withCustomer(1).addItem(1, 1001).build());

    expect(response.status).toBe(400);
    expect(response.contentType).toMatch(JSON_TYPE);
    const error = ErrorResponseSchema.parse(response.body);
    expect(error).toMatchObject({ error: 'VALIDATION_ERROR', field: 'items[0].quantity' });
    expect(error.message.length).toBeGreaterThan(0);
  });

  test('422 error body: status, content type, schema and documented code', async ({ api }) => {
    const response = await api.createOrder(buildOrder().withCustomer(9999).addItem(1, 1).build());

    expect(response.status).toBe(422);
    expect(response.contentType).toMatch(JSON_TYPE);
    expect(ErrorResponseSchema.parse(response.body)).toMatchObject({
      error: 'UNKNOWN_CUSTOMER',
      field: 'customerId',
    });
  });

  test('GET /health: status, content type and schema', async ({ api }) => {
    const response = await api.health();

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(JSON_TYPE);
    expect(HealthSchema.parse(response.body).status).toBe('ok');
  });
});
