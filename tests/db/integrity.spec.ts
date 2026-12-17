import { test, expect } from '../../fixtures';
import { loadIntegrityChecksSync } from '../../helpers/sql-checks';

const checks = loadIntegrityChecksSync();

test('all eight rule-tagged queries are present', () => {
  expect(checks.map((check) => check.ruleId)).toEqual([
    'BR1',
    'BR2_NO_ITEMS',
    'BR2_TOTAL',
    'BR3',
    'BR4_QUANTITY',
    'BR4_PRICE_STOCK',
    'BR5',
    'BR6',
  ]);
});

for (const check of checks) {
  test(`${check.ruleId}: no violations in public tables`, async ({ dbPool }) => {
    const result = await dbPool.query(check.sql);
    expect(
      result.rows,
      `${check.ruleId} returned ${result.rows.length} violation(s): ${JSON.stringify(result.rows)}`,
    ).toHaveLength(0);
  });
}
