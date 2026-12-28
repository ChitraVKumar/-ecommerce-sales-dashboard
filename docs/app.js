"use strict";

const { BANDS, readRows, applyFilters, totals, groupTotals, capDiscounts } = globalThis.Calc;
const rows = readRows(SALES_DATA);
const FIRST_YEAR = SALES_DATA.first_year;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const filters = { year: "", region: "", category: "", segment: "", state: "", sub: "" };

// Each state's square: abbreviation, row and column on an 11-wide grid.
const TILES = {
  "Alaska": ["AK", 1, 1], "Maine": ["ME", 1, 11], "Vermont": ["VT", 2, 10], "New Hampshire": ["NH", 2, 11],
  "Washington": ["WA", 3, 1], "Idaho": ["ID", 3, 2], "Montana": ["MT", 3, 3], "North Dakota": ["ND", 3, 4],
  "Minnesota": ["MN", 3, 5], "Illinois": ["IL", 3, 6], "Wisconsin": ["WI", 3, 7], "Michigan": ["MI", 3, 8],
  "New York": ["NY", 3, 9], "Rhode Island": ["RI", 3, 10], "Massachusetts": ["MA", 3, 11],
  "Oregon": ["OR", 4, 1], "Nevada": ["NV", 4, 2], "Wyoming": ["WY", 4, 3], "South Dakota": ["SD", 4, 4],
  "Iowa": ["IA", 4, 5], "Indiana": ["IN", 4, 6], "Ohio": ["OH", 4, 7], "Pennsylvania": ["PA", 4, 8],
  "New Jersey": ["NJ", 4, 9], "Connecticut": ["CT", 4, 10],
  "California": ["CA", 5, 1], "Utah": ["UT", 5, 2], "Colorado": ["CO", 5, 3], "Nebraska": ["NE", 5, 4],
  "Missouri": ["MO", 5, 5], "Kentucky": ["KY", 5, 6], "West Virginia": ["WV", 5, 7], "Virginia": ["VA", 5, 8],
  "Maryland": ["MD", 5, 9], "Delaware": ["DE", 5, 10],
  "Arizona": ["AZ", 6, 2], "New Mexico": ["NM", 6, 3], "Kansas": ["KS", 6, 4], "Arkansas": ["AR", 6, 5],
  "Tennessee": ["TN", 6, 6], "North Carolina": ["NC", 6, 7], "South Carolina": ["SC", 6, 8],
  "District of Columbia": ["DC", 6, 9],
  "Oklahoma": ["OK", 7, 4], "Louisiana": ["LA", 7, 5], "Mississippi": ["MS", 7, 6], "Alabama": ["AL", 7, 7],
  "Georgia": ["GA", 7, 8], "Hawaii": ["HI", 8, 1], "Texas": ["TX", 8, 4], "Florida": ["FL", 8, 9],
};
const MARGIN_STEPS = [
  [-0.2, "Below −20%"], [-0.1, "−20 to −10%"], [0, "−10 to 0%"],
  [0.1, "0 to 10%"], [0.2, "10 to 20%"], [Infinity, "Above 20%"],
];

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function svg(tag, attrs, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------------------------------------------------------------- number formats

const whole = (v) => Math.round(v).toLocaleString("en-US");
const percent = (v) => `${(v * 100).toFixed(1).replace("-", "−")}%`;
function money(v, compact = true) {
  const size = Math.abs(v);
  const sign = Math.round(v) < 0 ? "−" : "";
  if (compact && size >= 999500) return `${sign}$${(size / 1e6).toFixed(2)}M`;
  if (compact && size >= 9999.5) return `${sign}$${Math.round(size / 1e3)}K`;
  return `${sign}$${whole(size)}`;
}

// ---------------------------------------------------------------- tooltip

const tip = $("tip");
function showTip(x, y, title, lines) {
  tip.replaceChildren(el("p", {}, title), ...lines.map(([label, value, key]) =>
    el("div", {}, ...(key ? [el("i", { className: `line ${key}` })] : []), el("b", {}, value), ` ${label}`)));
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - box.width - 8))}px`;
  tip.style.top = `${y + 18 + box.height > innerHeight ? y - box.height - 12 : y + 18}px`;
}
const hideTip = () => { tip.hidden = true; };

function addTip(node, title, lines) {
  node.addEventListener("pointermove", (e) => showTip(e.clientX, e.clientY, title, lines));
  node.addEventListener("pointerleave", hideTip);
  node.addEventListener("focus", () => {
    if (!node.matches(":focus-visible")) return;
    const box = node.getBoundingClientRect();
    showTip(box.left, box.bottom - 12, title, lines);
  });
  node.addEventListener("blur", hideTip);
}
const details = (t) => [
  ["profit", money(t.profit, false)], ["margin", percent(t.margin)],
  ["sales", money(t.sales, false)], ["order lines", whole(t.lines)],
];

// ---------------------------------------------------------------- shared pieces

function table(target, heading, entries) {
  const head = [heading, "Sales", "Profit", "Margin", "Order lines"];
  $(target).replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", {}, ...entries.map(([name, t]) => el("tr", {},
      ...[name, money(t.sales, false), money(t.profit, false), percent(t.margin), whole(t.lines)]
        .map((v) => el("td", {}, v)))))));
}

/** Horizontal bars around a shared zero line. With a filter key, each row is a button. */
function bars(target, entries, key) {
  const focused = document.activeElement?.dataset?.name;
  const values = entries.map(([, t]) => t.profit);
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;
  const zero = (-low / span) * 100;
  $(target).replaceChildren(...entries.map(([name, t]) => {
    const width = (Math.abs(t.profit) / span) * 100;
    const bar = el("i", { className: t.profit < 0 ? "loss" : "" });
    bar.style.left = `${t.profit < 0 ? zero - width : zero}%`;
    bar.style.width = `${width}%`;
    const track = el("span", { className: "track" }, bar);
    track.style.setProperty("--zero", `${zero}%`);
    const row = el(key ? "button" : "div", { className: "row" },
      el("span", {}, name), track, el("span", { className: "value" }, money(t.profit)));
    if (key) {
      row.type = "button";
      row.dataset.name = name;
      row.setAttribute("aria-pressed", filters[key] === name);
      row.addEventListener("click", () => toggle(key, name));
    }
    if (t.lines !== undefined) addTip(row, name, details(t));
    return row;
  }));
  if (key && focused) $(target).querySelector(`[data-name="${CSS.escape(focused)}"]`)?.focus();
}

function toggle(key, value) {
  filters[key] = filters[key] === value ? "" : value;
  hideTip();
  render();
}

// ---------------------------------------------------------------- sections

function renderTiles(now) {
  const t = totals(now);
  // With one year selected, compare it with the year before under the same filters.
  const hasPrevious = filters.year && Number(filters.year) > FIRST_YEAR;
  const before = hasPrevious && totals(applyFilters(rows, { ...filters, year: Number(filters.year) - 1 }));
  const change = (a, b) => (b > 0 ? `${a >= b ? "▲" : "▼"} ${Math.abs((a / b - 1) * 100).toFixed(1)}%` : "");
  const points = (a, b) => `${a >= b ? "▲" : "▼"} ${Math.abs((a - b) * 100).toFixed(1)} points`;
  const list = [
    ["Sales", money(t.sales), change, "sales"], ["Profit", money(t.profit), change, "profit"],
    ["Profit margin", percent(t.margin), points, "margin"], ["Orders", whole(t.orders), change, "orders"],
    ["Average order", money(t.perOrder), change, "perOrder"],
    ["Loss-making lines", percent(t.lossShare), points, "lossShare"],
  ];
  $("tiles").replaceChildren(...list.map(([label, value, compare, key]) => {
    const delta = before && before.lines ? compare(t[key], before[key]) : "";
    return el("div", { className: "tile" }, el("p", {}, label), el("strong", {}, value),
      ...(delta ? [el("p", {}, `${delta} on ${filters.year - 1}`)] : []));
  }));
}

let trendData = [];
function renderTrend(now) {
  const groups = groupTotals(now, "month");
  const start = filters.year ? (filters.year - FIRST_YEAR) * 12 : 0;
  const count = filters.year ? 12 : Math.max(...rows.map((r) => r.month)) + 1;
  trendData = Array.from({ length: count }, (_, i) => {
    const m = start + i;
    return [`${MONTHS[m % 12]} ${FIRST_YEAR + Math.floor(m / 12)}`, groups.get(m) || totals([])];
  });
  drawTrend();
  table("trend-table", "Month", trendData);
}

function niceStep(range) {
  const power = 10 ** Math.floor(Math.log10(range / 4));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => range / s <= 5);
}

function drawTrend() {
  const box = $("trend");
  const width = box.clientWidth, height = 300, left = 52, right = 8, top = 8, bottom = 26;
  if (!width || !trendData.length) return;
  const values = trendData.flatMap(([, t]) => [t.sales, t.profit]);
  const step = niceStep(Math.max(...values) - Math.min(0, ...values) || 1);
  const low = Math.floor(Math.min(0, ...values) / step) * step;
  const high = Math.ceil(Math.max(...values, step) / step) * step;
  const x = (i) => left + (i / (trendData.length - 1)) * (width - left - right);
  const y = (v) => top + ((high - v) / (high - low)) * (height - top - bottom);

  const chart = svg("svg", { height, tabindex: 0, role: "img",
    "aria-label": "Line chart of sales and profit by month. Use the arrow keys to read each month." });
  for (let v = low; v <= high + step / 2; v += step) {
    chart.append(svg("line", { x1: left, x2: width - right, y1: y(v), y2: y(v),
      stroke: Math.abs(v) < step / 2 ? "var(--axis)" : "var(--grid)" }));
    chart.append(svg("text", { x: left - 8, y: y(v) + 4, "text-anchor": "end" }, money(v)));
  }
  trendData.forEach(([name], i) => {
    if (trendData.length > 12 ? i % 12 === 0 : width > 460 || i % 2 === 0) {
      chart.append(svg("text", { x: x(i), y: height - 4, "text-anchor": i ? "middle" : "start" },
        trendData.length > 12 ? name.slice(4) : name.slice(0, 3)));
    }
  });
  for (const [key, color] of [["sales", "var(--blue)"], ["profit", "var(--orange)"]]) {
    chart.append(svg("polyline", { fill: "none", stroke: color, "stroke-width": 2, "stroke-linejoin": "round",
      points: trendData.map(([, t], i) => `${x(i)},${y(t[key])}`).join(" ") }));
  }

  const marker = svg("g", { visibility: "hidden" });
  const rule = svg("line", { y1: top, y2: height - bottom, stroke: "var(--muted)" });
  const dots = ["blue", "orange"].map((c) => svg("circle", { r: 5, fill: `var(--${c})`, stroke: "var(--surface)", "stroke-width": 2 }));
  marker.append(rule, ...dots);
  chart.append(marker);
  let current = trendData.length - 1;
  const point = (i, clientX, clientY) => {
    current = Math.max(0, Math.min(trendData.length - 1, i));
    const [name, t] = trendData[current];
    rule.setAttribute("x1", x(current));
    rule.setAttribute("x2", x(current));
    [t.sales, t.profit].forEach((v, k) => { dots[k].setAttribute("cx", x(current)); dots[k].setAttribute("cy", y(v)); });
    marker.setAttribute("visibility", "visible");
    const frame = chart.getBoundingClientRect();
    showTip(clientX ?? frame.left + x(current), clientY ?? frame.top + 40, name,
      [["sales", money(t.sales, false), "sales"], ["profit", money(t.profit, false), "profit"]]);
  };
  const leave = () => { marker.setAttribute("visibility", "hidden"); hideTip(); };
  chart.addEventListener("pointermove", (e) => {
    const ratio = (e.clientX - chart.getBoundingClientRect().left - left) / (width - left - right);
    point(Math.round(ratio * (trendData.length - 1)), e.clientX, e.clientY);
  });
  chart.addEventListener("pointerleave", leave);
  chart.addEventListener("blur", leave);
  chart.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (move) { e.preventDefault(); point(current + move); }
  });
  box.replaceChildren(chart);
}

function renderDiscounts(now) {
  const groups = groupTotals(now, "band");
  const entries = BANDS.map((b) => [b, groups.get(b) || totals([])]);
  bars("discounts", entries);
  table("discounts-table", "Discount", entries);
}

function renderMap() {
  // The map ignores its own filter, so the other states stay available to select.
  const groups = groupTotals(applyFilters(rows, filters, ["state"]), "state");
  const focused = document.activeElement?.dataset?.state;
  $("map").replaceChildren(...Object.entries(TILES).map(([name, [code, r, c]]) => {
    const t = groups.get(name);
    let tile;
    if (t) {
      tile = el("button", { type: "button", className: `state m${MARGIN_STEPS.findIndex(([max]) => t.margin < max)}`,
        "aria-label": `${name}, margin ${percent(t.margin)}, profit ${money(t.profit, false)}` }, code);
      tile.dataset.state = name;
      tile.setAttribute("aria-pressed", filters.state === name);
      tile.addEventListener("click", () => toggle("state", name));
      addTip(tile, name, details(t));
    } else {
      tile = el("span", { className: "state none", title: `${name}: no orders` }, code);
    }
    tile.style.gridArea = `${r} / ${c}`;
    return tile;
  }));
  if (focused) $("map").querySelector(`[data-state="${CSS.escape(focused)}"]`)?.focus();
  table("map-table", "State", [...groups].sort((a, b) => a[1].profit - b[1].profit));
}

function renderProducts() {
  const groups = groupTotals(applyFilters(rows, filters, ["sub"]), "sub");
  const entries = [...groups].sort((a, b) => b[1].profit - a[1].profit);
  bars("products", entries, "sub");
  table("products-table", "Product group", entries);
}

function renderWhatIf(now) {
  const cap = Number($("cap").value) / 100, lost = Number($("lost").value) / 100;
  $("cap-out").textContent = `${$("cap").value}%`;
  $("lost-out").textContent = `${$("lost").value}%`;
  const result = capDiscounts(now, cap, lost);
  const gain = result.profit - result.recorded;
  $("whatif-result").textContent = result.lines === 0
    ? `No selected order has a discount above ${$("cap").value}%`
    : `Profit would be ${money(Math.abs(gain))} ${gain >= 0 ? "higher" : "lower"}`;
  bars("whatif-bars", [["As recorded", { profit: result.recorded }], ["With the cap", { profit: result.profit }]]);
  $("whatif-note").textContent = `${whole(result.lines)} of ${whole(now.length)} order lines are above the cap. `
    + "Product costs and all other sales stay as recorded.";
}

function renderFilters() {
  for (const select of document.querySelectorAll("#filters select")) select.value = filters[select.dataset.key];
  $("chips").replaceChildren(...["state", "sub"].filter((k) => filters[k]).map((k) =>
    el("button", { type: "button", "aria-label": `Remove filter ${filters[k]}`, onclick: () => toggle(k, filters[k]) },
      `${filters[k]} ✕`)));
  $("reset").hidden = !Object.values(filters).some(Boolean);
}

function render() {
  const now = applyFilters(rows, filters);
  renderFilters();
  $("empty").hidden = now.length > 0;
  $("tiles").hidden = $("charts").hidden = now.length === 0;
  renderTiles(now);
  renderTrend(now);
  renderDiscounts(now);
  renderMap();
  renderProducts();
  renderWhatIf(now);
}

// ---------------------------------------------------------------- start

for (const select of document.querySelectorAll("#filters select")) {
  const key = select.dataset.key;
  const names = [...new Set(rows.map((r) => r[key]))].sort();
  select.append(el("option", { value: "" }, "All"), ...names.map((n) => el("option", { value: n }, String(n))));
  select.addEventListener("change", () => { filters[key] = select.value; render(); });
}
$("filters").addEventListener("reset", (e) => {
  e.preventDefault();
  for (const key of Object.keys(filters)) filters[key] = "";
  render();
});
$("filters").addEventListener("submit", (e) => e.preventDefault());
for (const id of ["cap", "lost"]) $(id).addEventListener("input", () => renderWhatIf(applyFilters(rows, filters)));

const deep = totals(rows.filter((r) => r.discount > 0.2));
const all = totals(rows);
$("finding").textContent = `Discounts above 20% lost ${money(-deep.profit)}`;
$("finding-detail").textContent = `They were given on ${whole((deep.lines / all.lines) * 100)}% of order lines. `
  + `Everything else earned ${money(all.profit - deep.profit)}, so the store kept ${money(all.profit)} on ${money(all.sales)} of sales.`;
$("map-key").replaceChildren(...MARGIN_STEPS.map(([, label], i) =>
  el("span", {}, el("i", { className: `m${i}` }), label)));

const resize = new ResizeObserver(drawTrend);
resize.observe($("trend"));
render();
