import SolarSureShell from "@/components/SolarSureShell";
import { fetchMetadataServer } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function DiscomPage() {
  const initialMetadata = await fetchMetadataServer();
  return <SolarSureShell initialMetadata={initialMetadata} initialTab="discom" />;
}
