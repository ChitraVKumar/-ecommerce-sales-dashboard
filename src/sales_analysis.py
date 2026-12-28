"""Superstore sales, 2014 to 2017: where the profit goes and what discounts cost.

Cleans the orders file, measures profit by discount, state and product, tests a cap on
discounts, and writes every chart, every reported figure and the dashboard's data.

Run from anywhere:  python src/sales_analysis.py
"""

import json
from pathlib import Path

import matplotlib

if __name__ == "__main__":
    matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.ticker import FuncFormatter

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "raw" / "Sample - Superstore.csv"
CHARTS = ROOT / "visualizations"
METRICS = ROOT / "reports" / "metrics.json"
DASHBOARD_DATA = ROOT / "docs" / "data.js"

# Discounts above this level lose money overall, so it is the cap the report tests.
CAP = 0.20

BANDS = ["No discount", "10-15%", "20%", "30-32%", "40-45%", "50%", "60-80%"]
BAND_EDGES = [-0.01, 0.0, 0.15, 0.20, 0.32, 0.45, 0.50, 0.80]

BLUE, RED = "#257de0", "#dc3c3d"
INK, MUTED, GRID = "#191919", "#666666", "#e7e7e7"


# --------------------------------------------------------------------------- data

def load_raw(path=DATA):
    return pd.read_csv(path, encoding="windows-1252")


def clean(raw):
    """Parse dates and add the columns the analysis needs. Keeps every row."""
    df = raw.copy()
    df.columns = [c.lower().replace(" ", "_").replace("-", "_") for c in df.columns]
    for col in ["order_date", "ship_date"]:
        df[col] = pd.to_datetime(df[col], format="%m/%d/%Y")

    df["order_year"] = df["order_date"].dt.year
    df["order_month"] = df["order_date"].dt.to_period("M")
    df["days_to_ship"] = (df["ship_date"] - df["order_date"]).dt.days
    df["is_loss"] = df["profit"] < 0
    df["discount_band"] = pd.cut(df["discount"], BAND_EDGES, labels=BANDS)

    # Sales are recorded after the discount, so the list price can be worked back.
    df["list_value"] = df["sales"] / (1 - df["discount"])
    df["cost"] = df["sales"] - df["profit"]
    return df


# --------------------------------------------------------------------------- analysis

def summarise(df, by):
    """Sales, profit and margin per group. Margin is total profit over total sales."""
    out = df.groupby(by, observed=True).agg(
        lines=("sales", "size"), orders=("order_id", "nunique"),
        sales=("sales", "sum"), profit=("profit", "sum"),
        loss_lines=("is_loss", "sum"), lowest_discount=("discount", "min"),
        average_discount=("discount", "mean"),
    )
    out["margin"] = out["profit"] / out["sales"]
    return out


def price_spread(df):
    """Largest relative gap in list price and unit cost found within any one product."""
    unit = pd.DataFrame({
        "product": df["product_id"] + df["product_name"],
        "list_price": df["list_value"] / df["quantity"],
        "unit_cost": df["cost"] / df["quantity"],
    }).groupby("product")
    return ((unit.max() - unit.min()) / unit.median()).max()


def cap_discounts(df, cap=CAP, lost=0.0):
    """Profit if no discount had gone above `cap`.

    `lost` is the share of the affected sales that customers would not have made at the
    higher price. Costs and all other sales stay as recorded.
    """
    hit = df["discount"] > cap
    recorded = df.loc[hit, "profit"].sum()
    repriced = (df.loc[hit, "list_value"] * (1 - cap) - df.loc[hit, "cost"]).sum()
    unaffected = df.loc[~hit, "profit"].sum()
    return {
        "lines": int(hit.sum()),
        "recorded_profit": recorded,
        "repriced_profit": repriced,
        "total_profit": unaffected + repriced * (1 - lost),
    }


