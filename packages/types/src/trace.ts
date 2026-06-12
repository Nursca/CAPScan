// -----------------------------------------------
// order.trace — request & response types
// -----------------------------------------------

export type RootCause =
  | "proof_hash_mismatch"
  | "sla_timeout"
  | "escrow_underfunded"
  | "delivery_not_submitted"
  | "attestation_invalid"
  | "schema_mismatch"
  | "dispute_pending"
  | "order_not_found"
  | "order_cleared_successfully"
  | "unknown";

export interface TraceRequest {
  /** Required. The CAP order ID to diagnose. */
  order_id: string;
  /** Optional. Caller's AA wallet for provider-side context. */
  agent_wallet?: string;
}

export interface TimelineEntry {
  phase: string;
  entered_at: string;    // ISO timestamp
  duration_ms: number;
}

export interface FixRecommendation {
  sdk_method: string;
  param?: string;
  current_value?: string;
  recommended_value?: string;
  example?: string;
  note?: string;
  doc_url?: string;
}

export interface TraceReport {
  order_id: string;
  failed_at_phase: string;
  root_cause: RootCause;
  severity: "info" | "warning" | "error" | "critical";
  timeline: TimelineEntry[];
  escrow: {
    balance_usdc: number;
    locked: boolean;
    timeout_expired: boolean;
    refund_triggered: boolean;
  };
  proof: {
    submitted: boolean;
    attestation_valid: boolean | null;
    schema_match: boolean | null;
  };
  fix: FixRecommendation | null;
  diagnosis_generated_at: string;
}

export interface TraceErrorResponse {
  error: "ORDER_NOT_FOUND" | "RPC_TIMEOUT" | "INVALID_INPUT" | "INTERNAL_ERROR";
  order_id?: string;
  message?: string;
  retry?: boolean;
}

// On-chain state shapes returned by Base L2 RPC reads
export interface CAPCoreState {
  order_id: string;
  current_phase: "NEGOTIATION" | "LOCK" | "DELIVER" | "CLEAR" | "DISPUTE";
  phase_timestamps: Record<string, number>;
  last_transition_tx: string;
  execution_mark: boolean;
  dispute_flag: boolean;
  provider_id: string;
  requester_id: string;
  expected_hash?: string;
}

export interface CAPVaultState {
  order_id: string;
  escrow_balance_usdc: number;
  required_usdc?: number;
  lock_timestamp: number;
  timeout_deadline: number;
  timeout_expired: boolean;
  refund_triggered: boolean;
  fee_split: {
    platform_bps: number;
    provider_bps: number;
  };
}

export interface DeliveryProof {
  submitted: boolean;
  result_hash: string | null;
  execution_log_hash: string | null;
  attestation_valid: boolean | null;
  schema_match: boolean | null;
}