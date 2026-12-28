import json
import sys
from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import sales_analysis as sa  # noqa: E402


@pytest.fixture(scope="module")
def df():
    return sa.clean(sa.load_raw())


def test_cleaning_keeps_every_row(df):
    assert len(df) == len(sa.load_raw()) == 9994
    assert df.notna().all().all()
    assert (df["days_to_ship"] >= 0).all()


def test_dates_are_read_month_first(df):
    row = df[df["order_id"] == "CA-2016-152156"].iloc[0]
    assert row["order_date"] == pd.Timestamp("2016-11-08")


def test_every_product_has_one_list_price_and_one_cost(df):
    # The discount cap relies on this: only the discount changes a product's margin.
    assert (sa.price_spread(df) < 1e-9).all()


def test_margin_is_weighted_by_sales():
    rows = pd.DataFrame({
        "group": ["a", "a"], "order_id": ["1", "2"], "sales": [100.0, 1.0], "profit": [50.0, -1.0],
        "is_loss": [False, True], "discount": [0.0, 0.8],
    })
    assert sa.summarise(rows, "group").loc["a", "margin"] == pytest.approx(49 / 101)


def test_cap_reprices_only_larger_discounts():
    rows = pd.DataFrame({
        "discount": [0.5, 0.2], "list_value": [100.0, 100.0],
        "cost": [60.0, 60.0], "profit": [-10.0, 20.0],
    })
    assert sa.cap_discounts(rows, 0.2)["total_profit"] == pytest.approx(40)
    assert sa.cap_discounts(rows, 0.2, lost=1)["total_profit"] == pytest.approx(20)


def test_dashboard_data_matches_the_orders(df):
    text = sa.DASHBOARD_DATA.read_text(encoding="utf-8")
    data = json.loads(text.split("globalThis.SALES_DATA = ", 1)[1].rstrip().rstrip(";"))
    columns = data["columns"]
    assert {len(c) for c in columns.values()} == {len(df)}
    assert sum(columns["sales"]) / 100 == pytest.approx(df["sales"].sum(), abs=1)
    assert sum(columns["profit"]) / 100 == pytest.approx(df["profit"].sum(), abs=1)
    assert len(set(columns["order"])) == df["order_id"].nunique()
