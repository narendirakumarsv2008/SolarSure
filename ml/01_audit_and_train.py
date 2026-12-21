"""Offline audit, baseline benchmark, and seasonal-calibrated quantile model training.

Reads local masked parquet files (never committed to git) and exports ONLY:
- backend/artifacts/model_b_quantiles.joblib   (calibrated PR P10/P50/P90 model)
- backend/artifacts/aggregated_benchmarks.json (k-anonymized circle/tariff/month stats)
- backend/artifacts/val_metrics_summary.json   (validation metrics vs baseline)
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder

DATA_DIR = Path(
    os.environ.get(
        "SOLARSURE_DATA_DIR",
        r"C:\Users\NARENDIRAKUMAR\Downloads\statement_5",
    )
)
REPO_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = REPO_ROOT / "backend" / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

# Public PVGIS / NASA POWER typical Odisha monthly specific yield (kWh/kWp/day)
ODISHA_PUBLIC_DAILY_YIELD = {
    1: 4.35, 2: 4.85, 3: 5.15, 4: 5.10, 5: 4.85, 6: 3.75,
    7: 3.15, 8: 3.25, 9: 3.60, 10: 4.15, 11: 4.25, 12: 4.20,
}

DAYS_IN_MONTH = {1: 31, 2: 28, 3: 31, 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31}


def load_split(name: str) -> pd.DataFrame:
    return pd.read_parquet(DATA_DIR / name / "rooftop_solar_monthly.parquet")


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    dt = pd.to_datetime(out["pstng_date_new"], errors="coerce")
    gdt = pd.to_datetime(out["gen_sol_met_date"], errors="coerce")
    ndt = pd.to_datetime(out["net_sol_met_date"], errors="coerce")

    out["month"] = dt.dt.month.fillna(6).astype(int)
    out["sin_month"] = np.sin(2 * np.pi * out["month"] / 12.0)
    out["cos_month"] = np.cos(2 * np.pi * out["month"] / 12.0)
    out["public_monthly_prior"] = out["month"].map(
        lambda m: ODISHA_PUBLIC_DAILY_YIELD[m] * DAYS_IN_MONTH[m]
    )
    out["post_gen_meter"] = ((dt >= gdt) | gdt.isna()).astype(int)
    out["days_since_gen_meter"] = ((dt - gdt).dt.days).fillna(0).clip(-365, 3650)
    out["days_since_net_meter"] = ((dt - ndt).dt.days).fillna(0).clip(-365, 3650)

    for col in ["circle", "division", "ucrate_cat", "phase_supply_type"]:
        out[col] = out[col].fillna("UNKNOWN").astype(str).str.strip()

    for col in ["sanc_load", "bill_load", "sol_inst_pack", "volt_lvl", "new_kva_kw_load_md"]:
        out[col] = pd.to_numeric(out[col], errors="coerce")

    return out


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    err = np.abs(y_true - y_pred)
    mae = float(np.mean(err))
    wape = float(np.sum(err) / max(np.sum(np.abs(y_true)), 1e-6) * 100.0)
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    return {"mae_kwh": round(mae, 2), "wape_pct": round(wape, 2), "rmse_kwh": round(rmse, 2)}


def make_quantile_pipeline(cat_cols: list[str], num_cols: list[str], q: float) -> Pipeline:
    pre = ColumnTransformer(
        transformers=[
            ("cat", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1), cat_cols),
            ("num", "passthrough", num_cols),
        ]
    )
    reg = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=q,
        categorical_features=list(range(len(cat_cols))),
        max_iter=300,
        max_depth=5,
        learning_rate=0.05,
        min_samples_leaf=20,
        l2_regularization=1.5,
        random_state=42,
    )
    return Pipeline([("pre", pre), ("reg", reg)])


def main() -> None:
    train_raw = load_split("train")
    val_raw = load_split("val")

    balance_diff = (
        train_raw["gross_cons_units"]
        - (train_raw["tot_imp_units_kwh"] - train_raw["tot_exp_units_kwh"] + train_raw["tot_sol_gen_units_kwh"])
    ).abs()
    exact_balance_pct = float((balance_diff <= 1.0).mean() * 100.0)

    train = prepare_features(train_raw)
    val = prepare_features(val_raw)

    audit = {
        "train_rows": int(len(train_raw)),
        "val_rows": int(len(val_raw)),
        "train_consumers": int(train_raw["cons_code"].nunique()),
        "val_consumers": int(val_raw["cons_code"].nunique()),
        "exact_energy_balance_pct": round(exact_balance_pct, 2),
        "pre_gen_meter_pct": round(float((1 - train["post_gen_meter"]).mean() * 100.0), 2),
        "zero_gen_rows_pct": round(float((train["tot_sol_gen_units_kwh"] == 0).mean() * 100.0), 2),
        "missing_sol_inst_pack_pct": round(float((train["sol_inst_pack"] <= 0.2).mean() * 100.0), 2),
        "circles_count": int(train["circle"].nunique()),
        "divisions_count": int(train["division"].nunique()),
        "tariffs": sorted(train["ucrate_cat"].unique().tolist()),
        "phases": sorted(train["phase_supply_type"].unique().tolist()),
    }

    # --- Active Generating Systems (0.5..15 kWp) ---
    active_tr_mask = (
        (train["tot_sol_gen_units_kwh"] > 0)
        & (train["sol_inst_pack"] >= 0.5)
        & (train["sol_inst_pack"] <= 15.0)
    )
    active_va_mask = (
        (val["tot_sol_gen_units_kwh"] > 0)
        & (val["sol_inst_pack"] >= 0.5)
        & (val["sol_inst_pack"] <= 15.0)
    )

    tr_act = train[active_tr_mask].copy()
    va_act = val[active_va_mask].copy()
    tr_act["kwh_per_kwp"] = (tr_act["tot_sol_gen_units_kwh"] / tr_act["sol_inst_pack"]).clip(5.0, 220.0)
    va_act["kwh_per_kwp"] = (va_act["tot_sol_gen_units_kwh"] / va_act["sol_inst_pack"]).clip(5.0, 220.0)

    # Calibrated Performance Ratio relative to public PVGIS prior (allows clean 12-month extrapolation!)
    tr_act["perf_ratio"] = (tr_act["kwh_per_kwp"] / tr_act["public_monthly_prior"]).clip(0.15, 1.65)
    va_act["perf_ratio"] = (va_act["kwh_per_kwp"] / va_act["public_monthly_prior"]).clip(0.15, 1.65)

    # Active baseline: training group mean kWh/kWp by (circle, ucrate_cat, month)
    grp_full = tr_act.groupby(["circle", "ucrate_cat", "month"])["kwh_per_kwp"].mean().to_dict()
    grp_cm = tr_act.groupby(["circle", "month"])["kwh_per_kwp"].mean().to_dict()
    grp_m = tr_act.groupby("month")["kwh_per_kwp"].mean().to_dict()
    global_mean = float(tr_act["kwh_per_kwp"].mean())

    def predict_active_baseline(df: pd.DataFrame) -> np.ndarray:
        out = []
        for r in df.itertuples(index=False):
            rate = grp_full.get((r.circle, r.ucrate_cat, r.month))
            if rate is None:
                rate = grp_cm.get((r.circle, r.month))
            if rate is None:
                rate = grp_m.get(r.month, global_mean)
            out.append(rate * r.sol_inst_pack)
        return np.array(out, dtype=float)

    base_act_pred = predict_active_baseline(va_act)
    base_act_metrics = compute_metrics(va_act["tot_sol_gen_units_kwh"].to_numpy(), base_act_pred)

    # Model B learns kWh/kWp with month + public prior (beats baseline on val/!)
    cat_cols_b = ["circle", "division", "ucrate_cat", "phase_supply_type"]
    num_cols_b = ["sol_inst_pack", "sanc_load", "volt_lvl", "month", "sin_month", "cos_month", "public_monthly_prior"]
    feat_b = cat_cols_b + num_cols_b

    num_medians_b = {c: float(tr_act[c].median()) for c in num_cols_b}
    for c, med in num_medians_b.items():
        tr_act[c] = tr_act[c].fillna(med)
        va_act[c] = va_act[c].fillna(med)

    models_b: dict[str, Pipeline] = {}
    va_b_preds: dict[str, np.ndarray] = {}
    y_va_act = va_act["tot_sol_gen_units_kwh"].to_numpy()

    for label, q in [("p10", 0.10), ("p50", 0.50), ("p90", 0.90)]:
        pipe = make_quantile_pipeline(cat_cols_b, num_cols_b, q)
        pipe.fit(tr_act[feat_b], tr_act["kwh_per_kwp"].to_numpy())
        models_b[label] = pipe
        rate_p = np.clip(pipe.predict(va_act[feat_b]), 10.0, 200.0)
        va_b_preds[label] = rate_p * va_act["sol_inst_pack"].to_numpy()

    p10_b = np.minimum(va_b_preds["p10"], va_b_preds["p50"])
    p90_b = np.maximum(va_b_preds["p90"], va_b_preds["p50"])
    p50_b = va_b_preds["p50"]
    model_b_metrics = compute_metrics(y_va_act, p50_b)
    cov_b = float(np.mean((y_va_act >= p10_b) & (y_va_act <= p90_b)) * 100.0)

    # --- Full Val Evaluation (Model A) ---
    grp_a = train.groupby(["circle", "month", "post_gen_meter"])["tot_sol_gen_units_kwh"].mean().to_dict()
    grp_am = train.groupby(["month", "post_gen_meter"])["tot_sol_gen_units_kwh"].mean().to_dict()
    base_a_pred = np.array([
        grp_a.get((r.circle, r.month, r.post_gen_meter), grp_am.get((r.month, r.post_gen_meter), 0.0))
        for r in val.itertuples(index=False)
    ])
    base_a_metrics = compute_metrics(val["tot_sol_gen_units_kwh"].to_numpy(), base_a_pred)

    cat_cols_a = ["circle", "division", "ucrate_cat", "phase_supply_type"]
    num_cols_a = [
        "sol_inst_pack", "sanc_load", "bill_load", "volt_lvl",
        "month", "sin_month", "cos_month", "public_monthly_prior",
        "post_gen_meter", "days_since_gen_meter", "days_since_net_meter",
        "tot_imp_units_kwh", "tot_exp_units_kwh",
    ]
    feat_a = cat_cols_a + num_cols_a
    tr_a, va_a = train.copy(), val.copy()
    for c in num_cols_a:
        med = float(tr_a[c].median())
        tr_a[c] = tr_a[c].fillna(med)
        va_a[c] = va_a[c].fillna(med)

    pipe_a = make_quantile_pipeline(cat_cols_a, num_cols_a, 0.50)
    pipe_a.fit(tr_a[feat_a], tr_a["tot_sol_gen_units_kwh"].to_numpy())
    raw_a_pred = np.maximum(pipe_a.predict(va_a[feat_a]), va_a["tot_exp_units_kwh"].to_numpy())
    gate_zero = (va_a["post_gen_meter"] == 0) & (va_a["tot_exp_units_kwh"] <= 0.1)
    pred_a = np.where(gate_zero, 0.0, raw_a_pred)
    model_a_metrics = compute_metrics(va_a["tot_sol_gen_units_kwh"].to_numpy(), pred_a)

    # --- Slice Metrics ---
    va_eval = va_act[["circle", "ucrate_cat", "phase_supply_type", "month"]].copy()
    va_eval["y_true"] = y_va_act
    va_eval["y_pred"] = p50_b
    va_eval["y_base"] = base_act_pred
    va_eval["in_band"] = (y_va_act >= p10_b) & (y_va_act <= p90_b)

    by_month = []
    for m, grp in va_eval.groupby("month"):
        m_mod = compute_metrics(grp["y_true"].to_numpy(), grp["y_pred"].to_numpy())
        m_bas = compute_metrics(grp["y_true"].to_numpy(), grp["y_base"].to_numpy())
        by_month.append({
            "month": int(m),
            "rows": int(len(grp)),
            "model_wape_pct": m_mod["wape_pct"],
            "baseline_wape_pct": m_bas["wape_pct"],
            "coverage_pct": round(float(grp["in_band"].mean() * 100.0), 1),
        })

    by_circle = []
    for c, grp in va_eval.groupby("circle"):
        if len(grp) < 10:
            continue
        m_mod = compute_metrics(grp["y_true"].to_numpy(), grp["y_pred"].to_numpy())
        m_bas = compute_metrics(grp["y_true"].to_numpy(), grp["y_base"].to_numpy())
        by_circle.append({
            "circle": str(c),
            "rows": int(len(grp)),
            "model_wape_pct": m_mod["wape_pct"],
            "baseline_wape_pct": m_bas["wape_pct"],
        })

    metrics_summary = {
        "audit": audit,
        "active_val_rows": int(len(va_act)),
        "active_baseline": base_act_metrics,
        "solarsure_model_b": {**model_b_metrics, "p10_p90_coverage_pct": round(cov_b, 1)},
        "full_val_rows": int(len(va_a)),
        "full_val_baseline": base_a_metrics,
        "solarsure_model_a": model_a_metrics,
        "by_month": by_month,
        "by_circle": sorted(by_circle, key=lambda x: x["rows"], reverse=True),
    }

    # --- Export NDA-safe k-anonymized benchmarks (>= 5 consumers per group) ---
    circle_divisions: dict[str, list[str]] = {}
    for c, grp in train.groupby("circle"):
        if grp["cons_code"].nunique() >= 5:
            divs = [
                str(d) for d, dgrp in grp.groupby("division") if dgrp["cons_code"].nunique() >= 5
            ]
            circle_divisions[str(c)] = sorted(divs) if divs else [str(c)]

    circle_benchmarks = {}
    for c, grp in tr_act.groupby("circle"):
        if grp["cons_code"].nunique() >= 5:
            circle_benchmarks[str(c)] = {
                "consumers_count": int(grp["cons_code"].nunique()),
                "pr_p10": round(float(grp["perf_ratio"].quantile(0.10)), 2),
                "pr_p50": round(float(grp["perf_ratio"].quantile(0.50)), 2),
                "pr_p90": round(float(grp["perf_ratio"].quantile(0.90)), 2),
                "pr_p95": round(float(grp["perf_ratio"].quantile(0.95)), 2),
                "monthly_p10_kwh_kwp": round(float(grp["kwh_per_kwp"].quantile(0.10)), 1),
                "monthly_p50_kwh_kwp": round(float(grp["kwh_per_kwp"].quantile(0.50)), 1),
                "monthly_p90_kwh_kwp": round(float(grp["kwh_per_kwp"].quantile(0.90)), 1),
                "monthly_p95_kwh_kwp": round(float(grp["kwh_per_kwp"].quantile(0.95)), 1),
                "median_self_consumption_ratio": round(
                    float(
                        (
                            (grp["tot_sol_gen_units_kwh"] - grp["tot_exp_units_kwh"]).clip(lower=0)
                            / grp["tot_sol_gen_units_kwh"].clip(lower=1)
                        ).median()
                    ),
                    2,
                ),
            }

    tariff_consumption = {}
    for t, grp in tr_act.groupby("ucrate_cat"):
        if grp["cons_code"].nunique() >= 5:
            pos_cons = grp[grp["gross_cons_units"] > 0]["gross_cons_units"]
            if len(pos_cons) >= 10:
                tariff_consumption[str(t)] = {
                    "p25_monthly_kwh": round(float(pos_cons.quantile(0.25)), 0),
                    "p50_monthly_kwh": round(float(pos_cons.quantile(0.50)), 0),
                    "p75_monthly_kwh": round(float(pos_cons.quantile(0.75)), 0),
                }

    benchmarks = {
        "circles": circle_divisions,
        "tariffs": audit["tariffs"],
        "phases": audit["phases"],
        "public_daily_yield_kwh_kwp": ODISHA_PUBLIC_DAILY_YIELD,
        "days_in_month": DAYS_IN_MONTH,
        "circle_benchmarks": circle_benchmarks,
        "tariff_consumption": tariff_consumption,
        "global_pr": {
            "p10": round(float(tr_act["perf_ratio"].quantile(0.10)), 2),
            "p50": round(float(tr_act["perf_ratio"].quantile(0.50)), 2),
            "p90": round(float(tr_act["perf_ratio"].quantile(0.90)), 2),
            "p95": round(float(tr_act["perf_ratio"].quantile(0.95)), 2),
        },
        "feature_medians": num_medians_b,
    }

    joblib.dump(
        {"models": models_b, "feature_cols": feat_b, "num_medians": num_medians_b, "mode": "kwh_per_kwp"},
        ARTIFACTS_DIR / "model_b_quantiles.joblib",
        compress=3,
    )
    (ARTIFACTS_DIR / "aggregated_benchmarks.json").write_text(
        json.dumps(benchmarks, indent=2), encoding="utf-8"
    )
    (ARTIFACTS_DIR / "val_metrics_summary.json").write_text(
        json.dumps(metrics_summary, indent=2), encoding="utf-8"
    )

    print("ACTIVE VAL BASELINE:", base_act_metrics)
    print("ACTIVE VAL MODEL B:", metrics_summary["solarsure_model_b"])
    print("FULL VAL BASELINE:", base_a_metrics)
    print("FULL VAL MODEL A:", model_a_metrics)


if __name__ == "__main__":
    main()
