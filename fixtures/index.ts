import { test as base, expect } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { Pool } from 'pg';
import { OrdersClient } from '../api/orders-client';
import { dbConfig } from '../helpers/db';
import { buildOrder } from '../helpers/order-data';
import { CreateOrderResponseSchema, type CreateOrderResponse } from '../schemas/order.schema';

/** Tracks orders made by a test and removes them, then checks the rows are gone. */
export class OrderCleanup {
  private ids: number[] = [];

  constructor(
    private readonly request: APIRequestContext,
    private readonly pool: Pool,
  ) {}

  track(id: number): void {
    if (!this.ids.includes(id)) this.ids.push(id);
  }

  forget(id: number): void {
    this.ids = this.ids.filter((tracked) => tracked !== id);
  }

  get tracked(): readonly number[] {
    return this.ids;
  }

  async cleanupNow(): Promise<void> {
    for (const id of [...this.ids]) {
      const response = await this.request.delete(`/api/orders/${id}`);
      if (response.status() !== 204) {
        throw new Error(`Cleanup of order ${id} returned ${response.status()} instead of 204`);
      }
      const orders = await this.pool.query('SELECT id FROM public.orders WHERE id = $1', [id]);
      if (orders.rowCount !== 0) throw new Error(`Cleanup left order ${id} in public.orders`);
      const items = await this.pool.query('SELECT id FROM public.order_items WHERE order_id = $1', [id]);
      if (items.rowCount !== 0) throw new Error(`Cleanup left order_item rows for order ${id}`);
      this.forget(id);
    }
  }
}

type WorkerFixtures = {
  dbPool: Pool;
};

type TestFixtures = {
  api: OrdersClient;
  pageApi: OrdersClient;
  orderCleanup: OrderCleanup;
  /** One order created through the API before the test and removed after use(), pass or fail. */
  seededOrder: CreateOrderResponse;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  dbPool: [
    async ({}, use) => {
      const config = dbConfig();
      const pool = new Pool({
        host: config.host,
        port: config.port,
        user: config.user,
        password: config.password,
        database: config.database,
        max: 5,
      });
      pool.on('error', (error) => console.error(`Pool connection error: ${error.message}`));
      try {
        await pool.query('SELECT 1');
        await use(pool);
      } finally {
        await pool.end();
      }
    },
    { scope: 'worker' },
  ],

  api: async ({ request }, use) => {
    await use(new OrdersClient(request));
  },

  // page.request shares the browser's cookie jar; the plain request fixture does not.
  pageApi: async ({ page }, use) => {
    await use(new OrdersClient(page.request));
  },

  orderCleanup: async ({ request, dbPool }, use) => {
    const cleanup = new OrderCleanup(request, dbPool);
    await use(cleanup);
    await cleanup.cleanupNow();
  },

  seededOrder: async ({ api, orderCleanup }, use) => {
    const response = await api.createOrder(buildOrder().withCustomer(1).addItem(9, 1).build());
    const created = CreateOrderResponseSchema.parse(response.body);
    orderCleanup.track(created.id);
    await use(created);
  },
});

export { expect };
