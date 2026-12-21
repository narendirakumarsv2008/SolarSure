"use client";

import { Calculator, ShieldCheck, Building2, BarChart3, Sparkles } from "lucide-react";

export type ActiveTab = "calculator" | "quote" | "discom" | "proof";

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  apiOnline: boolean;
}

const TABS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  ready: boolean;
}[] = [
  { id: "calculator", label: "Household Calculator", shortLabel: "Calculator", icon: Calculator, ready: true },
  { id: "quote", label: "Quote Checker", shortLabel: "Quote Check", icon: ShieldCheck, ready: false },
  { id: "discom", label: "DISCOM View", shortLabel: "DISCOM", icon: Building2, ready: false },
  { id: "proof", label: "Model Proof", shortLabel: "Model Proof", icon: BarChart3, ready: false },
];

export default function Navbar({ activeTab, onSelectTab, apiOnline }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-navy-900 text-white shadow-sm no-print">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-solar-400 to-solar-600 shadow-md shadow-solar-500/25">
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-navy-950" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-white">
                  Solar<span className="text-solar-400">Sure</span>
                </span>
                <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-solar-100 sm:inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-solar-400" />
                  WattNext · Problem 5
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Calibrated on 1,100 real Odisha rooftop-solar consumers
              </p>
            </div>
          </div>

          {/* Status Pill */}
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-navy-800/80 px-3 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400 animate-pulse"
              }`}
            />
            <span className="font-medium text-slate-200">
              {apiOnline ? "Quantile ML + Python Bill Engine Live" : "Connecting to FastAPI Engine..."}
            </span>
          </div>
        </div>

        {/* Tab Strip */}
        <nav className="-mb-px flex gap-1 overflow-x-auto pb-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`group flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  isActive
                    ? "border-solar-400 text-solar-400"
                    : "border-transparent text-slate-300 hover:border-white/30 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                {!tab.ready && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    Stage 2 Next
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
