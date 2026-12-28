// Checks that the dashboard's calculations agree with the Python analysis.
// Run with:  node --test tests/dashboard.test.js
const test = require("node:test");
const assert = require("node:assert/strict");

require("../docs/data.js");
const calc = require("../docs/calc.js");
const metrics = require("../reports/metrics.json");

const rows = calc.readRows(globalThis.SALES_DATA);
const close = (a, b, within = 1) => assert.ok(Math.abs(a - b) <= within, `${a} is not close to ${b}`);

test("totals match", () => {
  const t = calc.totals(rows);
  assert.equal(t.orders, metrics.orders);
  close(t.sales, metrics.sales);
  close(t.profit, metrics.profit);
  close(t.lossShare, metrics.loss_line_share, 1e-9);
});

test("every group matches", () => {
  const tables = { state: "by_state", sub: "by_sub_category", region: "by_region", year: "by_year",
    segment: "by_segment", category: "by_category" };
  for (const [key, name] of Object.entries(tables)) {
    const groups = calc.groupTotals(rows, key);
    assert.equal(groups.size, Object.keys(metrics[name]).length);
    for (const [group, t] of groups) {
      close(t.profit, metrics[name][group].profit);
      assert.equal(t.lines, metrics[name][group].lines);
    }
  }
  const bands = calc.groupTotals(rows, "band");
  Object.values(metrics.by_discount).forEach((m, i) => close(bands.get(calc.BANDS[i]).profit, m.profit));
});

test("the discount cap matches", () => {
  close(calc.capDiscounts(rows, 0.2, 0).profit, metrics.cap_no_sales_lost.total_profit);
  close(calc.capDiscounts(rows, 0.2, 0.5).profit, metrics.cap_half_lost.total_profit);
  close(calc.capDiscounts(rows, 0.2, 1).profit, metrics.cap_all_lost.total_profit);
});

test("filters combine, and one can be skipped", () => {
  const filters = { year: "2017", state: "Texas" };
  assert.ok(calc.applyFilters(rows, filters).every((r) => r.year === 2017 && r.state === "Texas"));
  assert.ok(calc.applyFilters(rows, filters, ["state"]).some((r) => r.state !== "Texas"));
});
