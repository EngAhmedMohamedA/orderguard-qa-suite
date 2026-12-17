import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '../../fixtures';

const proofFile = path.resolve(process.cwd(), 'sql', 'check_proof.sql');

const rules = [
  { ruleId: 'BR1', view: 'v_br1_orphan_item' },
  { ruleId: 'BR2_NO_ITEMS', view: 'v_br2_no_items' },
  { ruleId: 'BR2_TOTAL', view: 'v_br2_total' },
  { ruleId: 'BR3', view: 'v_br3_email' },
  { ruleId: 'BR4_QUANTITY', view: 'v_br4_quantity' },
  { ruleId: 'BR4_PRICE_STOCK', view: 'v_br4_price_stock' },
  { ruleId: 'BR5', view: 'v_br5_shipping' },
  { ruleId: 'BR6', view: 'v_br6_timeline' },
] as const;

test.describe('integrity query proof schema', () => {
  // The schema is shared mutable state; keep these tests in one worker so beforeAll/afterAll cannot race.
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ dbPool }) => {
    await dbPool.query(await readFile(proofFile, 'utf8'));
  });

  test.afterAll(async ({ dbPool }) => {
    await dbPool.query('DROP SCHEMA IF EXISTS orderguard_proof CASCADE');
  });

  for (const rule of rules) {
    test(`${rule.ruleId}: planted faults and clean copy have the expected row counts`, async ({ dbPool }) => {
      const expectedResult = await dbPool.query(
        'SELECT faulty_count, clean_count FROM orderguard_proof.expected_counts WHERE rule_id = $1',
        [rule.ruleId],
      );
      expect(expectedResult.rows).toHaveLength(1);

      const faulty = await dbPool.query(`SELECT count(*)::int AS n FROM orderguard_proof.${rule.view}`);
      const clean = await dbPool.query(`SELECT count(*)::int AS n FROM orderguard_proof.${rule.view}_clean`);

      expect(faulty.rows[0].n, `${rule.ruleId} faulty view count`).toBe(expectedResult.rows[0].faulty_count);
      expect(faulty.rows[0].n, `${rule.ruleId} must plant at least one violation`).toBeGreaterThan(0);
      expect(clean.rows[0].n, `${rule.ruleId} clean view count`).toBe(expectedResult.rows[0].clean_count);
    });
  }

  test('proof script leaves public customer rows untouched', async ({ dbPool }) => {
    const result = await dbPool.query('SELECT count(*)::int AS n FROM public.customers');
    expect(result.rows[0].n).toBe(10);
  });
});
