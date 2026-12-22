"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BadgeIndianRupee,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  Leaf,
  MapPin,
  Printer,
  SlidersHorizontal,
  Sun,
  Zap,
} from "lucide-react";
import { runEstimate } from "@/lib/api";
import type { EstimateResponse, MetadataResponse } from "@/types/solarsure";
import QuantileCharts from "./QuantileCharts";

interface CalculatorTabProps {
  metadata: MetadataResponse;
  onJumpToQuoteCheck?: (circle: string, division: string, capacityKwp: number) => void;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const PRESETS = [
  { label: "1 kWp Starter Home", capacity: 1.0, sancLoad: 1.5, avgKwh: 120, quote: 65000 },
  { label: "3 kWp PM Surya Ghar", capacity: 3.0, sancLoad: 3.0, avgKwh: 280, quote: 190000 },
  { label: "5 kWp Large Home", capacity: 5.0, sancLoad: 5.0, avgKwh: 480, quote: 280000 },
];

const formatINR = (val: number) => `₹${Math.round(val).toLocaleString("en-IN")}`;

export default function CalculatorTab({ metadata, onJumpToQuoteCheck }: CalculatorTabProps) {
  const circleNames = useMemo(() => Object.keys(metadata.circles), [metadata.circles]);

  const [circle, setCircle] = useState<string>(circleNames[0] || "Electrical Circle - I ,Bhubaneswar");
  const divisionsForCircle = useMemo(
    () => metadata.circles[circle] || [],
    [metadata.circles, circle]
  );
  const [division, setDivision] = useState<string>(divisionsForCircle[0] || "");
  const [tariff, setTariff] = useState<string>("DOM_OTH");
  const [phase, setPhase] = useState<string>("1Ph");
  const [capacityKwp, setCapacityKwp] = useState<number>(3.0);
  const [sancLoadKw, setSancLoadKw] = useState<number>(3.0);

  const [billMode, setBillMode] = useState<"simple" | "12months">("simple");
  const [avgMonthlyKwh, setAvgMonthlyKwh] = useState<number>(280);
  const [monthlyBills, setMonthlyBills] = useState<number[]>([
    240, 250, 280, 315, 335, 315, 290, 285, 280, 270, 250, 240,
  ]);
  const [customQuoteInr, setCustomQuoteInr] = useState<string>("190000");

  const [result, setResult] = useState<EstimateResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showTable, setShowTable] = useState<boolean>(false);

  // Sync division when circle changes
  useEffect(() => {
    if (divisionsForCircle.length > 0 && !divisionsForCircle.includes(division)) {
      setDivision(divisionsForCircle[0]);
    }
  }, [divisionsForCircle, division]);

  // Debounced live calculation whenever inputs change
  useEffect(() => {
    if (!circle || !division) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const parsedQuote = Number(customQuoteInr);
        const data = await runEstimate({
          circle,
          division,
          tariff,
          phase,
          capacity_kwp: capacityKwp,
          sanc_load_kw: sancLoadKw,
          ...(billMode === "12months"
            ? { monthly_consumption_kwh: monthlyBills }
            : { avg_monthly_kwh: avgMonthlyKwh }),
          ...(parsedQuote >= 10000 ? { quote_cost_inr: parsedQuote } : {}),
        });
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not run calculation");
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [circle, division, tariff, phase, capacityKwp, sancLoadKw, billMode, avgMonthlyKwh, monthlyBills, customQuoteInr]);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setCapacityKwp(p.capacity);
    setSancLoadKw(p.sancLoad);
    setBillMode("simple");
    setAvgMonthlyKwh(p.avgKwh);
    setCustomQuoteInr(String(p.quote));
    setTariff("DOM_OTH");
  };

  const selectedTariffMeta = metadata.tariffs.find((t) => t.code === tariff);
  const circlePeerMeta = metadata.circle_benchmarks[circle];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-solar-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-grid-600/20 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-solar-400/30 bg-solar-500/10 px-3 py-1 text-xs font-semibold text-solar-300">
              <Sun className="h-3.5 w-3.5" />
              Odisha Honest Rooftop Solar Estimator · Plain-Python Bill Math
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Know what rooftop solar will <span className="text-solar-400">really save</span> — before you sign a quote.
            </h1>
            <p className="text-sm text-slate-300">
              Instead of a single optimistic seller number, SolarSure predicts your{" "}
              <span className="font-semibold text-white">P10–P90 generation range</span> learned from real Odisha solar bills
              and computes every rupee on your exact tariff slab.
            </p>
          </div>

