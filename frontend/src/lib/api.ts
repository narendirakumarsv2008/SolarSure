import type { EstimatePayload, EstimateResponse, MetadataResponse } from "@/types/solarsure";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export async function fetchMetadata(): Promise<MetadataResponse> {
  const res = await fetch(`${API_BASE}/api/metadata`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load Odisha metadata (${res.status})`);
  }
  return res.json();
}

export async function runEstimate(payload: EstimatePayload): Promise<EstimateResponse> {
  const res = await fetch(`${API_BASE}/api/estimate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calculation failed (${res.status}): ${errText}`);
  }
  return res.json();
}
