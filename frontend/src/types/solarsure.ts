export interface TariffOption {
  code: string;
  label: string;
  subsidy_eligible: boolean;
}

export interface CircleBenchmark {
  consumers_count: number;
  pr_p10: number;
  pr_p50: number;
  pr_p90: number;
  pr_p95: number;
  monthly_p10_kwh_kwp: number;
  monthly_p50_kwh_kwp: number;
  monthly_p90_kwh_kwp: number;
  monthly_p95_kwh_kwp: number;
  median_self_consumption_ratio: number;
}

export interface MetadataResponse {
  circles: Record<string, string[]>;
  tariffs: TariffOption[];
  phases: string[];
  circle_benchmarks: Record<string, CircleBenchmark>;
  tariff_consumption: Record<
    string,
    { p25_monthly_kwh: number; p50_monthly_kwh: number; p75_monthly_kwh: number }
  >;
  public_daily_yield_kwh_kwp: Record<string, number>;
}

export interface MonthBillDetail {
  month: number;
  consumption_kwh: number;
  generation_kwh: number;
  self_consumed_kwh: number;
  grid_import_kwh: number;
  grid_export_kwh: number;
  net_billed_kwh: number;
  banked_credit_kwh: number;
  pre_solar_bill_inr: number;
  post_solar_bill_inr: number;
  monthly_savings_inr: number;
}

export interface ScenarioSummary {
  months: MonthBillDetail[];
  annual_generation_kwh: number;
  annual_consumption_kwh: number;
  annual_import_kwh: number;
  annual_export_kwh: number;
  annual_pre_solar_bill_inr: number;
  annual_post_solar_bill_inr: number;
  year_end_export_credit_inr: number;
  annual_savings_inr: number;
  payback_years: number | null;
  annual_co2_offset_kg: number;
}

export interface ChartPoint {
  month: string;
  p10_kwh: number;
  p50_kwh: number;
  p90_kwh: number;
  consumption_kwh: number;
  pre_bill_inr: number;
  post_bill_p50_inr: number;
  savings_p50_inr: number;
}

export interface EstimateResponse {
  inputs_summary: {
    circle: string;
    division: string;
    tariff: string;
    phase: string;
    capacity_kwp: number;
    sanc_load_kw: number;
    consumption_source: string;
    self_consumption_ratio: number;
  };
  financials: {
    gross_cost_inr: number;
    cost_source: string;
    pm_surya_ghar_subsidy_inr: number;
    net_cost_inr: number;
    annual_savings_p10_inr: number;
    annual_savings_p50_inr: number;
    annual_savings_p90_inr: number;
    payback_p10_years: number | null;
    payback_p50_years: number | null;
    payback_p90_years: number | null;
  };
  scenarios: {
    p10: ScenarioSummary;
    p50: ScenarioSummary;
    p90: ScenarioSummary;
  };
  chart_series: ChartPoint[];
  right_sizing: {
    recommended_kwp: number;
    exceeds_sanctioned_load: boolean;
    notes: string[];
  };
  reasons: string[];
  disclaimers: string[];
}

export interface EstimatePayload {
  circle: string;
  division: string;
  tariff: string;
  phase: string;
  capacity_kwp: number;
  sanc_load_kw: number;
  avg_monthly_kwh?: number;
  monthly_consumption_kwh?: number[];
  quote_cost_inr?: number;
}

export interface QuoteCheckPayload {
  circle: string;
  division: string;
  tariff?: string;
  phase?: string;
  capacity_kwp: number;
  promised_annual_kwh: number;
}

export interface QuoteCheckResponse {
  verdict: "Realistic" | "Optimistic" | "Unrealistic";
  detail: string;
  circle: string;
  division: string;
  capacity_kwp: number;
  promised_annual_kwh: number;
  delta_vs_p50_pct: number;
  promised_daily_yield: number;
  p50_daily_yield: number;
  p10_annual_kwh: number;
  p50_annual_kwh: number;
  p90_annual_kwh: number;
  p95_annual_kwh: number;
  monthly_comparison: {
    month: string;
    p10_kwh: number;
    p50_kwh: number;
    p90_kwh: number;
    promised_kwh: number;
  }[];
}

export interface DiscomPreviewPayload extends EstimatePayload {
  connections_count: number;
}

export interface DiscomPreviewResponse {
  circle: string;
  division: string;
  capacity_kwp: number;
  connections_count: number;
  total_capacity_kwp: number;
  expected_annual_import_kwh: number;
  expected_annual_export_kwh: number;
  daytime_avoided_purchase_kwh: number;
  peak_export_month: string;
  peak_export_kwh: number;
  exceeds_sanctioned_load: boolean;
  risk_flag: string;
  monthly_grid_flow: {
    month: string;
    import_kwh: number;
    export_kwh: number;
    generation_kwh: number;
  }[];
  officer_note: string;
}

export interface ModelProofResponse {
  audit: {
    train_rows: number;
    val_rows: number;
    train_consumers: number;
    val_consumers: number;
    exact_energy_balance_pct: number;
    pre_gen_meter_pct: number;
    zero_gen_rows_pct: number;
    missing_sol_inst_pack_pct: number;
    circles_count: number;
    divisions_count: number;
    tariffs: string[];
    phases: string[];
  };
  active_val_rows: number;
  active_baseline: { mae_kwh: number; wape_pct: number; rmse_kwh: number };
  solarsure_model_b: {
    mae_kwh: number;
    wape_pct: number;
    rmse_kwh: number;
    p10_p90_coverage_pct: number;
  };
  full_val_rows: number;
  full_val_baseline: { mae_kwh: number; wape_pct: number; rmse_kwh: number };
  solarsure_model_a: { mae_kwh: number; wape_pct: number; rmse_kwh: number };
  by_month: {
    month: number;
    rows: number;
    model_wape_pct: number;
    baseline_wape_pct: number;
    coverage_pct: number;
  }[];
  by_circle: {
    circle: string;
    rows: number;
    model_wape_pct: number;
    baseline_wape_pct: number;
  }[];
}
