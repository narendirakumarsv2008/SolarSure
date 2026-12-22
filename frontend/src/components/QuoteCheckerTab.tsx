"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { runQuoteCheck } from "@/lib/api";
import type { MetadataResponse, QuoteCheckResponse } from "@/types/solarsure";

interface QuoteCheckerTabProps {
  metadata: MetadataResponse;
  initialCircle?: string;
  initialDivision?: string;
  initialCapacity?: number;
}

const QUOTE_PRESETS = [
  { label: "Honest Quote (3,900 kWh/yr)", capacity: 3.0, kwh: 3900 },
  { label: "Optimistic Pitch (5,200 kWh/yr)", capacity: 3.0, kwh: 5200 },
  { label: "Inflated Claim (6,800 kWh/yr)", capacity: 3.0, kwh: 6800 },
];

export default function QuoteCheckerTab({
  metadata,
  initialCircle,
  initialDivision,
  initialCapacity,
}: QuoteCheckerTabProps) {
  const circleNames = useMemo(() => Object.keys(metadata.circles), [metadata.circles]);
  const [circle, setCircle] = useState<string>(initialCircle || circleNames[0] || "Electrical Circle - I ,Bhubaneswar");
  const divisions = useMemo(() => metadata.circles[circle] || [], [metadata.circles, circle]);
  const [division, setDivision] = useState<string>(initialDivision || divisions[0] || "");
  const [tariff, setTariff] = useState<string>("DOM_OTH");
  const [capacityKwp, setCapacityKwp] = useState<number>(initialCapacity || 3.0);
  const [inputMode, setInputMode] = useState<"annual" | "daily">("annual");
  const [promisedAnnualKwh, setPromisedAnnualKwh] = useState<number>(5200);

  const [result, setResult] = useState<QuoteCheckResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (divisions.length > 0 && !divisions.includes(division)) {
      setDivision(divisions[0]);
    }
  }, [divisions, division]);

  useEffect(() => {
    if (!circle || !division) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await runQuoteCheck({
          circle,
          division,
          tariff,
          phase: tariff === "HTGNPR>110" ? "HT" : "1Ph",
          capacity_kwp: capacityKwp,
          promised_annual_kwh: Math.max(100, promisedAnnualKwh),
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Quote check failed");
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [circle, division, tariff, capacityKwp, promisedAnnualKwh]);

  const dailyPromised = Number((promisedAnnualKwh / 365 / Math.max(0.5, capacityKwp)).toFixed(2));

  const verdictStyle = useMemo(() => {
    if (!result) return null;
    if (result.verdict === "Realistic") {
      return {
        bg: "border-emerald-200 bg-emerald-50",
        badge: "bg-emerald-600 text-white",
        text: "text-emerald-900",
        icon: CheckCircle2,
      };
    }
    if (result.verdict === "Optimistic") {
      return {
        bg: "border-amber-200 bg-amber-50",
        badge: "bg-amber-500 text-navy-950",
        text: "text-amber-900",
        icon: AlertTriangle,
      };
    }
    return {
      bg: "border-rose-200 bg-rose-50",
      badge: "bg-rose-600 text-white",
      text: "text-rose-900",
      icon: AlertOctagon,
    };
  }, [result]);

  const gaugeData = useMemo(() => {
    if (!result) return null;
    const maxScale = Math.max(result.p95_annual_kwh * 1.25, result.promised_annual_kwh * 1.08);
    const pct = (val: number) => Math.min(98, Math.max(2, (val / maxScale) * 100));
    return {
      maxScale,
      p10Pct: pct(result.p10_annual_kwh),
      p50Pct: pct(result.p50_annual_kwh),
      p90Pct: pct(result.p90_annual_kwh),
      p95Pct: pct(result.p95_annual_kwh),
      vendorPct: pct(result.promised_annual_kwh),
    };
  }, [result]);

  const chartData = useMemo(() => {
    if (!result) return [];
    return result.monthly_comparison.map((d) => ({
      ...d,
      p10_base: d.p10_kwh,
      p10_p90_band: Math.max(0, Math.round((d.p90_kwh - d.p10_kwh) * 10) / 10),
    }));
  }, [result]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-solar-500/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-solar-400/30 bg-solar-500/10 px-3 py-1 text-xs font-semibold text-solar-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Neutral Quote Verifier · Household & Honest Installer Shield
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Check if a seller&apos;s generation promise is <span className="text-solar-400">realistic</span> in Odisha.
            </h1>
            <p className="text-sm text-slate-300">
              Paste a vendor&apos;s promised yearly units or daily kWh/kWp claim. SolarSure benchmarks it against what
              real systems in your Odisha circle actually delivered.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 no-print">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Test Sample Seller Quotes
            </span>
            <div className="flex flex-wrap gap-2">
              {QUOTE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setCapacityKwp(p.capacity);
                    setInputMode("annual");
                    setPromisedAnnualKwh(p.kwh);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    promisedAnnualKwh === p.kwh && capacityKwp === p.capacity
                      ? "border-solar-400 bg-solar-400 text-navy-950"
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Inputs */}
        <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 h-fit">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-bold uppercase tracking-wide text-navy-900">
            Vendor Quote Details
          </h2>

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
              {divisions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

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
          </div>

          <div className="rounded-xl border border-slate-200/70 bg-slate-50 p-3.5">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Quoted System Size</label>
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
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Vendor&apos;s Promised Output</label>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setInputMode("annual")}
                  className={`rounded-md px-2 py-1 ${
                    inputMode === "annual" ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  kWh / yr
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("daily")}
                  className={`rounded-md px-2 py-1 ${
                    inputMode === "daily" ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  kWh / kWp / day
                </button>
              </div>
            </div>

            {inputMode === "annual" ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={200}
                  max={50000}
                  step={100}
                  value={promisedAnnualKwh}
                  onChange={(e) => setPromisedAnnualKwh(Math.max(100, Number(e.target.value)))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-navy-900 tabular-nums focus:border-solar-500 focus:bg-white focus:outline-none"
                />
                <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">kWh / yr</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.1}
                  value={dailyPromised}
                  onChange={(e) =>
                    setPromisedAnnualKwh(Math.round(Math.max(1, Number(e.target.value)) * 365 * capacityKwp))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-navy-900 tabular-nums focus:border-solar-500 focus:bg-white focus:outline-none"
                />
                <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">kWh/kWp/d</span>
              </div>
            )}

            <p className="text-[11px] text-slate-500 tabular-nums">
              Equivalent to <span className="font-semibold text-navy-900">{promisedAnnualKwh.toLocaleString("en-IN")} kWh/yr</span> (
              {dailyPromised} kWh/kWp/day).
            </p>
          </div>
        </aside>

        {/* Right Verdict & Visuals */}
        <main className="space-y-5 lg:col-span-8">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
          )}

          {result && verdictStyle && gaugeData ? (
            <>
              {/* Verdict Card */}
              <div
                className={`rounded-2xl border p-5 shadow-sm transition-opacity ${verdictStyle.bg} ${
                  loading ? "opacity-60" : "opacity-100"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${verdictStyle.badge}`}
                      >
                        <verdictStyle.icon className="h-3.5 w-3.5" />
                        {result.verdict}
                      </span>
                      <span className={`text-xs font-bold tabular-nums ${verdictStyle.text}`}>
                        {result.delta_vs_p50_pct >= 0 ? `+${result.delta_vs_p50_pct}%` : `${result.delta_vs_p50_pct}%`} vs. Odisha P50 median
                      </span>
                    </div>
                    <h3 className={`text-lg font-extrabold ${verdictStyle.text}`}>{result.detail}</h3>
                    <p className="text-xs text-slate-700 tabular-nums">
                      Seller claims <span className="font-bold">{result.promised_daily_yield} kWh/kWp/day</span> (
                      {result.promised_annual_kwh.toLocaleString("en-IN")} kWh/yr) vs. Odisha peer median{" "}
                      <span className="font-bold">{result.p50_daily_yield} kWh/kWp/day</span> (
                      {result.p50_annual_kwh.toLocaleString("en-IN")} kWh/yr).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-navy-900 shadow-sm hover:bg-slate-50 no-print"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Quote Check
                  </button>
                </div>

                {/* Peer Distribution Gauge */}
                <div className="mt-5 rounded-xl bg-white/90 p-4 border border-slate-200/80">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>Where this quote sits on the real {result.circle} peer curve</span>
                    <span className="tabular-nums">P95 Ceiling: {result.p95_annual_kwh.toLocaleString("en-IN")} kWh/yr</span>
                  </div>

                  <div className="relative h-8 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                    {/* P10-P90 Realistic/Normal Band */}
                    <div
                      className="absolute top-0 bottom-0 bg-emerald-200/80"
                      style={{
                        left: `${gaugeData.p10Pct}%`,
                        width: `${Math.max(4, gaugeData.p90Pct - gaugeData.p10Pct)}%`,
                      }}
                    />
                    {/* P90-P95 Optimistic Zone */}
                    <div
                      className="absolute top-0 bottom-0 bg-amber-300/80"
                      style={{
                        left: `${gaugeData.p90Pct}%`,
                        width: `${Math.max(3, gaugeData.p95Pct - gaugeData.p90Pct)}%`,
                      }}
                    />
                    {/* >P95 Unrealistic Zone */}
                    <div
                      className="absolute top-0 bottom-0 right-0 bg-rose-200/80"
                      style={{ left: `${gaugeData.p95Pct}%` }}
                    />

                    {/* P50 Marker */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-emerald-700"
                      style={{ left: `${gaugeData.p50Pct}%` }}
                      title={`P50: ${result.p50_annual_kwh} kWh`}
                    />

                    {/* Vendor Promise Marker */}
                    <div
                      className="absolute top-1 bottom-1 w-1.5 -translate-x-1/2 rounded-full bg-navy-950 ring-2 ring-white shadow"
                      style={{ left: `${gaugeData.vendorPct}%` }}
                    />
                  </div>

                  <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] tabular-nums text-slate-600">
                    <div>
                      <span className="block font-bold text-slate-800">P10 Floor</span>
                      {result.p10_annual_kwh.toLocaleString("en-IN")} kWh
                    </div>
                    <div>
                      <span className="block font-bold text-emerald-700">P50 Median</span>
                      {result.p50_annual_kwh.toLocaleString("en-IN")} kWh
                    </div>
                    <div>
                      <span className="block font-bold text-amber-700">P90 High</span>
                      {result.p90_annual_kwh.toLocaleString("en-IN")} kWh
                    </div>
                    <div className="text-right">
                      <span className="block font-bold text-navy-900">Seller Claim</span>
                      {result.promised_annual_kwh.toLocaleString("en-IN")} kWh
                    </div>
                  </div>
                </div>
              </div>

              {/* Monthly Comparison Chart */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-navy-900">
                      Vendor Monthly Claim vs. Real Odisha Seasonal Curve
                    </h3>
                    <p className="text-xs text-slate-500">
                      Exposes flat monthly promises that ignore Odisha&apos;s Jul–Sep monsoon dip.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    <Sparkles className="h-3 w-3 text-solar-600" />
                    For honest installers: attach to customer quote
                  </span>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="qcBand" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0.06} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} unit=" kWh" />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                              <p className="mb-1 font-bold text-solar-400">{label} Comparison</p>
                              <p className="text-rose-300">
                                Vendor Claim: <span className="font-bold tabular-nums">{pt.promised_kwh} kWh</span>
                              </p>
                              <p className="text-emerald-300">
                                Real P50 Median: <span className="font-bold tabular-nums">{pt.p50_kwh} kWh</span>
                              </p>
                              <p className="text-slate-300">
                                Real P10–P90: <span className="tabular-nums">{pt.p10_kwh} – {pt.p90_kwh} kWh</span>
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                      <Area type="monotone" dataKey="p10_base" stackId="qc" stroke="none" fill="transparent" legendType="none" />
                      <Area
                        type="monotone"
                        dataKey="p10_p90_band"
                        stackId="qc"
                        stroke="#10B981"
                        strokeOpacity={0.35}
                        fill="url(#qcBand)"
                        name="Odisha Real P10–P90 Band"
                      />
                      <Line
                        type="monotone"
                        dataKey="p50_kwh"
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={false}
                        name="Real P50 Median"
                      />
                      <Line
                        type="monotone"
                        dataKey="promised_kwh"
                        stroke="#E11D48"
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                        dot={false}
                        name="Seller Monthly Avg Claim"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
              Checking vendor promise against Odisha peer systems...
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
