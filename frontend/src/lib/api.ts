import type {
  DiscomPreviewPayload,
  DiscomPreviewResponse,
  EstimatePayload,
  EstimateResponse,
  MetadataResponse,
  ModelProofResponse,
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

async function postJson<TReq, TRes>(path: string, payload: TReq): Promise<TRes> {
  const res = await fetch(buildUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Request failed (${res.status}): ${errText}`);
  }
  return res.json();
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

export function runEstimate(payload: EstimatePayload): Promise<EstimateResponse> {
  return postJson<EstimatePayload, EstimateResponse>("/api/estimate", payload);
}

export function runQuoteCheck(payload: QuoteCheckPayload): Promise<QuoteCheckResponse> {
  return postJson<QuoteCheckPayload, QuoteCheckResponse>("/api/quote-check", payload);
}

export function runDiscomPreview(payload: DiscomPreviewPayload): Promise<DiscomPreviewResponse> {
  return postJson<DiscomPreviewPayload, DiscomPreviewResponse>("/api/discom-preview", payload);
}

export async function fetchModelProof(): Promise<ModelProofResponse> {
  const res = await fetch(buildUrl("/api/model-proof"), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load model validation proof (${res.status})`);
  }
  return res.json();
}
