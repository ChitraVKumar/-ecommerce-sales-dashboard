# E-commerce sales dashboard

**A store sells $2.3 million of goods and keeps only $286,000. Where does the profit go?**

This project traces four years of orders to one cause, deep discounts, and turns the analysis into
an interactive web dashboard with a calculator for testing a discount limit.

**[Open the live dashboard](https://chitravkumar.github.io/-ecommerce-sales-dashboard/)** · **[Read the full report](REPORT.md)** · [See the dashboard code](docs) · [See the analysis code](src/sales_analysis.py)

[![The dashboard: key figures, monthly trend, profit by discount, state map, product groups and discount calculator](visualizations/dashboard.png)](https://chitravkumar.github.io/-ecommerce-sales-dashboard/)

## Key results

| | |
|---|---|
| **Discounts above 20% lost $135,376** | They were given on 14% of order lines. All other orders earned $421,773. |
| **The discount is the cause, not the product** | Each product keeps one list price and one cost for all four years, so only the discount changes its margin. |
| **Ten states lose money** | They are the states where every order line is discounted by at least 20%, apart from one state with a single order line. |
| **A 20% limit would raise profit by 47% to 77%** | The low end assumes every affected sale is lost, and the high end assumes none are. |

## What the dashboard does

- Filters by year, region, category and customer type. Selecting a state or product group filters everything else.
- Compares a selected year with the year before.
- Tests any discount limit with two sliders: the limit itself, and the share of sales lost to higher prices.
- Shows every chart as a table too, and works with a keyboard, on phones and in dark mode.

It is written in plain HTML, CSS and JavaScript, with no libraries and no server.

## Run it

**Dashboard:** open the [live version](https://chitravkumar.github.io/-ecommerce-sales-dashboard/), or download the repository and open `docs/index.html`.

**Analysis:** you need Python 3.11 or newer. The data is included.

```bash
git clone https://github.com/ChitraVKumar/-ecommerce-sales-dashboard.git ecommerce-sales-dashboard
cd ecommerce-sales-dashboard
pip install -r requirements.txt

python src/sales_analysis.py            # rebuilds the charts, figures and dashboard data
python -m pytest                        # checks the cleaning and calculations
node --test tests/dashboard.test.js     # checks that the dashboard agrees with Python (needs Node 18+)
```

## What is in the repository

| Path | Contents |
|---|---|
| `REPORT.md` | Findings, method and limits |
| `docs/` | The dashboard |
| `notebooks/01_cleaning.ipynb` | Loading, checks, features and first charts |
| `notebooks/02_profit_and_discounts.ipynb` | The discount analysis step by step |
| `src/sales_analysis.py` | Analysis, charts and dashboard data |
| `tests/` | Tests for the Python and JavaScript calculations |
| `reports/metrics.json` | Every reported figure, written by the script |
| `data/` | The orders and [where they come from](data/README.md) |

## Skills shown

- **Data analysis:** finding a root cause, testing a business decision, stating assumptions
- **Python:** pandas, NumPy, Matplotlib, Jupyter, pytest
- **Web development:** HTML, CSS, JavaScript, SVG charts, responsive and accessible design

## Data

The Sample Superstore dataset, which describes a fictional US retailer. The results show the method
and are not about a real company.
