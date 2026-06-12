// -----------------------------------------------
// agent.health — request & response types
// -----------------------------------------------

export interface HealthRequest {
  /** Required. The CAP agent ID to inspect. */
  agent_id: string;
  /** Optional. Include 7-day daily order breakdown. Default: false */
  include_history?: boolean;
}

export type TrustTier = "A" | "B" | "C" | "F";

export interface DailyBreakdown {
  date: string;        // ISO date string YYYY-MM-DD
  orders: number;
  cleared: number;
  disputed: number;
}

export interface HealthReport {
  agent_id: string;
  trust_tier: TrustTier;
  success_rate: number;       // 0.0 – 1.0
  total_orders: number;
  avg_delivery_ms: number;
  pts_current: number;
  pts_delta_7d: number;
  sla_breach_rate: number;    // 0.0 – 1.0
  last_order_at: string;      // ISO timestamp
  cached: boolean;
  generated_at: string;       // ISO timestamp
  history?: DailyBreakdown[];
}

export interface HealthErrorResponse {
  error: "AGENT_NOT_FOUND" | "RPC_TIMEOUT" | "INVALID_INPUT" | "INTERNAL_ERROR";
  agent_id?: string;
  field?: string;
  reason?: string;
  partial?: boolean;
  message?: string;
  retry?: boolean;
}