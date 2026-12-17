import type { Pool } from 'pg';
import { test, expect } from '../../fixtures';
import type { ApiResult } from '../../api/orders-client';
import { buildOrder } from '../../helpers/order-data';
import { ErrorResponseSchema } from '../../schemas/order.schema';

// No other test uses this customer, so a count for it cannot be changed by parallel workers.
const SENTINEL_CUSTOMER_ID = 4;

async function customerOrderCount(pool: Pool, customerId: number): Promise<number> {
  const result = await pool.query('SELECT count(*)::int AS n FROM public.orders WHERE customer_id = $1', [customerId]);
  return result.rows[0].n as number;
}

async function sampleOrder(pool: Pool) {
  const result = await pool.query(
    'SELECT id, status, total_amount FROM public.orders WHERE id = $1',
    [101],
  );
  return result.rows[0] ?? null;
}

function errorOf(result: ApiResult) {
  return ErrorResponseSchema.parse(result.body);
}

test.describe('orders API: rejected requests', () => {
  test('rejects customerId 0 with 400 VALIDATION_ERROR and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, 0);
    const response = await api.createOrder(buildOrder().withCustomer(0).addItem(1, 1).build());

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({ error: 'VALIDATION_ERROR', field: 'customerId' });
    expect(await customerOrderCount(dbPool, 0)).toBe(before);
  });

  test('rejects an empty items array with 400 VALIDATION_ERROR and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID);
    const response = await api.createOrder(buildOrder().withCustomer(SENTINEL_CUSTOMER_ID).withItems([]).build());

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({ error: 'VALIDATION_ERROR', field: 'items' });
    expect(await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID)).toBe(before);
  });

  test('rejects quantity 0 with 400 VALIDATION_ERROR and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID);
    const response = await api.createOrder(buildOrder().withCustomer(SENTINEL_CUSTOMER_ID).addItem(2, 0).build());

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({ error: 'VALIDATION_ERROR', field: 'items[0].quantity' });
    expect(await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID)).toBe(before);
  });

  test('rejects an unknown customer with 422 UNKNOWN_CUSTOMER and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, 9999);
    const response = await api.createOrder(buildOrder().withCustomer(9999).addItem(1, 1).build());

    expect(response.status).toBe(422);
    expect(errorOf(response)).toMatchObject({ error: 'UNKNOWN_CUSTOMER', field: 'customerId' });
    expect(await customerOrderCount(dbPool, 9999)).toBe(before);
  });

  test('rejects an unknown product with 422 UNKNOWN_PRODUCT and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID);
    const response = await api.createOrder(buildOrder().withCustomer(SENTINEL_CUSTOMER_ID).addItem(9999, 1).build());

    expect(response.status).toBe(422);
    expect(errorOf(response)).toMatchObject({ error: 'UNKNOWN_PRODUCT', field: 'items[0].productId' });
    expect(await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID)).toBe(before);
  });

  test('rejects malformed JSON with 400 INVALID_JSON and writes nothing', async ({ api, dbPool }) => {
    const before = await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID);
    const response = await api.createOrderRaw('{"customerId":1,"items":[');

    expect(response.status).toBe(400);
    expect(errorOf(response).error).toBe('INVALID_JSON');
    expect(await customerOrderCount(dbPool, SENTINEL_CUSTOMER_ID)).toBe(before);
  });

  test('rejects a non-numeric order id with 400 VALIDATION_ERROR', async ({ api, dbPool }) => {
    const before = await sampleOrder(dbPool);
    const response = await api.getOrder('abc');

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({ error: 'VALIDATION_ERROR', field: 'id' });
    expect(await sampleOrder(dbPool)).toEqual(before);
  });

  test('does not delete a sample order: 403 SAMPLE_ORDER', async ({ api, dbPool }) => {
    const before = await sampleOrder(dbPool);
    const response = await api.deleteOrder(101);

    expect(response.status).toBe(403);
    expect(errorOf(response).error).toBe('SAMPLE_ORDER');
    expect(await sampleOrder(dbPool)).toEqual(before);
    expect((await api.getOrder(101)).status).toBe(200);
  });
});
