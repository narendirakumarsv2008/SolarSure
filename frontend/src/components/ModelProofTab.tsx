"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, CheckCircle2, Database, GitBranch, Lock, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchModelProof } from "@/lib/api";
import type { ModelProofResponse } from "@/types/solarsure";

const MONTH_LABEL: Record<number, string> = {
  6: "Jun",
  7: "Jul",
  8: "Aug",
  9: "Sep",
};

const shortCircleName = (name: string) =>
  name
    .replace("Electrical Circle - I ,", "Circle I · ")
    .replace("Electrical Circle - II ,", "Circle II · ")
    .replace("Electrical Circle,", "");

export default function ModelProofTab() {
  const [proof, setProof] = useState<ModelProofResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchModelProof()
      .then(setProof)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load validation metrics"));
  }, []);

  const circleData = useMemo(() => {
    if (!proof) return [];
    return proof.by_circle.map((c) => ({
      ...c,
      shortCircle: shortCircleName(c.circle),
    }));
  }, [proof]);

  const monthData = useMemo(() => {
    if (!proof) return [];
    return proof.by_month.map((m) => ({
      ...m,
      label: MONTH_LABEL[m.month] || `M${m.month}`,
    }));
  }, [proof]);

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>;
  }

  if (!proof) {
    return (
      <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
        Loading held-out validation metrics & dataset audit...
      </div>
    );
  }

  const bWapeGain = (proof.active_baseline.wape_pct - proof.solarsure_model_b.wape_pct).toFixed(2);
  const aWapeGain = (proof.full_val_baseline.wape_pct - proof.solarsure_model_a.wape_pct).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-indigo-950 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <BarChart3 className="h-3.5 w-3.5" />
              Stage 2 Validation Proof · Strictly Unseen Odisha Consumers
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Beating the baseline on <span className="text-solar-400">unseen consumers</span>, with honest uncertainty.
            </h1>
            <p className="text-sm text-slate-300">
              Evaluated on {proof.audit.val_consumers} held-out consumers ({proof.audit.val_rows.toLocaleString("en-IN")} monthly bills)
              never seen during training. Only aggregated metrics leave the local dataset.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs text-slate-200">
            <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Zero raw rows or SOL IDs served · k-anonymized (≥5 peers/group)</span>
          </div>
        </div>
      </section>

      {/* Top Benchmark Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-emerald-700">Model B · Website Forecaster</span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
              −{bWapeGain} pp WAPE
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-navy-900 tabular-nums">
              {proof.solarsure_model_b.wape_pct}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              WAPE vs. {proof.active_baseline.wape_pct}% baseline
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            MAE: <span className="font-bold text-navy-900">{proof.solarsure_model_b.mae_kwh} kWh</span> (vs.{" "}
            {proof.active_baseline.mae_kwh} baseline) across {proof.active_val_rows} active validation bills.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-amber-700">Uncertainty Calibration</span>
            <CheckCircle2 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-navy-900 tabular-nums">
              {proof.solarsure_model_b.p10_p90_coverage_pct}%
            </span>
            <span className="text-xs text-slate-500">inside P10–P90 band</span>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Captures unmeasured roof tilt, shading, and seasonal variation in unseen Odisha homes.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-navy-900 p-5 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-solar-400">Model A · Stage 2 Scorer</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
              −{aWapeGain} pp WAPE
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white tabular-nums">
              {proof.solarsure_model_a.wape_pct}%
            </span>
            <span className="text-xs text-slate-300 tabular-nums">
              WAPE vs. {proof.full_val_baseline.wape_pct}% baseline
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-300 tabular-nums">
            MAE: <span className="font-bold text-white">{proof.solarsure_model_a.mae_kwh} kWh</span> (vs.{" "}
            {proof.full_val_baseline.mae_kwh} baseline) across all {proof.full_val_rows.toLocaleString("en-IN")} val rows.
          </p>
        </div>
      </div>

      {/* Charts: By Circle & By Month */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">Error by Odisha Electrical Circle (Lower WAPE is Better)</h3>
          <p className="mb-3 text-xs text-slate-500">
            Comparing SolarSure Model B against the training-group mean baseline across all 5 circles.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={circleData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortCircle" tick={{ fontSize: 10, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                        <p className="mb-1 font-bold text-solar-400">{pt.circle}</p>
                        <p className="text-slate-300">Active val rows: {pt.rows}</p>
                        <p className="text-emerald-300 font-bold">SolarSure WAPE: {pt.model_wape_pct}%</p>
                        <p className="text-slate-300">Baseline WAPE: {pt.baseline_wape_pct}%</p>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="baseline_wape_pct" name="Group-Avg Baseline (%)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="model_wape_pct" name="SolarSure Quantile (%)" fill="#0F766E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">Monthly WAPE & P10–P90 Band Coverage</h3>
          <p className="mb-3 text-xs text-slate-500">
            Validation slices across Jun–Sep showing consistent baseline gains and 65%–83% band coverage.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                        <p className="mb-1 font-bold text-solar-400">{pt.label} Validation ({pt.rows} bills)</p>
                        <p className="text-emerald-300 font-bold">SolarSure WAPE: {pt.model_wape_pct}%</p>
                        <p className="text-slate-300">Baseline WAPE: {pt.baseline_wape_pct}%</p>
                        <p className="text-amber-300 font-semibold">P10–P90 Coverage: {pt.coverage_pct}%</p>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="baseline_wape_pct" name="Baseline WAPE (%)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="model_wape_pct" name="SolarSure WAPE (%)" fill="#0F766E" radius={[6, 6, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="coverage_pct"
                  name="P10–P90 Coverage (%)"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#F59E0B" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Dataset Audit + Two-Model Architecture Summary */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
            <Database className="h-4 w-4 text-solar-600" />
            Dataset Audit Findings (Why Naive Models Fail)
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <span className="text-slate-500">Training / Val Split</span>
              <p className="text-base font-extrabold text-navy-900">
                {proof.audit.train_consumers} / {proof.audit.val_consumers} homes
              </p>
              <span className="text-[11px] text-slate-500">
                {proof.audit.train_rows.toLocaleString("en-IN")} / {proof.audit.val_rows.toLocaleString("en-IN")} bills (zero leak)
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <span className="text-slate-500">Exact Energy Balance</span>
              <p className="text-base font-extrabold text-navy-900">{proof.audit.exact_energy_balance_pct}%</p>
              <span className="text-[11px] text-slate-500">match import − export + gen</span>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <span className="text-slate-500">Pre-Solar-Meter Bills</span>
              <p className="text-base font-extrabold text-navy-900">{proof.audit.pre_gen_meter_pct}%</p>
              <span className="text-[11px] text-slate-500">{proof.audit.zero_gen_rows_pct}% total rows have 0 gen</span>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <span className="text-slate-500">Missing Capacity Field</span>
              <p className="text-base font-extrabold text-navy-900">{proof.audit.missing_sol_inst_pack_pct}%</p>
              <span className="text-[11px] text-slate-500">sol_inst_pack ≤ 0.2 filtered in B</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
            <GitBranch className="h-4 w-4 text-grid-700" />
            Two-Model Architecture & NDA Safeguards
          </h3>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-grid-700 mt-0.5" />
              <span>
                <strong className="text-navy-900">Model B (Live Consumer & Quote Engine):</strong> Trained strictly on
                active systems (0.5–15 kWp) using pre-install inputs + PVGIS seasonal priors—never leaks post-solar export.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-grid-700 mt-0.5" />
              <span>
                <strong className="text-navy-900">Model A (Stage 2 Test Scorer):</strong> Uses full test-split columns
                (meter-commissioning date gating + import/export bounds) for offline generation reconstruction.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-grid-700 mt-0.5" />
              <span>
                <strong className="text-navy-900">Zero Raw Data Exposure:</strong> Masked parquet/CSV files stay out of
                GitHub via <code className="rounded bg-slate-100 px-1">.gitignore</code>; the app loads only compiled quantile weights and k-anonymized JSONs.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