def build_metrics(df):
    year = summarise(df, "order_year")
    state = summarise(df, "state")
    deep = df[df["discount"] > CAP]
    rest = df[df["discount"] <= CAP]
    always = state[state["lowest_discount"] >= CAP]
    full = df[df["discount"] == 0]

    def records(table):
        table = table.drop(columns="lowest_discount").round(4)
        return {str(k): v for k, v in table.to_dict("index").items()}

    def part(rows):
        return {"lines": len(rows), "sales": rows["sales"].sum(), "profit": rows["profit"].sum(),
                "loss_line_share": rows["is_loss"].mean()}

    return {
        "lines": len(df),
        "orders": df["order_id"].nunique(),
        "customers": df["customer_id"].nunique(),
        "products": (df["product_id"] + df["product_name"]).nunique(),
        "first_order": str(df["order_date"].min().date()),
        "last_order": str(df["order_date"].max().date()),
        "sales": df["sales"].sum(),
        "profit": df["profit"].sum(),
        "margin": df["profit"].sum() / df["sales"].sum(),
        "loss_line_share": df["is_loss"].mean(),
        "discount_given": (df["list_value"] - df["sales"]).sum(),
        "margin_without_discount": full["profit"].sum() / full["sales"].sum(),
        "largest_price_spread": price_spread(df).to_dict(),
        "above_cap": part(deep),
        "up_to_cap": part(rest),
        "losing_states": state[state["profit"] < 0].sort_values("profit").index.tolist(),
        "states_always_discounted": always.index.tolist(),
        "losing_states_total": state.loc[state["profit"] < 0, ["sales", "profit"]].sum().to_dict(),
        "cap_no_sales_lost": cap_discounts(df),
        "cap_half_lost": cap_discounts(df, lost=0.5),
        "cap_all_lost": cap_discounts(df, lost=1.0),
        "q4_sales_share": df.loc[df["order_date"].dt.quarter == 4, "sales"].sum() / df["sales"].sum(),
        "by_year": records(year),
        "by_discount": records(summarise(df, "discount_band")),
        "by_category": records(summarise(df, "category")),
        "by_sub_category": records(summarise(df, "sub_category")),
        "by_region": records(summarise(df, "region")),
        "by_segment": records(summarise(df, "segment")),
        "by_state": records(state),
    }


# --------------------------------------------------------------------------- charts

def money(value, _=None):
    sign = "-" if value < 0 else ""
    value = abs(value)
    return f"{sign}${value / 1000:,.0f}K" if value >= 1000 else f"{sign}${value:,.0f}"


def new_chart(title, subtitle, size=(9, 4.8)):
    fig, ax = plt.subplots(figsize=size, layout="constrained")
    ax.set_title(f"{title}\n", loc="left", fontsize=14, fontweight="bold", color=INK)
    ax.text(0, 1.025, subtitle, transform=ax.transAxes, fontsize=10, color=MUTED)
    ax.spines[:].set_visible(False)
    ax.tick_params(length=0, colors=MUTED, labelsize=10)
    ax.set_axisbelow(True)
    return fig, ax


def save(fig, name):
    CHARTS.mkdir(exist_ok=True)
    fig.savefig(CHARTS / name, dpi=160, facecolor="white")
    plt.close(fig)


def profit_bars(ax, values):
    """Horizontal bars, blue for profit and red for loss, each labelled with its value."""
    ax.barh(values.index.astype(str), values, height=0.62,
            color=np.where(values < 0, RED, BLUE))
    ax.axvline(0, color="#c2c2c2", linewidth=1)
    pad = (values.max() - min(values.min(), 0)) * 0.01
    for i, v in enumerate(values):
        ax.text(v + (pad if v >= 0 else -pad), i, money(v), va="center",
                ha="left" if v >= 0 else "right", fontsize=9, color=INK)
    ax.set_xticks([])
    ax.margins(x=0.1)


def chart_discounts(df):
    values = summarise(df, "discount_band")["profit"][::-1]
    fig, ax = new_chart("Discounts above 20% lose money at every level",
                        "Total profit by discount given, 2014 to 2017")
    profit_bars(ax, values)
    save(fig, "profit_by_discount.png")


def chart_states(df):
    state = summarise(df, "state").sort_values("profit")
    values = pd.concat([state["profit"].head(10), state["profit"].tail(5)])[::-1]
    fig, ax = new_chart("Ten states lose money",
                        "Total profit in the ten losing states and the five most profitable",
                        (9, 5.6))
    profit_bars(ax, values)
    save(fig, "profit_by_state.png")


