# Test defects

Four defects were reproduced against the sample database. Reports: `defects/DEFECT-01.md` to `defects/DEFECT-04.md`.
Status is open: no application or schema file was changed.

| Report | Rules | Severity | Evidence in the sample data | Detection |
|---|---|---|---|---|
| DEFECT-01 | BR1 | High | order_item 18 has `order_id = 140`; order 140 does not exist | `BR1` query and test; proof view `v_br1_orphan_item` |
| DEFECT-02 | BR2, BR4 | High | order 109 has no items; order 106 stores 1350.00 against items totalling 1200.00; order_item 11 has quantity 0 | `BR2_NO_ITEMS`, `BR2_TOTAL`, `BR4_QUANTITY` queries and tests; `contract-faults.spec.ts` |
| DEFECT-03 | BR3 | Medium | customers 4 and 7 both use `youssef.adel@example.com` with different letter case | `BR3` query and test; proof view `v_br3_email` |
| DEFECT-04 | BR5, BR6 | Medium | order 105 is shipped without `shipped_at`; order 111 is pending with `shipped_at`; order 103 ships before creation | `BR5` and `BR6` queries and tests; proof views `v_br5_shipping`, `v_br6_timeline` |

`BR4_PRICE_STOCK` found no violation in the sample data; the proof schema plants one to show that the query detects it.
The seven zero-row integrity tests that fail on these findings are listed in `README.md` under expected failures.
