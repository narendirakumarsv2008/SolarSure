"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, ShieldAlert, Users, Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { runDiscomPreview } from "@/lib/api";
import type { DiscomPreviewResponse, MetadataResponse } from "@/types/solarsure";

interface DiscomViewTabProps {
  metadata: MetadataResponse;
}

interface QueueRow {
  id: string;
  circle: string;
  division: string;
  tariff: string;
  phase: string;
  capacityKwp: number;
  sancLoadKw: number;
  avgUsageKwh: number;
  connections: number;
  status: "Pending Review" | "Recommend Approve" | "Flag Transformer Check";
}

const INITIAL_QUEUE: QueueRow[] = [
  {
    id: "APP-BBSR-01",
    circle: "Electrical Circle - I ,Bhubaneswar",
    division: "BCDD-1 ,BHUBANESWAR",
    tariff: "DOM_OTH",
    phase: "1Ph",
    capacityKwp: 3.0,
    sancLoadKw: 3.0,
    avgUsageKwh: 280,
    connections: 1,
    status: "Pending Review",
  },
  {
    id: "FEEDER-CTC-15",
    circle: "Electrical Circle,Cuttack",
    division: "CDD-1,CUTTACK",
    tariff: "DOM_OTH",
    phase: "1Ph",
    capacityKwp: 3.0,
    sancLoadKw: 3.0,
    avgUsageKwh: 240,
    connections: 15,
    status: "Pending Review",
  },
  {
    id: "APP-PDP-LT",
    circle: "Electrical Circle,Paradeep",
    division: "PDP,PARADEEP",
    tariff: "LT_GENPRPS",
    phase: "3Ph",
    capacityKwp: 6.0,
    sancLoadKw: 4.0,
    avgUsageKwh: 520,
    connections: 1,
    status: "Pending Review",
  },
];

