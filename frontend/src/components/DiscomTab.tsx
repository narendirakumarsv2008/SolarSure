"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetadataResponse } from "@/types/solarsure";

type Flow = { month: string; import_kwh: number; export_kwh: number };
type Result = {
  division: string; section: string; sol_inst_pack: number; sanc_load: number;
  expected_annual_import_kwh: number; expected_annual_export_kwh: number;
  exceeds_sanctioned_load: boolean; known_division: boolean; monthly_grid_flow: Flow[];
};

const COLS = ["division", "sub_division", "section", "ucrate_cat", "phase", "sanc_load", "sol_inst_pack"];
const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;

function parseCsv(text: string) {
  const lines = text.trim().split(/\r?\n/).map((l) =>
    (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) =>
      c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()));
  const head = lines[0];
  const missing = COLS.filter((c) => !head.includes(c));
  if (missing.length) throw new Error(`CSV is missing columns: ${missing.join(", ")}`);
  return lines.slice(1).map((r) => Object.fromEntries(COLS.map((c) => [c, r[head.indexOf(c)]])));
}

export default function DiscomTab({ metadata }: { metadata: MetadataResponse }) {
  const divisions = Object.values(metadata.circles).flat();
  const [form, setForm] = useState<Record<string, string>>({
    division: divisions[0] ?? "", sub_division: "", section: "Section A",
    ucrate_cat: "DOM_OTH", phase: "1Ph", sanc_load: "3", sol_inst_pack: "3",
  });
  const [results, setResults] = useState<Result[]>([]);
  const [decisions, setDecisions] = useState<Record<number, string>>({});
  const [section, setSection] = useState("All sections");
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(getRows: () => Record<string, string>[] | Promise<Record<string, string>[]>) {
    setBusy(true); setError(""); setResults([]); setDecisions({}); setOpen(null); setSection("All sections");
    try {
      const rows = await getRows();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/discom-batch`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }),
      });
      if (!res.ok) throw new Error("Check the rows: 1–200 connections, phase 1Ph/3Ph/HT, load 0.5–100 kW, solar 0.5–50 kWp.");
      setResults((await res.json()).results);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run the estimate.");
    } finally { setBusy(false); }
  }

  const sample = () => [1, 2, 3, 4, 5, 6].map((i) => ({
    ...form, division: divisions[i % divisions.length], section: `Demo section ${i % 3 + 1}`,
    sanc_load: String(2 + (i % 3)), sol_inst_pack: String(2 + (i % 4)),
  }));

  const shown = results.filter((r) => section === "All sections" || r.section === section);
  const sections = [...new Set(shown.map((r) => r.section))];
  const months = shown[0]?.monthly_grid_flow.map((m) => m.month) ?? [];
  const flow = months.map((month, i) => Object.fromEntries([["month", month], ...sections.map((s) =>
    [s, Math.round(shown.filter((r) => r.section === s).reduce((t, r) => t + r.monthly_grid_flow[i].export_kwh, 0))])]));
  const colors = ["#F59E0B", "#132B4F", "#0D9488", "#D97706", "#94A3B8", "#0F766E"];

  function download() {
    const body = results.map((r, i) => [r.division, r.section, r.sol_inst_pack, r.expected_annual_export_kwh,
      r.expected_annual_import_kwh, decisions[i] ?? "Pending"].map(q).join(","));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([["division,section,kwp,export_kwh,import_kwh,officer_decision", ...body].join("\n")], { type: "text/csv" }));
    a.download = "officer_decisions.csv"; a.click();
    URL.revokeObjectURL(a.href);
  }

  const box = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";
  const btn = "rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50";
  const options: Record<string, string[]> = { division: divisions, ucrate_cat: metadata.tariffs.map((t) => t.code), phase: metadata.phases };

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-extrabold text-navy-900">DISCOM approval view</h2>
      <p className="text-sm text-slate-600">Advisory estimates. Consumption is assumed from a typical tariff profile; the officer makes every decision. Do not upload consumer names or IDs.</p>
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        {COLS.map((c) => (
          <label key={c} className="text-xs font-semibold text-slate-600">{c}
            {options[c] ? (
              <select className={box} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })}>
                {options[c].map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : <input className={box} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })} />}
          </label>
        ))}
        <div className="flex flex-wrap items-end gap-2 sm:col-span-4">
          <button className={btn} disabled={busy} onClick={() => run(() => [form])}>Check this connection</button>
          <button className={btn} disabled={busy} onClick={() => run(sample)}>Run demo batch</button>
          <label className="text-xs font-semibold text-slate-600">Upload batch CSV
            <input type="file" accept=".csv" className="block text-xs" onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (f) run(async () => parseCsv(await f.text()));
            }} />
          </label>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {results.length > 0 && (<>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <select className={`${box} mb-3 max-w-xs`} value={section} onChange={(e) => setSection(e.target.value)}>
            {["All sections", ...new Set(results.map((r) => r.section))].map((s) => <option key={s}>{s}</option>)}
          </select>
          <p className="mb-2 text-sm font-semibold text-navy-900">Expected monthly export to the grid, by section (kWh)</p>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={flow}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis /><Tooltip /><Legend />
              {sections.map((s, i) => <Bar key={s} dataKey={(row) => row[s]} name={s} stackId="x" fill={colors[i % colors.length]} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
          <table className="w-full text-left text-sm">
            <thead><tr>{["Section", "kWp", "Export kWh/yr", "Import kWh/yr", "Check", "Officer decision"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>{results.map((r, i) => (section === "All sections" || r.section === section) && (
              <tr key={i} className="border-t border-slate-100">
                <td className="p-2"><button className="underline" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{r.section}: monthly</button></td><td className="p-2">{r.sol_inst_pack}</td>
                <td className="p-2">{Math.round(r.expected_annual_export_kwh)}</td>
                <td className="p-2">{Math.round(r.expected_annual_import_kwh)}</td>
                <td className="p-2">{!r.known_division ? "Unknown division" : r.exceeds_sanctioned_load ? "Above sanctioned load" : "No rule triggered"}</td>
                <td className="flex gap-1 p-2">{["Recommend approve", "Flag for transformer check"].map((d) => (
                  <button key={d} aria-pressed={decisions[i] === d} onClick={() => setDecisions({ ...decisions, [i]: d })}
                    className={`rounded-md border px-2 py-1 text-xs ${decisions[i] === d ? "bg-navy-900 text-white" : "border-slate-300"}`}>{d}</button>
                ))}</td>
              </tr>))}</tbody>
          </table>
          {open !== null && results[open] && (
            <table className="mt-3 text-sm">
              <caption className="text-left font-semibold">Connection {open + 1}, {results[open].section}: monthly kWh</caption>
              <thead><tr><th className="p-1">Month</th><th className="p-1">Export</th><th className="p-1">Import</th></tr></thead>
              <tbody>{results[open].monthly_grid_flow.map((m) => (
                <tr key={m.month}><td className="p-1">{m.month}</td><td className="p-1">{Math.round(m.export_kwh)}</td><td className="p-1">{Math.round(m.import_kwh)}</td></tr>
              ))}</tbody>
            </table>
          )}
          <button className={`${btn} mt-3`} onClick={download}>Download decisions</button>
        </div>
      </>)}
    </div>
  );
}
