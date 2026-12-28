// Calculations behind the dashboard, kept free of page code so that Node can test them.
(function (root) {
  "use strict";

  const BANDS = [
    ["No discount", 0], ["10–15%", 15], ["20%", 20], ["30–32%", 32],
    ["40–45%", 45], ["50%", 50], ["60–80%", 80],
  ];

  /** Turn the compact columns in data.js into one object per order line. */
  function readRows(data) {
    const { columns: c, lookups } = data;
    return c.sales.map((sales, i) => {
      const state = lookups.state[c.state[i]];
      const sub = lookups.sub_category[c.sub_category[i]];
      const discount = c.discount[i];
      return {
        month: c.month[i],
        year: data.first_year + Math.floor(c.month[i] / 12),
        order: c.order[i],
        state,
        region: data.region_of_state[state],
        segment: lookups.segment[c.segment[i]],
        sub,
        category: data.category_of_sub[sub],
        discount: discount / 100,
        band: BANDS.find((b) => discount <= b[1])[0],
        sales: sales / 100,
        profit: c.profit[i] / 100,
      };
    });
  }

  /** Keep the rows that match every filter. `skip` names filters to ignore. */
  function applyFilters(rows, filters, skip = []) {
    const active = Object.entries(filters).filter(([k, v]) => v !== "" && !skip.includes(k));
    return rows.filter((r) => active.every(([k, v]) => String(r[k]) === String(v)));
  }

  function totals(rows) {
    let sales = 0, profit = 0, losses = 0;
    const orders = new Set();
    for (const r of rows) {
      sales += r.sales;
      profit += r.profit;
      if (r.profit < 0) losses += 1;
      orders.add(r.order);
    }
    return {
      lines: rows.length,
      orders: orders.size,
      sales,
      profit,
      margin: sales ? profit / sales : 0,
      perOrder: orders.size ? sales / orders.size : 0,
      lossShare: rows.length ? losses / rows.length : 0,
    };
  }

  function groupTotals(rows, key) {
    const groups = new Map();
    for (const r of rows) {
      if (!groups.has(r[key])) groups.set(r[key], []);
      groups.get(r[key]).push(r);
    }
    return new Map([...groups].map(([name, members]) => [name, totals(members)]));
  }

  /**
   * Profit if no discount had gone above `cap`. Costs stay as recorded, and `lost` is
   * the share of the affected sales that customers would not have made.
   */
  function capDiscounts(rows, cap, lost) {
    let recorded = 0, unaffected = 0, repriced = 0, lines = 0;
    for (const r of rows) {
      recorded += r.profit;
      if (r.discount > cap + 1e-9) {
        const listValue = r.sales / (1 - r.discount);
        const cost = r.sales - r.profit;
        repriced += listValue * (1 - cap) - cost;
        lines += 1;
      } else {
        unaffected += r.profit;
      }
    }
    return { lines, recorded, profit: unaffected + repriced * (1 - lost) };
  }

  const api = { BANDS: BANDS.map((b) => b[0]), readRows, applyFilters, totals, groupTotals, capDiscounts };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Calc = api;
})(globalThis);
