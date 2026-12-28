# Data

`raw/Sample - Superstore.csv` is the Sample Superstore dataset, published by Tableau as practice data
and widely shared on Kaggle. It describes a fictional US retailer.

- 9,994 order lines from 5,009 orders by 793 customers, 3 January 2014 to 30 December 2017
- One row per product in an order, with its sales, quantity, discount and profit
- `Sales` is the amount after the discount
- Encoding: windows-1252. Dates are month/day/year.

No values are missing. Two rows for order US-2014-150119 are identical apart from the row number. Both
are kept, because the same product can be entered twice in one order. They change total sales by $281.