def chart_products(df):
    deep = df["discount"] > CAP
    split = pd.DataFrame({
        "up": df[~deep].groupby("sub_category")["profit"].sum(),
        "deep": df[deep].groupby("sub_category")["profit"].sum(),
    }).fillna(0)
    split = split.loc[split.sum(axis=1).sort_values().index]
    fig, ax = new_chart("Deep discounts wipe out the profit on tables and machines",
                        "Profit by product group, split by the discount given", (9, 6.4))
    ax.barh(split.index, split["up"], height=0.62, color=BLUE, label="Discount up to 20%")
    # Storage and supplies lose money within the cap, so deep-discount bars start after them.
    ax.barh(split.index, split["deep"], left=np.where(split["deep"] < 0, split["up"].clip(upper=0),
            split["up"].clip(lower=0)), height=0.62, color=RED, label="Discount above 20%")
    ax.axvline(0, color="#c2c2c2", linewidth=1)
    ax.xaxis.set_major_formatter(FuncFormatter(money))
    ax.grid(axis="x", color=GRID, linewidth=0.8)
    ax.legend(frameon=False, loc="lower right", fontsize=10)
    save(fig, "profit_by_product.png")


def chart_monthly(df):
    monthly = df.groupby("order_month")[["sales", "profit"]].sum()
    x = monthly.index.to_timestamp()
    fig, ax = new_chart("Sales grow and peak late each year, while profit stays thin",
                        "Sales and profit per month")
    ax.plot(x, monthly["sales"], color=BLUE, linewidth=2)
    ax.plot(x, monthly["profit"], color="#f47230", linewidth=2)
    for col, name in [("sales", "Sales"), ("profit", "Profit")]:
        ax.annotate(name, (x[-1], monthly[col].iloc[-1]), xytext=(8, 0),
                    textcoords="offset points", va="center", color=INK, fontsize=10)
    ax.axhline(0, color="#c2c2c2", linewidth=1)
    ax.yaxis.set_major_formatter(FuncFormatter(money))
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    save(fig, "monthly_sales.png")


def chart_cap(df):
    values = pd.Series({
        "As recorded": df["profit"].sum(),
        "20% cap, every affected sale lost": cap_discounts(df, lost=1)["total_profit"],
        "20% cap, half of them lost": cap_discounts(df, lost=0.5)["total_profit"],
        "20% cap, none lost": cap_discounts(df)["total_profit"],
    })[::-1]
    fig, ax = new_chart("A 20% cap beats the recorded profit even if those sales vanish",
                        "Four-year profit under each assumption", (9, 3.6))
    profit_bars(ax, values)
    save(fig, "discount_cap.png")


# --------------------------------------------------------------------------- dashboard

def export_dashboard(df, path=DASHBOARD_DATA):
    """Write the order lines as compact columns that the dashboard can load from a file."""
    df = df.sort_values(["order_date", "row_id"])
    columns = {}
    lookups = {}
    for name in ["state", "segment", "sub_category"]:
        lookups[name] = sorted(df[name].unique())
        columns[name] = df[name].map({v: i for i, v in enumerate(lookups[name])}).tolist()
    first = df["order_month"].min()
    columns["month"] = [(m - first).n for m in df["order_month"]]
    columns["order"] = pd.factorize(df["order_id"])[0].tolist()
    columns["sales"] = (df["sales"] * 100).round().astype(int).tolist()
    columns["profit"] = (df["profit"] * 100).round().astype(int).tolist()
    columns["discount"] = (df["discount"] * 100).round().astype(int).tolist()
    payload = {
        "first_year": int(first.year),
        "lookups": lookups,
        "region_of_state": df.groupby("state")["region"].first().to_dict(),
        "category_of_sub": df.groupby("sub_category")["category"].first().to_dict(),
        "columns": columns,
    }
    path.parent.mkdir(exist_ok=True)
    text = json.dumps(payload, separators=(",", ":"))
    path.write_text("// Written by src/sales_analysis.py. Sales and profit are in cents.\n"
                    f"globalThis.SALES_DATA = {text};\n", encoding="utf-8")


def main():
    df = clean(load_raw())
    metrics = build_metrics(df)
    METRICS.parent.mkdir(exist_ok=True)
    METRICS.write_text(json.dumps(metrics, indent=2, default=float) + "\n", encoding="utf-8")
    for chart in [chart_discounts, chart_states, chart_products, chart_monthly, chart_cap]:
        chart(df)
    export_dashboard(df)
    print(f"{metrics['lines']:,} order lines, sales ${metrics['sales']:,.0f}, "
          f"profit ${metrics['profit']:,.0f} ({metrics['margin']:.1%})")
    print(f"Discounts above {CAP:.0%}: {metrics['above_cap']['lines']:,} lines, "
          f"profit ${metrics['above_cap']['profit']:,.0f}")


if __name__ == "__main__":
    main()
