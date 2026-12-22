"use client";

import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import CalculatorTab from "@/components/CalculatorTab";
import DiscomTab from "@/components/DiscomTab";
import ModelProofTab from "@/components/ModelProofTab";
import Navbar, { type ActiveTab } from "@/components/Navbar";
import QuoteCheckerTab from "@/components/QuoteCheckerTab";
import { fetchMetadata } from "@/lib/api";
import type { MetadataResponse } from "@/types/solarsure";

interface SolarSureShellProps {
  initialMetadata: MetadataResponse | null;
  initialTab?: ActiveTab;
}

export default function SolarSureShell({ initialMetadata, initialTab = "calculator" }: SolarSureShellProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [metadata, setMetadata] = useState<MetadataResponse | null>(initialMetadata);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quotePrefill, setQuotePrefill] = useState<{
    circle?: string;
    division?: string;
    capacity?: number;
  }>({});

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

  const handleJumpToQuoteCheck = (circle: string, division: string, capacityKwp: number) => {
    setQuotePrefill({ circle, division, capacity: capacityKwp });
    setActiveTab("quote");
  };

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
            <CalculatorTab metadata={metadata} onJumpToQuoteCheck={handleJumpToQuoteCheck} />
          ) : !loadError ? (
            <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm font-medium text-slate-500">
              Loading Odisha circle benchmarks & quantile model...
            </div>
          ) : null)}

        {activeTab === "quote" &&
          (metadata ? (
            <QuoteCheckerTab
              metadata={metadata}
              initialCircle={quotePrefill.circle}
              initialDivision={quotePrefill.division}
              initialCapacity={quotePrefill.capacity}
            />
          ) : null)}

        {activeTab === "discom" && (metadata ? <DiscomTab metadata={metadata} /> : null)}

        {activeTab === "proof" && <ModelProofTab />}
      </div>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 no-print">
        SolarSure by Team WattNext · Odisha Energy Innovation Hackathon 2027 (Problem 5) · Masked utility data stays local; estimates are advisory.
      </footer>
    </div>
  );
}
