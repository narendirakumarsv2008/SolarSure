"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Printer, ShieldCheck, XCircle } from "lucide-react";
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

interface Props {
  metadata: MetadataResponse;
  initialCircle?: string;
  initialDivision?: string;
  initialCapacity?: number;
}

const VERDICT_STYLE = {
  Realistic: { ring: "border-emerald-500 text-emerald-700 bg-emerald-50", Icon: CheckCircle2, bar: "bg-emerald-500" },
  Optimistic: { ring: "border-amber-500 text-amber-700 bg-amber-50", Icon: AlertTriangle, bar: "bg-amber-500" },
  Unrealistic: { ring: "border-red-500 text-red-700 bg-red-50", Icon: XCircle, bar: "bg-red-500" },
} as const;

const QUOTE_PRESETS = [
  { label: "Honest (3,800 kWh/yr)", mode: "kwh" as const, val: "3800", cap: 3 },
  { label: "Optimistic (4,800 kWh/yr)", mode: "kwh" as const, val: "4800", cap: 3 },
  { label: "Inflated (₹3,200/mo)", mode: "savings" as const, val: "3200", cap: 3 },
];

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function QuoteCheckerTab({ metadata, initialCircle, initialDivision, initialCapacity }: Props) {
  const circleNames = useMemo(() => Object.keys(metadata.circles), [metadata.circles]);
  const [circle, setCircle] = useState(initialCircle || (circleNames[0] ?? ""));
  const divisions = useMemo(() => metadata.circles[circle] ?? [], [metadata.circles, circle]);
  const [division, setDivision] = useState(initialDivision || (divisions[0] ?? ""));
  const [capacity, setCapacity] = useState(initialCapacity ?? 3);
  const [claimMode, setClaimMode] = useState<"kwh" | "savings">("kwh");
  const [claimValue, setClaimValue] = useState("4800");
  const [vendor, setVendor] = useState("");
  const [result, setResult] = useState<QuoteCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (divisions.length && !divisions.includes(division)) setDivision(divisions[0]);
  }, [divisions, division]);

  useEffect(() => {
    const v = Number(claimValue);
    if (!circle || !division || !(v > 0)) {
      setResult(null);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        setResult(
          await runQuoteCheck({
            circle,
            division,
            capacity_kwp: capacity,
            ...(claimMode === "kwh" ? { promised_annual_kwh: v } : { claimed_monthly_savings_inr: v }),
          })
        );
      } catch (e) {
        setResult(null);
        setError(e instanceof Error ? e.message : "Quote check failed");
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [circle, division, capacity, claimMode, claimValue]);

  const input =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-solar-500 focus:outline-none focus:ring-2 focus:ring-solar-200";
  const label = "mb-1 block text-xs font-semibold text-slate-600";

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 to-navy-800 p-6 text-white sm:p-8 no-print">
        <div className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-solar-500/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-solar-400/30 bg-solar-500/10 px-3 py-1 text-xs font-semibold text-solar-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Vendor Quote Checker
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Is your installer&apos;s promise <span className="text-solar-400">realistic?</span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Enter the system size and either promised yearly units or promised monthly savings. SolarSure places it on
              the real Odisha distribution curve with a physics ceiling check.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUOTE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setCapacity(p.cap);
                  setClaimMode(p.mode);
                  setClaimValue(p.val);
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  claimMode === p.mode && claimValue === p.val && capacity === p.cap
                    ? "border-solar-400 bg-solar-400 text-navy-950"
                    : "border-white/20 bg-white/5 text-slate-200 hover:border-solar-400/60 hover:bg-white/10"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit no-print">
          <div>
            <label className={label}>Circle</label>
            <select className={input} value={circle} onChange={(e) => setCircle(e.target.value)}>
              {circleNames.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Division</label>
            <select className={input} value={division} onChange={(e) => setDivision(e.target.value)}>
              {divisions.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>System size (kWp)</label>
            <input
              className={input}
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              value={capacity}
              onChange={(e) => setCapacity(Math.min(50, Math.max(0.5, Number(e.target.value) || 0.5)))}
            />
          </div>
          <div>
            <label className={label}>What did the vendor promise?</label>
            <div className="mb-2 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(
                [
                  ["kwh", "Yearly units (kWh)"],
                  ["savings", "Monthly savings (₹)"],
                ] as const
              ).map(([k, t]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setClaimMode(k);
                    setClaimValue(k === "kwh" ? "4800" : "1800");
                  }}
                  className={`flex-1 rounded-lg px-2 py-1.5 ${
                    claimMode === k ? "bg-white text-navy-900 shadow" : "text-slate-500"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              className={input}
              type="number"
              min={0}
              value={claimValue}
              onChange={(e) => setClaimValue(e.target.value)}
            />
          </div>
          <div>
            <label className={label}>Vendor / quote reference (optional, for printout)</label>
            <input
              className={input}
              type="text"
              maxLength={60}
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            />
          </div>
        </section>

        <section className="space-y-4">
          {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
          {!result && !error && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {loading ? "Checking against real Odisha systems…" : "Enter the vendor's number to get a verdict."}
            </div>
          )}
          {result && <ResultPanel r={result} circle={circle} division={division} vendor={vendor} loading={loading} />}
        </section>
      </div>
    </div>
  );
}

function ResultPanel({
  r,
  circle,
  division,
  vendor,
  loading,
}: {
  r: QuoteCheckResponse;
  circle: string;
  division: string;
  vendor: string;
  loading: boolean;
}) {
  const st = VERDICT_STYLE[r.verdict];
  const pts = r.distribution;
  const lo = Math.min(pts[0].annual_kwh, r.claim_annual_kwh) * 0.9;
  const hi = Math.max(pts[pts.length - 1].annual_kwh, r.claim_annual_kwh) * 1.08;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  const w = (a: number, b: number) => `${Math.max(0, ((Math.min(b, hi) - Math.max(a, lo)) / (hi - lo)) * 100)}%`;
  const p = Object.fromEntries(pts.map((x) => [x.label, x.annual_kwh])) as Record<string, number>;
  const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

  const monthlyData = (r.monthly_comparison ?? []).map((d) => ({
    ...d,
    p10_base: d.p10_kwh,
    p10_p90_band: Math.max(0, Math.round((d.p90_kwh - d.p10_kwh) * 10) / 10),
  }));

  return (
    <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
      <div className={`flex flex-col gap-4 rounded-2xl border-2 p-5 sm:flex-row sm:items-center ${st.ring}`}>
        <st.Icon className="h-12 w-12 shrink-0" />
        <div>
          <div className="text-xs font-bold uppercase tracking-wider opacity-70">Verdict</div>
          <div className="text-3xl font-black">{r.verdict}</div>
          <p className="mt-1 text-sm text-slate-700">{r.detail}</p>
        </div>
        <div className="sm:ml-auto sm:text-right">
          <div className="text-2xl font-extrabold tabular-nums">{r.percentile_label}</div>
          <div className="text-xs text-slate-600">of real Odisha systems</div>
        </div>
      </div>

      {r.physics_flag && r.physics_note && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          {r.physics_note}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-navy-900">
          Where the promise sits · {r.capacity_kwp} kWp · {r.peer_count ?? "all"} real systems ({r.scope})
        </h3>
        <div
          className="relative mt-10 mb-12 h-5 rounded-full bg-slate-100"
          role="img"
          aria-label={`Vendor claim of ${fmt(r.claim_annual_kwh)} kWh per year, ${r.percentile_label}`}
        >
          <div className="absolute inset-y-0 rounded-l-full bg-emerald-300" style={{ left: 0, width: pos(p.P75) }} />
          <div
            className="absolute inset-y-0 bg-amber-300"
            style={{ left: pos(p.P75), width: w(p.P75, p.P95) }}
          />
          <div className="absolute inset-y-0 rounded-r-full bg-red-300" style={{ left: pos(p.P95), right: 0 }} />
          {pts.map((x, i) => (
            <div key={x.label} className="absolute top-0 h-5 w-px bg-slate-600" style={{ left: pos(x.annual_kwh) }}>
              <span
                className="absolute left-1/2 -translate-x-1/2 text-[10px] font-semibold text-slate-600"
                style={{ top: i % 2 ? 26 : 38 }}
              >
                {x.label}
              </span>
            </div>
          ))}
          <div className="absolute -top-9 -translate-x-1/2" style={{ left: pos(r.claim_annual_kwh) }}>
            <div className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold text-white ${st.bar}`}>
              Vendor {fmt(r.claim_annual_kwh)} kWh
            </div>
            <div className={`mx-auto h-9 w-0.5 ${st.bar}`} />
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
          <span>
            <i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-300" />
            Realistic (≤ P75)
          </span>
          <span>
            <i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-300" />
            Optimistic (P75–P95)
          </span>
          <span>
            <i className="mr-1 inline-block h-2 w-2 rounded-full bg-red-300" />
            Unrealistic (&gt; P95)
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Vendor's claim", `${fmt(r.claim_annual_kwh)} kWh/yr`, `${fmt(r.claim_kwh_per_kwp)} kWh per kWp`],
          [
            "Typical real system (P50)",
            `${fmt(p.P50)} kWh/yr`,
            r.vs_median_pct !== null ? `claim is ${r.vs_median_pct >= 0 ? "+" : ""}${r.vs_median_pct}% vs typical` : "",
          ],
          ["Implied efficiency", `PR ${r.implied_performance_ratio.toFixed(2)}`, "real systems: ~0.6–0.9"],
        ].map(([a, b, c]) => (
          <div key={a} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{a}</div>
            <div className="text-xl font-extrabold tabular-nums text-navy-900">{b}</div>
            <div className="text-[11px] text-slate-500">{c}</div>
          </div>
        ))}
      </div>

      {monthlyData.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm no-print">
          <h3 className="text-sm font-bold text-navy-900">
            Vendor Monthly Average vs. Real Odisha Seasonal Band
          </h3>
          <p className="mb-3 text-xs text-slate-500">
            Exposes flat monthly promises against real Odisha monsoon dips (Jul–Sep).
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="qcBandFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.05} />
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
                        <p className="mb-1 font-bold text-solar-400">{label} Check</p>
                        <p className="text-rose-300">
                          Seller Monthly Avg: <span className="font-bold tabular-nums">{pt.promised_kwh} kWh</span>
                        </p>
                        <p className="text-emerald-300">
                          Odisha P50: <span className="font-bold tabular-nums">{pt.p50_kwh} kWh</span>
                        </p>
                        <p className="text-slate-300">
                          Odisha P10–P90: <span className="tabular-nums">{pt.p10_kwh} – {pt.p90_kwh} kWh</span>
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
                  fill="url(#qcBandFill)"
                  name="Odisha P10–P90 Band"
                />
                <Line type="monotone" dataKey="p50_kwh" stroke="#059669" strokeWidth={2.5} dot={false} name="Real P50 Median" />
                <Line
                  type="monotone"
                  dataKey="promised_kwh"
                  stroke="#E11D48"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={false}
                  name="Seller Monthly Claim"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-navy-900">How we checked this</summary>
        <p className="mt-2 text-xs text-slate-600">{r.claim_basis}</p>
        <table className="mt-3 w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500">
              <th>Percentile</th>
              <th>kWh / year</th>
              <th>kWh per kWp</th>
            </tr>
          </thead>
          <tbody>
            {pts.map((x) => (
              <tr key={x.label} className="border-t border-slate-100">
                <td className="py-1 font-semibold">{x.label}</td>
                <td className="tabular-nums">{fmt(x.annual_kwh)}</td>
                <td className="tabular-nums">{fmt(x.kwh_per_kwp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-600">
          {r.method_notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>

      <button
        type="button"
        onClick={() => window.print()}
        className="no-print inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-navy-800"
      >
        <Printer className="h-4 w-4 text-solar-400" /> Download / Print Neutral Check Summary
      </button>

      {/* Printed summary: shown only when printing */}
      <div className="hidden print:block">
        <h2 className="text-xl font-extrabold">SolarSure · Neutral Quote Check</h2>
        <p className="text-xs text-slate-600">
          {today} · {circle} / {division}
          {vendor ? ` · Ref: ${vendor}` : ""}
        </p>
        <p className="mt-3 text-lg font-bold">
          Verdict: {r.verdict} ({r.percentile_label} of real Odisha systems)
        </p>
        <p className="text-sm">{r.detail}</p>
        <ul className="mt-3 list-disc pl-5 text-sm">
          <li>System size: {r.capacity_kwp} kWp</li>
          <li>
            Claimed generation: {fmt(r.claim_annual_kwh)} kWh/yr ({fmt(r.claim_kwh_per_kwp)} kWh/kWp)
          </li>
          <li>
            Typical (P50): {fmt(p.P50)} kWh/yr · P75: {fmt(p.P75)} · P95: {fmt(p.P95)}
          </li>
          <li>Basis: {r.claim_basis}</li>
        </ul>
        {r.physics_note && <p className="mt-2 text-sm font-semibold">{r.physics_note}</p>}
        <ul className="mt-3 list-disc pl-5 text-xs">
          {r.method_notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] text-slate-500">
          Advisory estimate from aggregated, anonymised Odisha net-metering data. Not an engineering survey or a legal
          opinion.
        </p>
      </div>
    </div>
  );
}
