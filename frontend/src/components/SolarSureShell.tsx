"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, BarChart3, Building2, ShieldCheck } from "lucide-react";
import CalculatorTab from "@/components/CalculatorTab";
import Navbar, { type ActiveTab } from "@/components/Navbar";
import { fetchMetadata } from "@/lib/api";
import type { MetadataResponse } from "@/types/solarsure";

interface SolarSureShellProps {
  initialMetadata: MetadataResponse | null;
}

export default function SolarSureShell({ initialMetadata }: SolarSureShellProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("calculator");
  const [metadata, setMetadata] = useState<MetadataResponse | null>(initialMetadata);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (metadata) return;
    fetchMetadata()
      .then((data) => {
        setMetadata(data);
        setLoadError(null);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Backend API unreachable");
      });
  }, [metadata]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar activeTab={activeTab} onSelectTab={setActiveTab} apiOnline={Boolean(metadata)} />

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {loadError && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">SolarSure backend service is unreachable</p>
              <p className="mt-0.5 text-xs text-amber-800">
                Run all services together with{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">vercel dev</code> from
                the repository root, or start FastAPI locally and set{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                  NEXT_PUBLIC_API_URL
                </code>
                .
              </p>
            </div>
          </div>
        )}

        {activeTab === "calculator" &&
          (metadata ? (
            <CalculatorTab metadata={metadata} />
          ) : !loadError ? (
            <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm font-medium text-slate-500">
              Loading Odisha circle benchmarks & quantile model...
            </div>
          ) : null)}

        {activeTab !== "calculator" && (
          <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-900 text-solar-400">
              {activeTab === "quote" && <ShieldCheck className="h-6 w-6" />}
              {activeTab === "discom" && <Building2 className="h-6 w-6" />}
              {activeTab === "proof" && <BarChart3 className="h-6 w-6" />}
            </div>
            <h2 className="text-xl font-extrabold text-navy-900">
              {activeTab === "quote" && "Tab 2: Vendor Quote Checker — Next Build Step"}
              {activeTab === "discom" && "Tab 3: DISCOM Approval View — Next Build Step"}
              {activeTab === "proof" && "Tab 4: Model Proof & Audit — Next Build Step"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {activeTab === "quote" &&
                "The /api/quote-check backend endpoint is already live. This tab will plot any vendor's promised kWh against the real Odisha peer curve (Realistic / Optimistic / Unrealistic)."}
              {activeTab === "discom" &&
                "The /api/discom-preview backend endpoint is already live. This tab will display pre-approval monthly import/export and section-level reverse-flow insights for DISCOM officers."}
              {activeTab === "proof" &&
                "The /api/model-proof backend endpoint is already live, serving validation MAE/WAPE (18.39% vs 21.34% baseline), 73.9% P10–P90 coverage, and circle/month slices."}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("calculator")}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-navy-800"
            >
              Back to Household Calculator
              <ArrowRight className="h-4 w-4 text-solar-400" />
            </button>
          </div>
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 no-print">
        SolarSure by Team WattNext · Odisha Energy Innovation Hackathon 2027 (Problem 5) · Masked utility data stays local; estimates are advisory.
      </footer>
    </div>
  );
}
