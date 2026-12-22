"use client";

import { useState } from "react";
import {
  Area,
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
import type { ChartPoint } from "@/types/solarsure";

interface QuantileChartsProps {
  data: ChartPoint[];
}

export default function QuantileCharts({ data }: QuantileChartsProps) {
  const [mode, setMode] = useState<"generation" | "bills">("generation");

  // Recharts stacked-area trick for P10..P90 shaded uncertainty band
  const bandData = data.map((d) => ({
    ...d,
    p10_base: d.p10_kwh,
    p10_p90_band: Math.max(0, Math.round((d.p90_kwh - d.p10_kwh) * 10) / 10),
  }));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-navy-900">
            {mode === "generation"
              ? "Monthly Solar Range (P10 – P90) vs. Household Usage"
              : "Monthly Electricity Bill: Before vs. After Solar (₹)"}
          </h3>
          <p className="text-xs text-slate-500">
            {mode === "generation"
              ? "Shaded amber band shows conservative (P10) to high-sun (P90) output across Odisha seasons."
              : "Exact plain-Python net-metering bill calculation using your Odisha tariff slabs."}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold no-print">
          <button
            type="button"
            onClick={() => setMode("generation")}
            className={`rounded-lg px-3 py-1.5 transition ${
              mode === "generation"
                ? "bg-navy-900 text-white shadow-sm"
                : "text-slate-600 hover:text-navy-900"
            }`}
          >
            Generation Range (kWh)
          </button>
          <button
            type="button"
            onClick={() => setMode("bills")}
            className={`rounded-lg px-3 py-1.5 transition ${
              mode === "bills"
                ? "bg-grid-700 text-white shadow-sm"
                : "text-slate-600 hover:text-navy-900"
            }`}
          >
            Bill Before vs After (₹)
          </button>
        </div>
      </div>

      <div className="h-72 w-full">
        {mode === "generation" ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={bandData} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="bandFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.08} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                unit=" kWh"
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as ChartPoint;
                  return (
                    <div className="rounded-xl border border-slate-200 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                      <p className="mb-1 font-bold text-solar-400">{label} Forecast</p>
                      <p>P90 (High sun): <span className="font-semibold tabular-nums">{pt.p90_kwh} kWh</span></p>
                      <p>P50 (Expected): <span className="font-bold text-solar-300 tabular-nums">{pt.p50_kwh} kWh</span></p>
                      <p>P10 (Conservative): <span className="font-semibold tabular-nums">{pt.p10_kwh} kWh</span></p>
                      <p className="mt-1 border-t border-white/15 pt-1 text-teal-300">
                        Est. Usage: <span className="font-semibold tabular-nums">{pt.consumption_kwh} kWh</span>
                      </p>
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Area
                type="monotone"
                dataKey="p10_base"
                stackId="band"
                stroke="none"
                fill="transparent"
                legendType="none"
                name="P10 Floor"
              />
              <Area
                type="monotone"
                dataKey="p10_p90_band"
                stackId="band"
                stroke="#F59E0B"
                strokeWidth={1}
                strokeOpacity={0.4}
                fill="url(#bandFill)"
                name="P10–P90 Honest Band"
              />
              <Line
                type="monotone"
                dataKey="p50_kwh"
                stroke="#D97706"
                strokeWidth={3}
                dot={{ r: 3.5, fill: "#D97706", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                name="P50 Expected Gen"
              />
              <Line
                type="monotone"
                dataKey="consumption_kwh"
                stroke="#0F766E"
                strokeWidth={2.2}
                strokeDasharray="5 4"
                dot={false}
                name="Your Usage"
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: -5, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as ChartPoint;
                  const saved = Math.max(0, Math.round(pt.pre_bill_inr - pt.post_bill_p50_inr));
                  return (
                    <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                      <p className="mb-1 font-bold text-solar-400">{label} Monthly Bill</p>
                      <p className="text-slate-200">
                        Before Solar: <span className="font-semibold tabular-nums">₹{Math.round(pt.pre_bill_inr).toLocaleString("en-IN")}</span>
                      </p>
                      <p className="text-emerald-300">
                        After Solar (P50): <span className="font-bold tabular-nums">₹{Math.round(pt.post_bill_p50_inr).toLocaleString("en-IN")}</span>
                      </p>
                      <p className="mt-1 border-t border-white/15 pt-1 text-solar-300">
                        Monthly Saved: <span className="font-bold tabular-nums">₹{saved.toLocaleString("en-IN")}</span>
                      </p>
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar dataKey="pre_bill_inr" name="Before Solar (₹)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
              <Bar dataKey="post_bill_p50_inr" name="After Solar P50 (₹)" fill="#0F766E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
