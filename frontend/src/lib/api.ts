import type {
  EstimatePayload,
  EstimateResponse,
  MetadataResponse,
  QuoteCheckPayload,
  QuoteCheckResponse,
} from "@/types/solarsure";

/**
 * Resolve the API URL cleanly across Vercel Services and standalone local dev:
 * - Server runtime (SSR / Route Handlers): uses Vercel's injected `BACKEND_URL` service binding.
 * - Browser runtime: uses same-origin relative paths (`/api/...`), routed by `vercel.json` rewrites,
 *   unless `NEXT_PUBLIC_API_URL` is explicitly set (e.g. standalone `uvicorn` on port 8000).
 */
function buildUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    const serverBase =
      process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
    return new URL(normalizedPath, serverBase).toString();
  }
  const clientBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  return `${clientBase}${normalizedPath}`;
}

export async function fetchMetadata(): Promise<MetadataResponse> {
  const res = await fetch(buildUrl("/api/metadata"), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load Odisha metadata (${res.status})`);
  }
  return res.json();
}

export async function fetchMetadataServer(): Promise<MetadataResponse | null> {
  if (!process.env.BACKEND_URL && !process.env.NEXT_PUBLIC_API_URL) {
    return null;
  }
  try {
    return await fetchMetadata();
  } catch {
    return null;
  }
}

export async function runEstimate(payload: EstimatePayload): Promise<EstimateResponse> {
  const res = await fetch(buildUrl("/api/estimate"), {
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

export async function runQuoteCheck(payload: QuoteCheckPayload): Promise<QuoteCheckResponse> {
  const res = await fetch(buildUrl("/api/quote-check"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Quote check failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}
