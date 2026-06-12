// -----------------------------------------------
// cap.sandbox — request & response types
// -----------------------------------------------

export type OrderPhase = "NEGOTIATE" | "LOCK" | "DELIVER" | "CLEAR" | "DISPUTE";
export type DeliverableType = "text" | "schema";
export type RequirementsType = "text" | "schema" | "none";

export interface ServiceSchema {
  serviceName: string;
  serviceDesc: string;
  servicePrice: number;           // USDC 6-decimal base units (e.g. 1000 = 0.001 USDC)
  slaMinutes: number;
  orderType: "one_time";
  deliverableType: DeliverableType;
  requirementsType?: RequirementsType;
  requirement?: Record<string, string>;
}

export interface SandboxRequest {
  service_schema: ServiceSchema;
  test_payload?: Record<string, unknown>; // Optional sample input to validate
}

export interface SimStep {
  phase: OrderPhase;
  passed: boolean;
  duration_ms: number;
  notes?: string;
}

export interface ValidationError {
  field: string;
  reason: string;
  fix_hint: string;
  severity: "error" | "warning";
  phase?: OrderPhase;    // which lifecycle phase this error surfaces in
}

export interface SandboxReport {
  passed: boolean;
  final_phase: "CLEAR" | "DISPUTE";
  sim_duration_ms: number;
  steps: SimStep[];
  errors: ValidationError[];
  warnings: ValidationError[];
  note: string;
}