          {/* 1-Click Demo Presets */}
          <div className="flex flex-col gap-1.5 no-print">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Odisha Presets
            </span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    capacityKwp === p.capacity && avgMonthlyKwh === p.avgKwh
                      ? "border-solar-400 bg-solar-400 text-navy-950 shadow-sm"
                      : "border-white/20 bg-white/5 text-slate-200 hover:border-solar-400/60 hover:bg-white/10"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT PANEL: Configurator */}
        <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-solar-600" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                1. Your Connection & System
              </h2>
            </div>
            {circlePeerMeta && (
              <span className="rounded-full bg-grid-50 px-2.5 py-0.5 text-[11px] font-semibold text-grid-700">
                {circlePeerMeta.consumers_count} local solar peers
              </span>
            )}
          </div>

          {/* Location */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-solar-600" /> Odisha Electrical Circle
              </label>
              <select
                value={circle}
                onChange={(e) => setCircle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-navy-900 focus:border-solar-500 focus:bg-white focus:outline-none"
              >
                {circleNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">DISCOM Division</label>
              <select
                value={division}
                onChange={(e) => setDivision(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-navy-900 focus:border-solar-500 focus:bg-white focus:outline-none"
              >
                {divisionsForCircle.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tariff & Phase */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tariff Category</label>
              <select
                value={tariff}
                onChange={(e) => setTariff(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-navy-900 focus:border-solar-500 focus:bg-white focus:outline-none"
              >
                {metadata.tariffs.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
              {selectedTariffMeta && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {selectedTariffMeta.subsidy_eligible
                    ? "Eligible for PM Surya Ghar central subsidy (up to ₹78,000)."
                    : "Commercial/HT tariff: central residential subsidy does not apply."}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Supply Phase</label>
              <div className="grid grid-cols-3 gap-2">
                {metadata.phases.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setPhase(ph)}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      phase === ph
                        ? "border-navy-900 bg-navy-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {ph}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Capacity & Sanctioned Load Sliders */}
          <div className="space-y-4 rounded-xl bg-slate-50 p-3.5 border border-slate-200/70">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Planned Solar Size</label>
                <span className="rounded-lg bg-solar-100 px-2 py-0.5 text-sm font-extrabold text-solar-600 tabular-nums">
                  {capacityKwp.toFixed(1)} kWp
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={capacityKwp}
                onChange={(e) => setCapacityKwp(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>1 kWp</span>
                <span>3 kWp (Max Subsidy)</span>
                <span>10 kWp</span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Sanctioned Load</label>
                <span className="rounded-lg bg-slate-200/70 px-2 py-0.5 text-sm font-bold text-navy-900 tabular-nums">
                  {sancLoadKw.toFixed(1)} kW
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={sancLoadKw}
                onChange={(e) => setSancLoadKw(Number(e.target.value))}
                className="w-full accent-navy-900"
              />
            </div>
          </div>

          {/* Consumption Input (Simple vs Last 12 Bills) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Monthly Electricity Usage</label>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setBillMode("simple")}
                  className={`rounded-md px-2 py-1 ${
                    billMode === "simple" ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Avg kWh
                </button>
                <button
                  type="button"
                  onClick={() => setBillMode("12months")}
                  className={`rounded-md px-2 py-1 ${
                    billMode === "12months" ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Last 12 Bills
                </button>
              </div>
            </div>

            {billMode === "simple" ? (
              <div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={20}
                    max={10000}
                    step={10}
                    value={avgMonthlyKwh}
                    onChange={(e) => setAvgMonthlyKwh(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-navy-900 tabular-nums focus:border-solar-500 focus:bg-white focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-slate-500">kWh/mo</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Tip: A ₹1,500 domestic bill in Odisha is roughly ~280–300 kWh/month.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {MONTH_NAMES.map((m, idx) => (
                  <div key={m} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
                    <span className="block text-[10px] font-semibold text-slate-500">{m}</span>
                    <input
                      type="number"
                      min={0}
                      value={monthlyBills[idx]}
                      onChange={(e) => {
                        const next = [...monthlyBills];
                        next[idx] = Math.max(0, Number(e.target.value));
                        setMonthlyBills(next);
                      }}
                      className="w-full bg-transparent text-xs font-bold text-navy-900 tabular-nums focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Vendor Quote Cost */}
          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Turnkey Quote Cost (Optional)</span>
              <span className="text-[11px] font-normal text-slate-400">Default ~₹1.9L for 3 kWp</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-sm font-bold text-slate-500">₹</span>
              <input
                type="number"
                min={10000}
                step={5000}
                value={customQuoteInr}
                onChange={(e) => setCustomQuoteInr(e.target.value)}
                placeholder="Auto benchmark"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-7 pr-3 text-sm font-bold text-navy-900 tabular-nums focus:border-solar-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </aside>

        {/* RIGHT PANEL: Honest Decision Dashboard */}
        <main className="space-y-5 lg:col-span-8">
          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <>
              {/* Top 3 Honest-Range KPI Cards */}
              <div className={`grid grid-cols-1 gap-4 sm:grid-cols-3 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                {/* Card 1: Annual Generation */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Expected Generation
                    </span>
                    <Zap className="h-4 w-4 text-solar-500" />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-navy-900 tabular-nums">
                      {Math.round(result.scenarios.p50.annual_generation_kwh).toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">kWh/yr (P50)</span>
                  </div>
                  <div className="mt-2 inline-flex items-center rounded-lg bg-solar-50 px-2.5 py-1 text-xs font-semibold text-solar-600 tabular-nums">
                    Range: {Math.round(result.scenarios.p10.annual_generation_kwh).toLocaleString("en-IN")} –{" "}
                    {Math.round(result.scenarios.p90.annual_generation_kwh).toLocaleString("en-IN")} kWh
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    ~{(result.scenarios.p50.annual_generation_kwh / 365 / result.inputs_summary.capacity_kwp).toFixed(2)}{" "}
                    kWh/kWp/day real Odisha yield
                  </p>
                </div>

                {/* Card 2: Annual Savings */}
                <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-white to-grid-50/60 p-5 shadow-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-grid-700">
                      Annual Bill Benefit
                    </span>
                    <BadgeIndianRupee className="h-4 w-4 text-grid-700" />
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-grid-700 tabular-nums">
                      {formatINR(result.financials.annual_savings_p50_inr)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">/ yr</span>
                  </div>
                  <div className="mt-2 inline-flex items-center rounded-lg bg-grid-100/70 px-2.5 py-1 text-xs font-semibold text-grid-700 tabular-nums">
                    P10–P90: {formatINR(result.financials.annual_savings_p10_inr)} –{" "}
                    {formatINR(result.financials.annual_savings_p90_inr)}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-600 tabular-nums">
                    Avg monthly bill drops {formatINR(result.scenarios.p50.annual_pre_solar_bill_inr / 12)} →{" "}
                    <span className="font-bold text-navy-900">
                      {formatINR(result.scenarios.p50.annual_post_solar_bill_inr / 12)}
                    </span>
                  </p>
                </div>

                {/* Card 3: Net Cost & Payback */}
                <div className="rounded-2xl border border-slate-200 bg-navy-900 p-5 text-white shadow-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Net Cost & Payback
                    </span>
                    <Leaf className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-solar-400 tabular-nums">
                      {result.financials.payback_p50_years ? `~${result.financials.payback_p50_years} yrs` : "N/A"}
                    </span>
                    <span className="text-xs text-slate-300 tabular-nums">
                      ({result.financials.payback_p90_years}–{result.financials.payback_p10_years} yrs)
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-slate-200 tabular-nums">
                    Net cost: <span className="font-bold text-white">{formatINR(result.financials.net_cost_inr)}</span>{" "}
                    <span className="text-emerald-300">
                      (−{formatINR(result.financials.pm_surya_ghar_subsidy_inr)} subsidy)
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-300 tabular-nums">
                    Offsets ~{Math.round(result.scenarios.p50.annual_co2_offset_kg).toLocaleString("en-IN")} kg CO₂/year
                  </p>
                </div>
              </div>

              {/* Charts */}
              <QuantileCharts data={result.chart_series} />

              {/* Subsidy Waterfall + Right-Size & Why This Range */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Why This Range + Right-Sizing */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                      <Info className="h-4 w-4 text-solar-600" />
                      Why this range & right-size check
                    </h3>
                    <span className="rounded-full bg-navy-900/5 px-2.5 py-0.5 text-xs font-bold text-navy-900 tabular-nums">
                      Suggested: {result.right_sizing.recommended_kwp.toFixed(1)} kWp
                    </span>
                  </div>

                  {result.right_sizing.exceeds_sanctioned_load && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <span>{result.right_sizing.notes[0]}</span>
                    </div>
                  )}

                  <ul className="space-y-2 text-xs text-slate-600">
                    {!result.right_sizing.exceeds_sanctioned_load &&
                      result.right_sizing.notes.map((n, i) => (
                        <li key={`rs-${i}`} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-grid-700 mt-0.5" />
                          <span className="font-medium text-navy-900">{n}</span>
                        </li>
                      ))}
                    {result.reasons.map((r, i) => (
                      <li key={`why-${i}`} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-solar-500" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Subsidy & Cost Breakdown + Next Steps */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="mb-3 text-sm font-bold text-navy-900">
                      PM Surya Ghar Subsidy & Plain-Python Cost Math
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Turnkey system cost ({result.financials.cost_source})</span>
                        <span className="font-bold text-navy-900 tabular-nums">
                          {formatINR(result.financials.gross_cost_inr)}
                        </span>
                      </div>
                      <div className="flex justify-between text-grid-700">
                        <span>PM Surya Ghar central subsidy</span>
                        <span className="font-bold tabular-nums">
                          − {formatINR(result.financials.pm_surya_ghar_subsidy_inr)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-extrabold text-navy-900">
                        <span>Net out-of-pocket cost</span>
                        <span className="tabular-nums">{formatINR(result.financials.net_cost_inr)}</span>
                      </div>
                      {result.scenarios.p50.year_end_export_credit_inr > 0 && (
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span>Includes P50 year-end net export credit (₹2.50/kWh)</span>
                          <span className="font-semibold tabular-nums">
                            {formatINR(result.scenarios.p50.year_end_export_credit_inr)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Next Step CTAs */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 no-print">
                    <div className="flex flex-wrap gap-2">
                      <a
                        href="https://pmsuryaghar.gov.in"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-solar-500 px-3.5 py-2 text-xs font-bold text-navy-950 transition hover:bg-solar-400"
                      >
                        Apply on pmsuryaghar.gov.in
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {onJumpToQuoteCheck && (
                        <button
                          type="button"
                          onClick={() => onJumpToQuoteCheck(circle, division, capacityKwp)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-navy-800"
                        >
                          Check Vendor Quote
                          <ArrowRight className="h-3.5 w-3.5 text-solar-400" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Report
                    </button>
                  </div>
                </div>
              </div>

              {/* Expandable 12-Month Exact Bill Ledger */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTable((prev) => !prev)}
                  className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50 transition"
                >
                  <div>
                    <span className="text-sm font-bold text-navy-900">
                      12-Month Plain-Python Bill Ledger (P50 Scenario)
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      Audit every kWh of import, export, and rupee savings
                    </span>
                  </div>
                  {showTable ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </button>

                {showTable && (
                  <div className="overflow-x-auto border-t border-slate-100">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">Month</th>
                          <th className="px-3 py-2.5 text-right">Usage</th>
                          <th className="px-3 py-2.5 text-right">Gen (P50)</th>
                          <th className="px-3 py-2.5 text-right">Self-Used</th>
                          <th className="px-3 py-2.5 text-right">Import</th>
                          <th className="px-3 py-2.5 text-right">Export</th>
                          <th className="px-3 py-2.5 text-right">Before ₹</th>
                          <th className="px-3 py-2.5 text-right">After ₹</th>
                          <th className="px-4 py-2.5 text-right text-grid-700">Saved ₹</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {result.scenarios.p50.months.map((m, i) => (
                          <tr key={m.month} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2 font-semibold text-navy-900">{MONTH_NAMES[i]}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{m.consumption_kwh}</td>
                            <td className="px-3 py-2 text-right font-semibold text-solar-600">{m.generation_kwh}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{m.self_consumed_kwh}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{m.grid_import_kwh}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{m.grid_export_kwh}</td>
                            <td className="px-3 py-2 text-right text-slate-500">{formatINR(m.pre_solar_bill_inr)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-navy-900">
                              {formatINR(m.post_solar_bill_inr)}
                            </td>
                            <td className="px-4 py-2 text-right font-bold text-grid-700">
                              {formatINR(m.monthly_savings_inr)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Honest Assumptions & Limits Footer */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-100/70 px-5 py-3.5 text-xs text-slate-600">
                <p className="font-bold text-navy-900 mb-1 flex items-center gap-1.5">
                  <ArrowRight className="h-3.5 w-3.5 text-solar-600" />
                  Honest assumptions & boundaries
                </p>
                <p>{result.disclaimers.join(" • ")}</p>
              </div>
            </>
          ) : (
            <div className="flex h-96 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-sm text-slate-500">
              Computing calibrated Odisha solar range...
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
