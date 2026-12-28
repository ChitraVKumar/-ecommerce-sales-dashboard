# Where does the profit go?

An analysis of 9,994 order lines from a US retailer, January 2014 to December 2017.

## Summary

The store grew its yearly sales by 51% in four years, but keeps only 12.5 cents of profit per
dollar sold. I traced the gap to deep discounts and built a
[live dashboard](https://chitravkumar.github.io/-ecommerce-sales-dashboard/) to explore it.

- **Discounts above 20% lost $135,376.** The rest of the business earned $421,773.
- **The losses are concentrated.** Ten states lose money, and they are the ones where discounts of 20% or more are given on every order line.
- **Recommendation: limit discounts to 20%.** Profit would have been at least $135,000 higher over four years, even if every affected sale had been lost.

The data is a public sample about a fictional retailer, so the value here is in the method.

## 1. The business at a glance

| Year | Sales | Profit | Margin | Orders |
|---|---|---|---|---|
| 2014 | $484,247 | $49,544 | 10.2% | 969 |
| 2015 | $470,533 | $61,619 | 13.1% | 1,038 |
| 2016 | $609,206 | $81,795 | 13.4% | 1,315 |
| 2017 | $733,215 | $93,439 | 12.7% | 1,687 |

Sales peak late in the year: October to December brings in 38% of the total. In 2017 sales grew by
20% but profit by only 14%, so the margin slipped.

![Sales and profit per month](visualizations/monthly_sales.png)

## 2. Discounts are the cause

Orders sold without a discount have a margin of 29.5%. At 20% off the margin is 11.8%, and above
that the store loses money overall at every level.

![Profit by discount](visualizations/profit_by_discount.png)

A chart like this does not prove that discounts cause the losses. Weak products might simply be
discounted more often. To check, I worked back the list price and unit cost behind every order
line. Each of the 1,894 products has exactly one list price and one cost for all four years. When
a product earns less on one order than on another, the discount is the only reason.

## 3. Where it happens

**States.** Texas, Ohio, Pennsylvania and Illinois lose the most. In all ten losing states, no order
line was sold with less than 20% off. Only one other state is like that: Wyoming, with a single
order line. Together the ten states bring in $705,684 of sales and lose $98,247. This looks like
a pricing policy set by state, not a series of one-off deals.

![Profit by state](visualizations/profit_by_state.png)

**Products.** Tables, bookcases and supplies lose money overall. Tables earn $12,972 at discounts up to 20%,
then lose $30,698 above it. Binders are the best earner within the limit, but give back more than
half of that profit through deep discounts.

![Profit by product group](visualizations/profit_by_product.png)

## 4. What a 20% limit would change

I repriced the 1,393 order lines above 20% as if they had been sold at 20% off, keeping costs and
all other sales as recorded. Some customers would not buy at the higher price, so I tested the
whole range.

| Affected sales lost | Four-year profit | Change |
|---|---|---|
| None | $505,588 | +77% |
| Half | $463,681 | +62% |
| All | $421,773 | +47% |

![Profit with a discount limit](visualizations/discount_cap.png)

The conclusion does not depend on guessing how customers react, because these sales lose money as a
group. The dashboard has the same calculator, so any other limit can be tested for one state,
product group or year.

**What I would do next in a real business:** try the limit in two of the losing states, compare them
with similar states that keep the old prices, and check whether customers also cut their other
orders.

## 5. Limits

- **Fictional data.** Real prices and costs change over time, which would make section 2 harder to show.
- **Lost customers are not modelled.** The calculator covers the affected order lines, not other purchases a customer might take elsewhere.
- **Profit is taken as given.** The file does not say which costs its profit figure includes, such as shipping or staff.

## 6. How I built it

| Step | Tools |
|---|---|
| Load, check and add features | pandas |
| Work back list prices and costs, and test the discount limit | pandas, NumPy |
| Draw the report charts | Matplotlib |
| Build the dashboard | HTML, CSS, JavaScript, SVG |
| Check the results | pytest, Node test runner |

**One mistake worth sharing.** My first margin chart averaged the margin of each order line, which
made binders look like a loss at -20%. Dividing total profit by total sales gives 14.9%. The first
method counts a $2 order as much as a $2,000 one.

**Keeping two languages in agreement.** Python writes the orders to a compact file that the dashboard
loads. The dashboard then calculates its own totals so that filters respond at once. Tests compare
those totals with Python's for every state, product group, region, year and discount level.

[`src/sales_analysis.py`](src/sales_analysis.py) writes every chart here except the dashboard picture,
and saves the figures to [`reports/metrics.json`](reports/metrics.json).
