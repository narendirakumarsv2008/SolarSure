"""Deterministic Odisha rooftop solar bill, subsidy, and payback engine.

Plain Python only ("no AI in the maths"): every rupee figure is reproducible
and paired with its explicit tariff and subsidy assumptions.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class TariffRule:
    code: str
    label: str
    slabs: tuple[tuple[float, float], ...]  # (upper_kwh_bound, rate_inr_per_kwh)
    fixed_charge_per_kw: float
    export_credit_rate: float
    eligible_for_residential_subsidy: bool


TARIFF_RULES: dict[str, TariffRule] = {
    "DOM_OTH": TariffRule(
        code="DOM_OTH",
        label="Domestic (DOM_OTH)",
        slabs=((50.0, 3.00), (200.0, 4.80), (400.0, 5.80), (float("inf"), 6.20)),
        fixed_charge_per_kw=20.0,
        export_credit_rate=2.50,
        eligible_for_residential_subsidy=True,
    ),
    "LT_GENPRPS": TariffRule(
        code="LT_GENPRPS",
        label="LT General Purpose (Commercial)",
        slabs=((100.0, 5.60), (300.0, 6.40), (float("inf"), 7.00)),
        fixed_charge_per_kw=40.0,
        export_credit_rate=2.50,
        eligible_for_residential_subsidy=False,
    ),
    "LT_SPBLPRS": TariffRule(
        code="LT_SPBLPRS",
        label="LT Specified Public Purpose",
        slabs=((float("inf"), 5.70),),
        fixed_charge_per_kw=35.0,
        export_credit_rate=2.50,
        eligible_for_residential_subsidy=False,
    ),
    "HTGNPR>110": TariffRule(
        code="HTGNPR>110",
        label="HT General Purpose (>110 kVA)",
        slabs=((float("inf"), 5.90),),
        fixed_charge_per_kw=250.0,
        export_credit_rate=2.50,
        eligible_for_residential_subsidy=False,
    ),
}


def compute_energy_charge(units_kwh: float, slabs: tuple[tuple[float, float], ...]) -> float:
    """Compute progressive slab energy charges in INR for a given monthly consumption."""
    if units_kwh <= 0:
        return 0.0
    remaining = float(units_kwh)
    prev_bound = 0.0
    total = 0.0
    for bound, rate in slabs:
        span = bound - prev_bound
        billable = min(remaining, span)
        if billable > 0:
            total += billable * rate
            remaining -= billable
        prev_bound = bound
        if remaining <= 0:
            break
    return total


def compute_pm_surya_ghar_subsidy(capacity_kwp: float, tariff_code: str) -> float:
    """Official PM Surya Ghar central subsidy schedule for residential consumers."""
    rule = TARIFF_RULES.get(tariff_code, TARIFF_RULES["DOM_OTH"])
    if not rule.eligible_for_residential_subsidy or capacity_kwp <= 0:
        return 0.0
    if capacity_kwp <= 2.0:
        return round(capacity_kwp * 30000.0, 0)
    if capacity_kwp < 3.0:
        return round(60000.0 + (capacity_kwp - 2.0) * 18000.0, 0)
    return 78000.0


def default_benchmark_cost_inr(capacity_kwp: float) -> float:
    """Indicative Odisha turnkey rooftop solar cost (INR) before subsidy."""
    if capacity_kwp <= 2.0:
        return round(capacity_kwp * 65000.0, 0)
    if capacity_kwp <= 5.0:
        return round(capacity_kwp * 63333.0, -2)  # ~1.90 lakh for 3 kWp
    return round(capacity_kwp * 56000.0, -2)


def simulate_monthly_bill(
    consumption_kwh: float,
    generation_kwh: float,
    sanc_load_kw: float,
    tariff_code: str,
    phase: str,
    self_consumption_ratio: float,
    banked_credit_kwh: float = 0.0,
) -> dict[str, float]:
    """Simulate a single month's net-metered Odisha electricity bill."""
    rule = TARIFF_RULES.get(tariff_code, TARIFF_RULES["DOM_OTH"])
    phase_fixed_mult = 1.25 if phase == "3Ph" and tariff_code == "DOM_OTH" else 1.0
    fixed_charge = max(1.0, sanc_load_kw) * rule.fixed_charge_per_kw * phase_fixed_mult

    pre_solar_energy = compute_energy_charge(consumption_kwh, rule.slabs)
    pre_solar_bill = round(pre_solar_energy + fixed_charge, 2)

    # Physical rooftop balance: self-consumed solar directly avoids daytime grid import
    self_consumed = min(consumption_kwh, generation_kwh * self_consumption_ratio)
    grid_import = max(0.0, consumption_kwh - self_consumed)
    grid_export = max(0.0, generation_kwh - self_consumed)

    # Net-metering offset with rolling banked kWh credit
    available_credit = grid_export + banked_credit_kwh
    net_billed_units = max(0.0, grid_import - available_credit)
    new_banked_credit = max(0.0, available_credit - grid_import)

    post_solar_energy = compute_energy_charge(net_billed_units, rule.slabs)
    post_solar_bill = round(post_solar_energy + fixed_charge, 2)
    savings = round(max(0.0, pre_solar_bill - post_solar_bill), 2)

    return {
        "consumption_kwh": round(consumption_kwh, 1),
        "generation_kwh": round(generation_kwh, 1),
        "self_consumed_kwh": round(self_consumed, 1),
        "grid_import_kwh": round(grid_import, 1),
        "grid_export_kwh": round(grid_export, 1),
        "net_billed_kwh": round(net_billed_units, 1),
        "banked_credit_kwh": round(new_banked_credit, 1),
        "pre_solar_bill_inr": pre_solar_bill,
        "post_solar_bill_inr": post_solar_bill,
        "monthly_savings_inr": savings,
    }


