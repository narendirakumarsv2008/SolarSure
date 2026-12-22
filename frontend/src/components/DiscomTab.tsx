"use client";

import { useState } from "react";
import { Building2, CheckCircle2, Download, ShieldAlert, Upload } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetadataResponse } from "@/types/solarsure";

type Flow = { month: string; import_kwh: number; export_kwh: number };
type Result = {
  division: string;
  section: string;
  sol_inst_pack: number;
  sanc_load: number;
  expected_annual_import_kwh: number;
  expected_annual_export_kwh: number;
  exceeds_sanctioned_load: boolean;
  known_division: boolean;
  monthly_grid_flow: Flow[];
};

const COLS = ["division", "sub_division", "section", "ucrate_cat", "phase", "sanc_load", "sol_inst_pack"];
const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;

function parseCsv(text: string) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) =>
      (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) =>
        c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()
      )
    );
  const head = lines[0];
  const missing = COLS.filter((c) => !head.includes(c));
  if (missing.length) throw new Error(`CSV is missing columns: ${missing.join(", ")}`);
  return lines.slice(1).map((r) => Object.fromEntries(COLS.map((c) => [c, r[head.indexOf(c)]])));
}

export default function DiscomTab({ metadata }: { metadata: MetadataResponse }) {
  const divisions = Object.values(metadata.circles).flat();
  const [form, setForm] = useState<Record<string, string>>({
    division: divisions[0] ?? "",
    sub_division: "",
    section: "Section A",
    ucrate_cat: "DOM_OTH",
    phase: "1Ph",
    sanc_load: "3",
    sol_inst_pack: "3",
  });
  const [results, setResults] = useState<Result[]>([]);
  const [decisions, setDecisions] = useState<Record<number, string>>({});
  const [section, setSection] = useState("All sections");
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(getRows: () => Record<string, string>[] | Promise<Record<string, string>[]>) {
    setBusy(true);
    setError("");
    setResults([]);
    setDecisions({});
    setOpen(null);
    setSection("All sections");
    try {
      const rows = await getRows();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/discom-batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      if (!res.ok)
        throw new Error("Check the rows: 1–200 connections, phase 1Ph/3Ph/HT, load 0.5–100 kW, solar 0.5–50 kWp.");
      setResults((await res.json()).results);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run the estimate.");
    } finally {
      setBusy(false);
    }
  }

  const sample = () =>
    [1, 2, 3, 4, 5, 6].map((i) => ({
      ...form,
      division: divisions[i % divisions.length],
      section: `Demo section ${(i % 3) + 1}`,
      sanc_load: String(2 + (i % 3)),
      sol_inst_pack: String(2 + (i % 4)),
    }));

  const shown = results.filter((r) => section === "All sections" || r.section === section);
  const sections = [...new Set(shown.map((r) => r.section))];
  const months = shown[0]?.monthly_grid_flow.map((m) => m.month) ?? [];
  const flow = months.map((month, i) =>
    Object.fromEntries([
      ["month", month],
      ...sections.map((s) => [
        s,
        Math.round(
          shown
            .filter((r) => r.section === s)
            .reduce((t, r) => t + r.monthly_grid_flow[i].export_kwh, 0)
        ),
      ]),
    ])
  );
  const colors = ["#F59E0B", "#132B4F", "#0D9488", "#D97706", "#94A3B8", "#0F766E"];

  const totalKwp = shown.reduce((acc, r) => acc + r.sol_inst_pack, 0);
  const totalExport = shown.reduce((acc, r) => acc + r.expected_annual_export_kwh, 0);
  const totalImport = shown.reduce((acc, r) => acc + r.expected_annual_import_kwh, 0);
  const flaggedCount = shown.filter((r) => r.exceeds_sanctioned_load || !r.known_division).length;

  function download() {
    const body = results.map((r, i) =>
      [
        r.division,
        r.section,
        r.sol_inst_pack,
        r.expected_annual_export_kwh,
        r.expected_annual_import_kwh,
        decisions[i] ?? "Pending",
      ]
        .map(q)
        .join(",")
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([["division,section,kwp,export_kwh,import_kwh,officer_decision", ...body].join("\n")], {
        type: "text/csv",
      })
    );
    a.download = "officer_decisions.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const box = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-navy-900 focus:border-solar-500 focus:bg-white focus:outline-none";
  const btn = "rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-navy-800 disabled:opacity-50";
  const options: Record<string, string[]> = {
    division: divisions,
    ucrate_cat: metadata.tariffs.map((t) => t.code),
    phase: metadata.phases,
  };

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-teal-950 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-200">
              <Building2 className="h-3.5 w-3.5" />
              DISCOM Approval View · Net-Metering & Feeder Planning
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Preview <span className="text-solar-400">expected import & export</span> before approving connections.
            </h1>
            <p className="text-sm text-slate-300">
              Check a single application, run a 6-connection demo batch, or upload an anonymized CSV (no consumer names
              or IDs) to anticipate section-level daytime export.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs text-slate-200 max-w-xs">
            <span className="block font-bold text-solar-400">Human-in-the-Loop Governance</span>
            Advisory estimates only. Consumption uses typical tariff profiles; DISCOM officers make every approval decision.
          </div>
        </div>
      </section>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4">
        {COLS.map((c) => (
          <label key={c} className="text-xs font-semibold text-slate-600">
            {c}
            {options[c] ? (
              <select className={box} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })}>
                {options[c].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input className={box} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })} />
            )}
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-2 sm:col-span-4">
          <button type="button" className={btn} disabled={busy} onClick={() => run(() => [form])}>
            Check this connection
          </button>
          <button
            type="button"
            className="rounded-xl bg-solar-500 px-3.5 py-2 text-xs font-bold text-navy-950 transition hover:bg-solar-400 disabled:opacity-50"
            disabled={busy}
            onClick={() => run(sample)}
          >
            Run demo batch
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
            <Upload className="h-3.5 w-3.5 text-grid-700" />
            <span>Upload batch CSV</span>
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) run(async () => parseCsv(await f.text()));
              }}
            />
          </label>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {results.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-slate-500">Queued Solar</span>
              <p className="mt-1 text-2xl font-extrabold text-navy-900 tabular-nums">{totalKwp.toFixed(1)} kWp</p>
              <span className="text-[11px] text-slate-500">{shown.length} connection(s)</span>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-amber-800">Expected Export</span>
              <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
                {Math.round(totalExport).toLocaleString("en-IN")}
              </p>
              <span className="text-[11px] text-amber-900">kWh/yr daytime to feeder</span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-slate-500">Expected Import</span>
              <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
                {Math.round(totalImport).toLocaleString("en-IN")}
              </p>
              <span className="text-[11px] text-slate-500">kWh/yr grid draw</span>
            </div>
            <div
              className={`rounded-2xl border p-4 shadow-sm ${
                flaggedCount > 0 ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <span className="text-[11px] font-bold uppercase text-slate-600">Rule Checks</span>
              <div className="mt-1 flex items-center gap-1.5">
                {flaggedCount > 0 ? (
                  <ShieldAlert className="h-5 w-5 text-amber-600" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                )}
                <span className="text-base font-extrabold text-navy-900 tabular-nums">
                  {flaggedCount > 0 ? `${flaggedCount} flagged` : "All clear"}
                </span>
              </div>
              <span className="text-[11px] text-slate-600">Load & division verification</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-navy-900">Expected monthly export to the grid, by section (kWh)</p>
              <select
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900"
                value={section}
                onChange={(e) => setSection(e.target.value)}
              >
                {["All sections", ...new Set(results.map((r) => r.section))].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={flow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} unit=" kWh" />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="rounded-xl border border-slate-700 bg-navy-900 px-3.5 py-2.5 text-xs text-white shadow-lg">
                        <p className="mb-1 font-bold text-solar-400">{label} Export by Section</p>
                        {payload.map((entry) => (
                          <p key={String(entry.name)} className="text-slate-200 tabular-nums">
                            {entry.name}: <span className="font-bold text-white">{Number(entry.value).toLocaleString("en-IN")} kWh</span>
                          </p>
                        ))}
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                {sections.map((s, i) => (
                  <Bar key={s} dataKey={(row) => row[s]} name={s} stackId="x" fill={colors[i % colors.length]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  {["Section", "kWp", "Export kWh/yr", "Import kWh/yr", "Check", "Officer decision"].map((h) => (
                    <th key={h} className="px-3 py-2.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map(
                  (r, i) =>
                    (section === "All sections" || r.section === section) && (
                      <tr key={i} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            className="font-semibold text-navy-900 underline"
                            aria-expanded={open === i}
                            onClick={() => setOpen(open === i ? null : i)}
                          >
                            {r.section}: monthly
                          </button>
                        </td>
                        <td className="px-3 py-2.5">{r.sol_inst_pack}</td>
                        <td className="px-3 py-2.5 font-semibold text-amber-700">
                          {Math.round(r.expected_annual_export_kwh).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2.5">{Math.round(r.expected_annual_import_kwh).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2.5">
                          {!r.known_division
                            ? "Unknown division"
                            : r.exceeds_sanctioned_load
                              ? "Above sanctioned load"
                              : "No rule triggered"}
                        </td>
                        <td className="flex flex-wrap gap-1.5 px-3 py-2.5">
                          {["Recommend approve", "Flag for transformer check"].map((d) => (
                            <button
                              key={d}
                              type="button"
                              aria-pressed={decisions[i] === d}
                              onClick={() => setDecisions({ ...decisions, [i]: d })}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                decisions[i] === d
                                  ? "border-navy-900 bg-navy-900 text-white"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </td>
                      </tr>
                    )
                )}
              </tbody>
            </table>

            {open !== null && results[open] && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 text-xs font-bold text-navy-900">
                  Connection {open + 1}, {results[open].section}: monthly kWh
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="text-slate-500">
                        <th className="p-1">Month</th>
                        <th className="p-1">Export</th>
                        <th className="p-1">Import</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results[open].monthly_grid_flow.map((m) => (
                        <tr key={m.month} className="border-t border-slate-200/70">
                          <td className="p-1 font-semibold">{m.month}</td>
                          <td className="p-1 text-amber-700">{Math.round(m.export_kwh)}</td>
                          <td className="p-1">{Math.round(m.import_kwh)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <button type="button" className={`${btn} mt-4 inline-flex items-center gap-1.5`} onClick={download}>
              <Download className="h-3.5 w-3.5" />
              Download officer_decisions.csv
            </button>
          </div>
        </>
      )}
    </div>
  );
}
