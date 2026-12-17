import { test, expect } from '../../fixtures';
import { OrderSchema } from '../../schemas/order.schema';

const JSON_TYPE = /application\/json/;

/**
 * These two checks read seeded orders that break the documented response contract.
 * The API still returns 200; the schema rejects the body and names the offending field.
 */
test.describe('response schema against seeded faults', () => {
  test('order 107: quantity 0 is rejected at items[0].quantity (DEFECT-02)', async ({ api }) => {
    const response = await api.getOrder(107);

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(JSON_TYPE);
    const parsed = OrderSchema.safeParse(response.body);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path.join('.') === 'items.0.quantity')).toBe(true);
    }
  });

  test('order 109: no items is rejected at items (DEFECT-02)', async ({ api }) => {
    const response = await api.getOrder(109);

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(JSON_TYPE);
    const parsed = OrderSchema.safeParse(response.body);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path.join('.') === 'items')).toBe(true);
    }
  });
});
