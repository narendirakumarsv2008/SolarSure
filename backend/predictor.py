"""Model inference and benchmark predictor for SolarSure.

Loads strictly NDA-safe artifacts (serialized quantile pipelines + k-anonymized
aggregated JSONs). Zero consumer records are ever loaded or served.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from bill_engine import (
    TARIFF_RULES,
    compute_pm_surya_ghar_subsidy,
    default_benchmark_cost_inr,
    right_size_advice,
    simulate_annual_scenario,
)

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
CALIBRATED_ANCHOR_MONTHS = [6, 7, 8, 9]


class SolarSurePredictor:
    """Loads calibrated quantile models and generates full 12-month forecasts."""

    PHYSICS_PR_CEILING = 1.00  # PR 1.0 = zero losses: physical upper bound on public yield
    Z_QUARTILE_FRACTION = 0.674 / 1.2816

    def __init__(self) -> None:
        bundle = joblib.load(ARTIFACTS_DIR / "model_b_quantiles.joblib")
        self.models = bundle["models"]
        self.feature_cols: list[str] = bundle["feature_cols"]
        self.num_medians: dict[str, float] = bundle["num_medians"]

        self.benchmarks: dict[str, Any] = json.loads(
            (ARTIFACTS_DIR / "aggregated_benchmarks.json").read_text(encoding="utf-8")
        )
        self.val_metrics: dict[str, Any] = json.loads(
            (ARTIFACTS_DIR / "val_metrics_summary.json").read_text(encoding="utf-8")
        )

    def metadata(self) -> dict[str, Any]:
        return {
            "circles": self.benchmarks["circles"],
            "tariffs": [
                {
                    "code": code,
                    "label": TARIFF_RULES[code].label if code in TARIFF_RULES else code,
                    "subsidy_eligible": (
                        TARIFF_RULES[code].eligible_for_residential_subsidy
                        if code in TARIFF_RULES
                        else False
                    ),
                }
                for code in self.benchmarks["tariffs"]
            ],
            "phases": self.benchmarks["phases"],
            "circle_benchmarks": self.benchmarks["circle_benchmarks"],
            "tariff_consumption": self.benchmarks["tariff_consumption"],
            "public_daily_yield_kwh_kwp": self.benchmarks["public_daily_yield_kwh_kwp"],
        }

    def predict_12_month_generation(
        self,
        circle: str,
        division: str,
        tariff: str,
        phase: str,
        capacity_kwp: float,
        sanc_load_kw: float,
    ) -> dict[str, list[float]]:
        """Predict P10 / P50 / P90 monthly kWh generation across Jan-Dec."""
        daily_prior = self.benchmarks["public_daily_yield_kwh_kwp"]
        days_in_month = self.benchmarks["days_in_month"]
        volt_lvl = 11.0 if phase == "HT" else (0.4 if phase == "3Ph" else 0.23)

        rows = []
        for m in CALIBRATED_ANCHOR_MONTHS:
            prior_m = daily_prior[str(m)] * days_in_month[str(m)]
            rows.append({
                "circle": circle,
                "division": division,
                "ucrate_cat": tariff,
                "phase_supply_type": phase,
                "sol_inst_pack": capacity_kwp,
                "sanc_load": sanc_load_kw,
                "volt_lvl": volt_lvl,
                "month": m,
                "sin_month": float(np.sin(2 * np.pi * m / 12.0)),
                "cos_month": float(np.cos(2 * np.pi * m / 12.0)),
                "public_monthly_prior": prior_m,
            })

        anchor_df = pd.DataFrame(rows)[self.feature_cols]
        anchor_priors = np.array(
            [daily_prior[str(m)] * days_in_month[str(m)] for m in CALIBRATED_ANCHOR_MONTHS]
        )

        pr_by_q: dict[str, float] = {}
        for label in ("p10", "p50", "p90"):
            rate_preds = np.clip(self.models[label].predict(anchor_df), 12.0, 200.0)
            pr_by_q[label] = float(np.clip(np.mean(rate_preds / anchor_priors), 0.35, 1.30))

        pr_p50 = pr_by_q["p50"]
        pr_p10 = min(pr_by_q["p10"], pr_p50 * 0.88)
        pr_p90 = max(pr_by_q["p90"], pr_p50 * 1.12)

        gen_p10, gen_p50, gen_p90 = [], [], []
        for m in range(1, 13):
            prior_m = daily_prior[str(m)] * days_in_month[str(m)]
            gen_p10.append(round(pr_p10 * prior_m * capacity_kwp, 1))
            gen_p50.append(round(pr_p50 * prior_m * capacity_kwp, 1))
            gen_p90.append(round(pr_p90 * prior_m * capacity_kwp, 1))

        return {"p10": gen_p10, "p50": gen_p50, "p90": gen_p90, "pr_p50": round(pr_p50, 2)}

    def estimate_household(self, req: dict[str, Any]) -> dict[str, Any]:
        circle = req["circle"]
        division = req["division"]
        tariff = req["tariff"]
        phase = req["phase"]
        capacity_kwp = float(req["capacity_kwp"])
        sanc_load_kw = float(req["sanc_load_kw"])

        raw_bills = req.get("monthly_consumption_kwh")
        if raw_bills and len(raw_bills) == 12:
            monthly_cons = [max(0.0, float(x)) for x in raw_bills]
            cons_source = "User's 12 monthly bills"
        elif req.get("avg_monthly_kwh") is not None:
            avg_c = max(20.0, float(req["avg_monthly_kwh"]))
            season_weights = [0.88, 0.90, 1.00, 1.12, 1.18, 1.12, 1.04, 1.02, 1.00, 0.96, 0.90, 0.88]
            monthly_cons = [round(avg_c * w, 1) for w in season_weights]
            cons_source = f"Scaled from {avg_c:.0f} kWh/month average"
        else:
            default_c = float(
                self.benchmarks.get("tariff_consumption", {})
                .get(tariff, {})
                .get("p75_monthly_kwh", 220.0)
            )
            default_c = max(180.0, default_c)
            season_weights = [0.88, 0.90, 1.00, 1.12, 1.18, 1.12, 1.04, 1.02, 1.00, 0.96, 0.90, 0.88]
            monthly_cons = [round(default_c * w, 1) for w in season_weights]
            cons_source = f"Odisha {tariff} typical baseline (~{default_c:.0f} kWh/mo)"

        gen = self.predict_12_month_generation(
            circle=circle,
            division=division,
            tariff=tariff,
            phase=phase,
            capacity_kwp=capacity_kwp,
            sanc_load_kw=sanc_load_kw,
        )

        circle_meta = self.benchmarks["circle_benchmarks"].get(circle, {})
        self_cons_ratio = float(circle_meta.get("median_self_consumption_ratio", 0.42))

        gross_cost = float(req["quote_cost_inr"]) if req.get("quote_cost_inr") else default_benchmark_cost_inr(capacity_kwp)
        subsidy = compute_pm_surya_ghar_subsidy(capacity_kwp, tariff)
        net_cost = max(0.0, gross_cost - subsidy)

        scenarios = {}
        for q_key in ("p10", "p50", "p90"):
            scenarios[q_key] = simulate_annual_scenario(
                monthly_consumption=monthly_cons,
                monthly_generation=gen[q_key],
                sanc_load_kw=sanc_load_kw,
                tariff_code=tariff,
                phase=phase,
                self_consumption_ratio=self_cons_ratio,
                net_system_cost_inr=net_cost,
            )

        avg_monthly_kwh_per_kwp = (sum(gen["p50"]) / 12.0) / max(0.5, capacity_kwp)
        sizing = right_size_advice(
            avg_monthly_consumption_kwh=sum(monthly_cons) / 12.0,
            planned_capacity_kwp=capacity_kwp,
            sanc_load_kw=sanc_load_kw,
            avg_monthly_yield_per_kwp=avg_monthly_kwh_per_kwp,
        )

        peer_count = circle_meta.get("consumers_count", "hundreds of")
        reasons = [
            f"Calibrated against {peer_count} real active solar systems in {circle} (effective Performance Ratio {gen['pr_p50']:.2f} vs. PVGIS/NASA POWER irradiance).",
            f"P10 ({scenarios['p10']['annual_generation_kwh']:.0f} kWh/yr) to P90 ({scenarios['p90']['annual_generation_kwh']:.0f} kWh/yr) captures real roof orientation, monsoon cloud cover (Jul-Sep), and shading variance unseen in utility bills.",
            f"Every rupee is computed in plain Python using {TARIFF_RULES.get(tariff, TARIFF_RULES['DOM_OTH']).label} slabs and ~{int(self_cons_ratio * 100)}% daytime self-consumption.",
        ]

        chart_series = [
            {
                "month": MONTH_NAMES[i],
                "p10_kwh": gen["p10"][i],
                "p50_kwh": gen["p50"][i],
                "p90_kwh": gen["p90"][i],
                "consumption_kwh": monthly_cons[i],
                "pre_bill_inr": scenarios["p50"]["months"][i]["pre_solar_bill_inr"],
                "post_bill_p50_inr": scenarios["p50"]["months"][i]["post_solar_bill_inr"],
                "savings_p50_inr": scenarios["p50"]["months"][i]["monthly_savings_inr"],
            }
            for i in range(12)
        ]

        return {
            "inputs_summary": {
                "circle": circle,
                "division": division,
                "tariff": tariff,
                "phase": phase,
                "capacity_kwp": capacity_kwp,
                "sanc_load_kw": sanc_load_kw,
                "consumption_source": cons_source,
                "self_consumption_ratio": self_cons_ratio,
            },
            "financials": {
                "gross_cost_inr": gross_cost,
                "cost_source": "User quote" if req.get("quote_cost_inr") else "Odisha benchmark estimate",
                "pm_surya_ghar_subsidy_inr": subsidy,
                "net_cost_inr": net_cost,
                "annual_savings_p10_inr": scenarios["p10"]["annual_savings_inr"],
                "annual_savings_p50_inr": scenarios["p50"]["annual_savings_inr"],
                "annual_savings_p90_inr": scenarios["p90"]["annual_savings_inr"],
                "payback_p10_years": scenarios["p10"]["payback_years"],
                "payback_p50_years": scenarios["p50"]["payback_years"],
                "payback_p90_years": scenarios["p90"]["payback_years"],
            },
            "scenarios": scenarios,
            "chart_series": chart_series,
            "right_sizing": sizing,
            "reasons": reasons,
            "disclaimers": [
                "Estimates guide a decision; they are not an engineering survey or binding vendor quote.",
                "Roof tilt, orientation, and local tree/building shading are not in the utility bill dataset and explain the P10-P90 spread.",
                "Subsidy rules reference PM Surya Ghar Muft Bijli Yojana (pmsuryaghar.gov.in) for eligible residential grid-connected installations.",
            ],
        }

    def quote_distribution(self, circle: str, capacity_kwp: float) -> dict[str, Any]:
        """Annual kWh distribution (P10..P95) of real Odisha systems of this size in a circle."""
        daily = self.benchmarks["public_daily_yield_kwh_kwp"]
        days = self.benchmarks["days_in_month"]
        annual_prior_kwh_kwp = sum(daily[str(m)] * days[str(m)] for m in range(1, 13))

        meta = self.benchmarks["circle_benchmarks"].get(circle)
        src = meta if meta else self.benchmarks["global_pr"]
        raw = {k: float(src[f"pr_{k}"] if meta else src[k]) for k in ("p10", "p50", "p90", "p95")}
        cap = self.PHYSICS_PR_CEILING
        pr = {k: min(v, cap) for k, v in raw.items()}
        pr["p25"] = pr["p50"] - self.Z_QUARTILE_FRACTION * (pr["p50"] - pr["p10"])
        pr["p75"] = pr["p50"] + self.Z_QUARTILE_FRACTION * (pr["p90"] - pr["p50"])

        order = ["p10", "p25", "p50", "p75", "p90", "p95"]
        points = [
            {
                "label": k.upper(),
                "performance_ratio": round(pr[k], 3),
                "annual_kwh": round(pr[k] * annual_prior_kwh_kwp * capacity_kwp, 0),
                "kwh_per_kwp": round(pr[k] * annual_prior_kwh_kwp, 0),
            }
            for k in order
        ]
        return {
            "points": points,
            "annual_prior_kwh_kwp": round(annual_prior_kwh_kwp, 0),
            "peer_count": int(meta["consumers_count"]) if meta else None,
            "scope": circle if meta else "All Odisha (circle not found)",
            "p95_capped_by_physics": raw["p95"] > cap,
            "p95_raw_pr": round(raw["p95"], 2),
        }

    @staticmethod
    def _percentile_rank(claim: float, points: list[dict[str, Any]]) -> tuple[float | None, str]:
        pct = {"P10": 10, "P25": 25, "P50": 50, "P75": 75, "P90": 90, "P95": 95}
        xs = [p["annual_kwh"] for p in points]
        ys = [pct[p["label"]] for p in points]
        if claim < xs[0]:
            return None, "Below P10"
        if claim > xs[-1]:
            return None, "Above P95"
        for i in range(len(xs) - 1):
            if xs[i] <= claim <= xs[i + 1]:
                span = max(xs[i + 1] - xs[i], 1e-9)
                r = ys[i] + (ys[i + 1] - ys[i]) * (claim - xs[i]) / span
                return round(r, 0), f"≈ P{int(round(r))}"
        return None, "n/a"

    def check_quote(
        self,
        circle: str,
        division: str,
        capacity_kwp: float,
        promised_annual_kwh: float | None = None,
        claimed_monthly_savings_inr: float | None = None,
        tariff: str = "DOM_OTH",
        phase: str = "1Ph",
    ) -> dict[str, Any]:
        """Place a vendor claim on the real-Odisha distribution and stamp a verdict."""
        if promised_annual_kwh is None and claimed_monthly_savings_inr is None:
            raise ValueError("Provide promised_annual_kwh or claimed_monthly_savings_inr")

        dist = self.quote_distribution(circle, capacity_kwp)
        pts = dist["points"]
        by = {p["label"]: p for p in pts}

        rule = TARIFF_RULES.get(tariff, TARIFF_RULES["DOM_OTH"])
        top_rate = max(r for _, r in rule.slabs)
        if promised_annual_kwh is not None:
            claim_kwh = float(promised_annual_kwh)
            claim_basis = "Vendor's promised annual generation"
        else:
            claim_kwh = float(claimed_monthly_savings_inr) * 12.0 / top_rate
            claim_basis = (
                f"Rs {float(claimed_monthly_savings_inr):,.0f}/month savings converted at the highest "
                f"{rule.label} slab (Rs {top_rate:.2f}/kWh) — the fewest units that could justify it"
            )

        p75, p95, p50 = by["P75"]["annual_kwh"], by["P95"]["annual_kwh"], by["P50"]["annual_kwh"]
        if claim_kwh <= p75:
            verdict = "Realistic"
            detail = "At or below what 3 in 4 real Odisha systems of this size deliver in this circle."
        elif claim_kwh <= p95:
            verdict = "Optimistic"
            detail = "Only the best ~1 in 4 systems reach this: needs an unshaded, well-tilted roof and good upkeep. Ask the vendor to show a comparable installed site."
        else:
            verdict = "Unrealistic"
            detail = "Higher than 95% of real Odisha systems of this size. Ask for the vendor's generation data before paying."

        implied_pr = claim_kwh / max(capacity_kwp * dist["annual_prior_kwh_kwp"], 1e-9)
        rank_value, rank_label = self._percentile_rank(claim_kwh, pts)
        physics_flag = implied_pr > self.PHYSICS_PR_CEILING

        gen_monthly = self.predict_12_month_generation(circle, division, tariff, phase, capacity_kwp, capacity_kwp)
        vendor_monthly = round(claim_kwh / 12.0, 1)
        monthly_comparison = [
            {
                "month": MONTH_NAMES[i],
                "p10_kwh": gen_monthly["p10"][i],
                "p50_kwh": gen_monthly["p50"][i],
                "p90_kwh": gen_monthly["p90"][i],
                "promised_kwh": vendor_monthly,
            }
            for i in range(12)
        ]

        return {
            "verdict": verdict,
            "detail": detail,
            "claim_basis": claim_basis,
            "claim_annual_kwh": round(claim_kwh, 0),
            "claim_kwh_per_kwp": round(claim_kwh / capacity_kwp, 0),
            "implied_performance_ratio": round(implied_pr, 2),
            "percentile_rank": rank_value,
            "percentile_label": rank_label,
            "vs_median_pct": round((claim_kwh / p50 - 1.0) * 100.0, 0) if p50 else None,
            "physics_flag": physics_flag,
            "physics_note": (
                f"Implied performance ratio {implied_pr:.2f} is above {self.PHYSICS_PR_CEILING:.2f}: "
                "more energy than the public sunshine data says the roof receives."
                if physics_flag else None
            ),
            "distribution": pts,
            "monthly_comparison": monthly_comparison,
            "peer_count": dist["peer_count"],
            "scope": dist["scope"],
            "capacity_kwp": capacity_kwp,
            "method_notes": [
                f"Peers: {dist['peer_count'] if dist['peer_count'] else 'all-Odisha'} real net-metered systems ({dist['scope']}); k-anonymised, no consumer rows served.",
                "P10/P50/P90/P95 come from the measured performance-ratio spread; P25/P75 are interpolated from them.",
                "Annual kWh = performance ratio x public PVGIS/NASA POWER yield x capacity.",
                f"Percentiles are capped at performance ratio {self.PHYSICS_PR_CEILING:.2f} (physical ceiling)."
                + (f" The raw P95 here ({dist['p95_raw_pr']}) exceeded it." if dist["p95_capped_by_physics"] else ""),
                "Roof direction, shade and tilt are not in utility bills, so a good roof can legitimately sit above P50.",
            ],
            "checked_on_tariff": tariff,
        }

    def discom_preview(self, req: dict[str, Any]) -> dict[str, Any]:
        est = self.estimate_household(req)
        p50 = est["scenarios"]["p50"]
        cluster_size = max(1, int(req.get("connections_count", 1)))
        monthly_flow = [
            {
                "month": MONTH_NAMES[i],
                "import_kwh": round(p50["months"][i]["grid_import_kwh"] * cluster_size, 1),
                "export_kwh": round(p50["months"][i]["grid_export_kwh"] * cluster_size, 1),
                "generation_kwh": round(p50["months"][i]["generation_kwh"] * cluster_size, 1),
            }
            for i in range(12)
        ]
        peak_export = max(monthly_flow, key=lambda x: x["export_kwh"])
        exceeds = est["right_sizing"]["exceeds_sanctioned_load"]
        risk_flag = (
            "Load Enhancement Required"
            if exceeds
            else ("Feeder Reverse-Flow Check" if peak_export["export_kwh"] > 450 * cluster_size else "Routine Net-Meter Approval")
        )
        return {
            "circle": req["circle"],
            "division": req["division"],
            "capacity_kwp": req["capacity_kwp"],
            "connections_count": cluster_size,
            "total_capacity_kwp": round(float(req["capacity_kwp"]) * cluster_size, 1),
            "expected_annual_import_kwh": round(p50["annual_import_kwh"] * cluster_size, 0),
            "expected_annual_export_kwh": round(p50["annual_export_kwh"] * cluster_size, 0),
            "daytime_avoided_purchase_kwh": round(p50["annual_generation_kwh"] * cluster_size, 0),
            "peak_export_month": peak_export["month"],
            "peak_export_kwh": peak_export["export_kwh"],
            "exceeds_sanctioned_load": exceeds,
            "risk_flag": risk_flag,
            "monthly_grid_flow": monthly_flow,
            "officer_note": "Advisory estimate only; DISCOM officers retain final net-metering approval authority.",
        }

    def model_proof(self) -> dict[str, Any]:
        return self.val_metrics