def simulate_annual_scenario(
    monthly_consumption: list[float],
    monthly_generation: list[float],
    sanc_load_kw: float,
    tariff_code: str,
    phase: str,
    self_consumption_ratio: float,
    net_system_cost_inr: float,
) -> dict[str, object]:
    """Run 12 consecutive monthly net-metering bills with year-end surplus settlement."""
    rule = TARIFF_RULES.get(tariff_code, TARIFF_RULES["DOM_OTH"])
    banked = 0.0
    months_out = []
    for m_idx in range(12):
        res = simulate_monthly_bill(
            consumption_kwh=monthly_consumption[m_idx],
            generation_kwh=monthly_generation[m_idx],
            sanc_load_kw=sanc_load_kw,
            tariff_code=tariff_code,
            phase=phase,
            self_consumption_ratio=self_consumption_ratio,
            banked_credit_kwh=banked,
        )
        banked = res["banked_credit_kwh"]
        months_out.append({"month": m_idx + 1, **res})

    # Settle remaining year-end banked export at APPC-style export credit
    year_end_export_credit = round(banked * rule.export_credit_rate, 2)
    raw_post_sum = sum(m["post_solar_bill_inr"] for m in months_out)
    annual_pre_bill = round(sum(m["pre_solar_bill_inr"] for m in months_out), 0)
    annual_post_bill = round(max(0.0, raw_post_sum - year_end_export_credit), 0)
    # Total annual financial benefit includes surplus export credit earned beyond zero bill
    annual_savings = round(max(0.0, annual_pre_bill - (raw_post_sum - year_end_export_credit)), 0)

    payback_years = round(net_system_cost_inr / annual_savings, 1) if annual_savings > 100 else None
    co2_offset_kg = round(sum(monthly_generation) * 0.82, 0)  # CEA India grid emission factor ~0.82 kg/kWh

    return {
        "months": months_out,
        "annual_generation_kwh": round(sum(monthly_generation), 0),
        "annual_consumption_kwh": round(sum(monthly_consumption), 0),
        "annual_import_kwh": round(sum(m["grid_import_kwh"] for m in months_out), 0),
        "annual_export_kwh": round(sum(m["grid_export_kwh"] for m in months_out), 0),
        "annual_pre_solar_bill_inr": annual_pre_bill,
        "annual_post_solar_bill_inr": annual_post_bill,
        "year_end_export_credit_inr": year_end_export_credit,
        "annual_savings_inr": annual_savings,
        "payback_years": payback_years,
        "annual_co2_offset_kg": co2_offset_kg,
    }


def right_size_advice(
    avg_monthly_consumption_kwh: float,
    planned_capacity_kwp: float,
    sanc_load_kw: float,
    avg_monthly_yield_per_kwp: float,
) -> dict[str, object]:
    """Recommend right-sized kWp capacity and flag sanctioned-load constraints."""
    eff_yield = max(60.0, avg_monthly_yield_per_kwp)
    ideal_kwp = round(max(1.0, min(10.0, avg_monthly_consumption_kwh / eff_yield)) * 2) / 2  # nearest 0.5 kWp

    notes: list[str] = []
    if planned_capacity_kwp > sanc_load_kw:
        notes.append(
            f"Planned {planned_capacity_kwp:.1f} kWp exceeds sanctioned load ({sanc_load_kw:.1f} kW); DISCOM load enhancement may be required."
        )
    if planned_capacity_kwp > ideal_kwp + 1.0:
        notes.append(
            f"At ~{avg_monthly_consumption_kwh:.0f} kWh/month usage, {ideal_kwp:.1f} kWp covers most demand; {planned_capacity_kwp:.1f} kWp will export heavily at lower export credit."
        )
    elif planned_capacity_kwp + 1.0 < ideal_kwp:
        notes.append(
            f"Your usage (~{avg_monthly_consumption_kwh:.0f} kWh/month) could support up to {ideal_kwp:.1f} kWp for faster high-slab savings."
        )
    else:
        notes.append(
            f"{planned_capacity_kwp:.1f} kWp is well-matched to ~{avg_monthly_consumption_kwh:.0f} kWh/month consumption and {sanc_load_kw:.1f} kW load."
        )

    return {
        "recommended_kwp": ideal_kwp,
        "exceeds_sanctioned_load": planned_capacity_kwp > sanc_load_kw,
        "notes": notes,
    }
