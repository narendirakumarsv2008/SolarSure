"""Unit and API smoke tests for SolarSure backend."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from bill_engine import compute_pm_surya_ghar_subsidy
from predictor import SolarSurePredictor


def test_subsidy_schedule() -> None:
    assert compute_pm_surya_ghar_subsidy(1.0, "DOM_OTH") == 30000.0
    assert compute_pm_surya_ghar_subsidy(2.0, "DOM_OTH") == 60000.0
    assert compute_pm_surya_ghar_subsidy(3.0, "DOM_OTH") == 78000.0
    assert compute_pm_surya_ghar_subsidy(5.0, "DOM_OTH") == 78000.0
    assert compute_pm_surya_ghar_subsidy(3.0, "LT_GENPRPS") == 0.0


def test_estimate_and_endpoints() -> None:
    pred = SolarSurePredictor()
    meta = pred.metadata()
    assert "Electrical Circle - I ,Bhubaneswar" in meta["circles"]

    res = pred.estimate_household(
        {
            "circle": "Electrical Circle - I ,Bhubaneswar",
            "division": "BCDD-1 ,BHUBANESWAR",
            "tariff": "DOM_OTH",
            "phase": "1Ph",
            "capacity_kwp": 3.0,
            "sanc_load_kw": 3.0,
            "avg_monthly_kwh": 280.0,
            "quote_cost_inr": 190000.0,
        }
    )
    fin = res["financials"]
    assert fin["pm_surya_ghar_subsidy_inr"] == 78000.0
    assert fin["net_cost_inr"] == 112000.0
    p10 = res["scenarios"]["p10"]["annual_generation_kwh"]
    p50 = res["scenarios"]["p50"]["annual_generation_kwh"]
    p90 = res["scenarios"]["p90"]["annual_generation_kwh"]
    assert 1500 <= p10 <= p50 <= p90 <= 6500
    print(f"OK 3kWp Bhubaneswar annual kWh: P10={p10}, P50={p50}, P90={p90}")
    print(
        f"OK Savings INR/yr: P10={fin['annual_savings_p10_inr']}, "
        f"P50={fin['annual_savings_p50_inr']}, P90={fin['annual_savings_p90_inr']}"
    )

    qc = pred.check_quote("Electrical Circle - I ,Bhubaneswar", "BCDD-1 ,BHUBANESWAR", 3.0, 6500.0)
    assert qc["verdict"] == "Unrealistic"
    dp = pred.discom_preview(
        {
            "circle": "Electrical Circle - I ,Bhubaneswar",
            "division": "BCDD-1 ,BHUBANESWAR",
            "tariff": "DOM_OTH",
            "phase": "1Ph",
            "capacity_kwp": 3.0,
            "sanc_load_kw": 3.0,
            "avg_monthly_kwh": 280.0,
        }
    )
    assert len(dp["monthly_grid_flow"]) == 12


if __name__ == "__main__":
    test_subsidy_schedule()
    test_estimate_and_endpoints()
    print("ALL BACKEND TESTS PASSED")


def test_quote_checker_verdicts_and_savings_claim() -> None:
    pred = SolarSurePredictor()
    c, d = "Electrical Circle - I ,Bhubaneswar", "BCDD-1 ,BHUBANESWAR"
    dist = pred.quote_distribution(c, 3.0)["points"]
    kwh = {p["label"]: p["annual_kwh"] for p in dist}
    assert kwh["P10"] < kwh["P25"] < kwh["P50"] < kwh["P75"] < kwh["P90"] <= kwh["P95"]

    assert pred.check_quote(c, d, 3.0, kwh["P50"])["verdict"] == "Realistic"
    assert pred.check_quote(c, d, 3.0, kwh["P75"])["verdict"] == "Realistic"
    assert pred.check_quote(c, d, 3.0, (kwh["P75"] + kwh["P95"]) / 2)["verdict"] == "Optimistic"
    wild = pred.check_quote(c, d, 3.0, kwh["P95"] * 1.3)
    assert wild["verdict"] == "Unrealistic"
    assert wild["physics_flag"] is True

    by_savings = pred.check_quote(c, d, 3.0, claimed_monthly_savings_inr=3000)
    assert abs(by_savings["claim_annual_kwh"] - 3000 * 12 / 6.20) < 1.0
    assert by_savings["verdict"] == "Unrealistic"  # 5.8k kWh/yr from 3 kWp is impossible


def test_quote_checker_is_capped_by_physics_in_every_circle() -> None:
    pred = SolarSurePredictor()
    for circle in pred.benchmarks["circles"]:
        pts = pred.quote_distribution(circle, 1.0)["points"]
        assert max(p["performance_ratio"] for p in pts) <= 1.00 + 1e-9