export default function DiscomViewTab({ metadata }: DiscomViewTabProps) {
  const circleNames = useMemo(() => Object.keys(metadata.circles), [metadata.circles]);

  const [circle, setCircle] = useState<string>(circleNames[0] || "Electrical Circle - I ,Bhubaneswar");
  const divisions = useMemo(() => metadata.circles[circle] || [], [metadata.circles, circle]);
  const [division, setDivision] = useState<string>(divisions[0] || "");
  const [tariff, setTariff] = useState<string>("DOM_OTH");
  const [phase, setPhase] = useState<string>("1Ph");
  const [capacityKwp, setCapacityKwp] = useState<number>(3.0);
  const [sancLoadKw, setSancLoadKw] = useState<number>(3.0);
  const [avgUsageKwh, setAvgUsageKwh] = useState<number>(280);
  const [connectionsCount, setConnectionsCount] = useState<number>(1);

  const [queue, setQueue] = useState<QueueRow[]>(INITIAL_QUEUE);
  const [selectedQueueId, setSelectedQueueId] = useState<string>(INITIAL_QUEUE[0].id);

  const [result, setResult] = useState<DiscomPreviewResponse | null>(null);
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
        const res = await runDiscomPreview({
          circle,
          division,
          tariff,
          phase,
          capacity_kwp: capacityKwp,
          sanc_load_kw: sancLoadKw,
          avg_monthly_kwh: avgUsageKwh,
          connections_count: connectionsCount,
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "DISCOM preview failed");
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [circle, division, tariff, phase, capacityKwp, sancLoadKw, avgUsageKwh, connectionsCount]);

  const loadQueueItem = (row: QueueRow) => {
    setSelectedQueueId(row.id);
    setCircle(row.circle);
    setDivision(row.division);
    setTariff(row.tariff);
    setPhase(row.phase);
    setCapacityKwp(row.capacityKwp);
    setSancLoadKw(row.sancLoadKw);
    setAvgUsageKwh(row.avgUsageKwh);
    setConnectionsCount(row.connections);
  };

  const updateQueueStatus = (id: string, status: QueueRow["status"]) => {
    setQueue((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-teal-950 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-200">
              <Building2 className="h-3.5 w-3.5" />
              DISCOM Approval View · Net-Metering & Feeder Planning
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              See expected <span className="text-solar-400">import & daytime export</span> before approving net-metering.
            </h1>
            <p className="text-sm text-slate-300">
              Simulate a single rooftop application or a clustered feeder batch to anticipate reverse power flow,
              daytime procurement avoided, and sanctioned-load constraints.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs text-slate-200 max-w-xs">
            <span className="block font-bold text-solar-400">Human-in-the-Loop Governance</span>
            Estimates are strictly advisory. DISCOM officers retain final approval authority on every connection.
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Feeder / Connection Controls */}
        <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 h-fit">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-bold uppercase tracking-wide text-navy-900">
            Connection / Feeder Parameters
          </h2>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Electrical Circle</label>
            <select
              value={circle}
              onChange={(e) => setCircle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-navy-900"
            >
              {circleNames.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Division</label>
            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-navy-900"
            >
              {divisions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tariff</label>
              <select
                value={tariff}
                onChange={(e) => setTariff(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-navy-900"
              >
                {metadata.tariffs.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phase</label>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-navy-900"
              >
                {metadata.phases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200/70 bg-slate-50 p-3.5">
            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Capacity per Connection</span>
                <span className="font-bold text-solar-600 tabular-nums">{capacityKwp.toFixed(1)} kWp</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={capacityKwp}
                onChange={(e) => setCapacityKwp(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span>Sanctioned Load</span>
                <span className="font-bold text-navy-900 tabular-nums">{sancLoadKw.toFixed(1)} kW</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={sancLoadKw}
                onChange={(e) => setSancLoadKw(Number(e.target.value))}
                className="w-full accent-navy-900"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-grid-700" /> Feeder Batch Size
                </span>
                <span className="font-bold text-grid-700 tabular-nums">{connectionsCount} homes</span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                step={1}
                value={connectionsCount}
                onChange={(e) => setConnectionsCount(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Avg Monthly Usage / Home (kWh)</label>
            <input
              type="number"
              min={20}
              max={10000}
              step={20}
              value={avgUsageKwh}
              onChange={(e) => setAvgUsageKwh(Math.max(20, Number(e.target.value)))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-navy-900 tabular-nums"
            />
          </div>
        </aside>

        {/* Right DISCOM Metrics & Queue */}
        <main className="space-y-5 lg:col-span-8">
          {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

          {result && (
            <>
              {/* 4 KPI Cards */}
              <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-[11px] font-bold uppercase text-slate-500">Total Added Capacity</span>
                  <p className="mt-1 text-2xl font-extrabold text-navy-900 tabular-nums">
                    {result.total_capacity_kwp} kWp
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    Across {result.connections_count} connection{result.connections_count > 1 ? "s" : ""}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-[11px] font-bold uppercase text-slate-500">Expected Grid Import</span>
                  <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
                    {Math.round(result.expected_annual_import_kwh).toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">kWh / year drawn from feeder</p>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
                  <span className="text-[11px] font-bold uppercase text-amber-800">Expected Daytime Export</span>
                  <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
                    {Math.round(result.expected_annual_export_kwh).toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-[11px] text-amber-900 tabular-nums">
                    Peak in {result.peak_export_month} ({result.peak_export_kwh.toLocaleString("en-IN")} kWh)
                  </p>
                </div>

                <div
                  className={`rounded-2xl border p-4 shadow-sm ${
                    result.exceeds_sanctioned_load
                      ? "border-rose-200 bg-rose-50"
                      : "border-emerald-200 bg-emerald-50"
                  }`}
                >
                  <span className="text-[11px] font-bold uppercase text-slate-600">Pre-Approval Flag</span>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {result.exceeds_sanctioned_load ? (
                      <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    <span
                      className={`text-sm font-extrabold ${
                        result.exceeds_sanctioned_load ? "text-rose-800" : "text-emerald-900"
                      }`}
                    >
                      {result.risk_flag}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                    Avoids {Math.round(result.daytime_avoided_purchase_kwh).toLocaleString("en-IN")} kWh/yr daytime load
                  </p>
                </div>
              </div>

              {/* Monthly Grid Flow Chart */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-navy-900">
                      Monthly Grid Import vs. Daytime Export ({result.connections_count} connection{result.connections_count > 1 ? "s" : ""})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Helps division engineers spot peak daytime reverse-flow months before granting net-metering.
                    </p>
                  </div>
                  <Zap className="h-4 w-4 text-solar-500" />
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.monthly_grid_flow} margin={{ top: 10, right: 12, left: -5, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} unit=" kWh" />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                              <p className="mb-1 font-bold text-solar-400">{label} Grid Flow</p>
                              <p className="text-slate-200">
                                Grid Import: <span className="font-bold tabular-nums">{pt.import_kwh.toLocaleString("en-IN")} kWh</span>
                              </p>
                              <p className="text-amber-300">
                                Daytime Export: <span className="font-bold tabular-nums">{pt.export_kwh.toLocaleString("en-IN")} kWh</span>
                              </p>
                              <p className="text-emerald-300">
                                Solar Gen (P50): <span className="font-bold tabular-nums">{pt.generation_kwh.toLocaleString("en-IN")} kWh</span>
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                      <Bar dataKey="import_kwh" name="Grid Import (kWh)" fill="#334155" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="export_kwh" name="Daytime Export to Feeder (kWh)" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Officer Approval Queue (Illustrative) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-navy-900">
                      Illustrative Division Review Queue (Click a row to inspect)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Synthetic scenarios only (zero real consumer IDs). Officer keeps final decision control.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Scenario ID</th>
                        <th className="px-3 py-2">Division</th>
                        <th className="px-3 py-2">Batch</th>
                        <th className="px-3 py-2">Size vs Load</th>
                        <th className="px-3 py-2">Officer Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {queue.map((row) => {
                        const isSelected = selectedQueueId === row.id;
                        const overLoad = row.capacityKwp > row.sancLoadKw;
                        return (
                          <tr
                            key={row.id}
                            onClick={() => loadQueueItem(row)}
                            className={`cursor-pointer transition ${
                              isSelected ? "bg-solar-50/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-3 py-2.5 font-bold text-navy-900">{row.id}</td>
                            <td className="px-3 py-2.5 text-slate-700">{row.division}</td>
                            <td className="px-3 py-2.5 tabular-nums text-slate-600">{row.connections} conn.</td>
                            <td className="px-3 py-2.5 tabular-nums">
                              <span className={overLoad ? "font-bold text-rose-700" : "text-slate-700"}>
                                {row.capacityKwp} kWp / {row.sancLoadKw} kW
                              </span>
                              {overLoad && (
                                <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-rose-600" />
                              )}
                            </td>
                            <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => updateQueueStatus(row.id, "Recommend Approve")}
                                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                                    row.status === "Recommend Approve"
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                                  }`}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateQueueStatus(row.id, "Flag Transformer Check")}
                                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                                    row.status === "Flag Transformer Check"
                                      ? "bg-amber-500 text-navy-950"
                                      : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                                  }`}
                                >
                                  Flag Check
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
