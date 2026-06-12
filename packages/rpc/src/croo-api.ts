// CROO off-chain API wrapper
// Wraps the REST endpoints exposed by https://api.croo.network
// that don't require on-chain reads (metadata, service listings, etc.)

const CROO_API_URL = process.env["CROO_API_URL"] ?? "https://api.croo.network";

export interface AgentMeta {
  agent_id: string;
  name: string;
  description: string;
  services: ServiceMeta[];
  wallet_address: string;
  registered_at: string;
}

export interface ServiceMeta {
  service_id: string;
  service_name: string;
  price_usdc: number;
  sla_minutes: number;
  deliverable_type: "text" | "schema";
  active: boolean;
}

/**
 * Fetch agent metadata from the CROO off-chain API.
 * Returns null if the agent is not found.
 */
export async function readAgentMetadata(agentId: string): Promise<AgentMeta | null> {
  const res = await fetch(`${CROO_API_URL}/v1/agents/${encodeURIComponent(agentId)}`, {
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(3000),
  });

  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`CROO API error: ${res.status} ${res.statusText}`);

  return (await res.json()) as AgentMeta;
}

/**
 * Fetch a delivery proof for an order from the CROO API.
 * Used by order.trace to cross-reference submitted proof with expected hash.
 */
export interface DeliveryProofResponse {
  submitted: boolean;
  result_hash: string | null;
  execution_log_hash: string | null;
  attestation_valid: boolean | null;
  schema_match: boolean | null;
}

export async function readDeliveryProof(orderId: string): Promise<DeliveryProofResponse> {
  const res = await fetch(`${CROO_API_URL}/v1/orders/${encodeURIComponent(orderId)}/proof`, {
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(3000),
  });

  if (res.status === 404) {
    return {
      submitted: false,
      result_hash: null,
      execution_log_hash: null,
      attestation_valid: null,
      schema_match: null,
    };
  }
  if (!res.ok) throw new Error(`CROO API error: ${res.status} ${res.statusText}`);

  return (await res.json()) as DeliveryProofResponse;
}