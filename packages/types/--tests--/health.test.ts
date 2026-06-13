/**
 * @capscan/types — health interface tests
 *
 * These tests verify that the HealthReport and HealthRequest
 * types are correctly shaped. They're compile-time as much as
 * runtime — if any field is missing or wrong type, tsc fails.
 */
import type {
  HealthRequest,
  HealthReport,
  HealthErrorResponse,
  TrustTier,
  DailyBreakdown,
} from "../src/health";

// ── TrustTier ────────────────────────────────────────────────────────────────
describe("TrustTier", () => {
  it("accepts all four valid tiers", () => {
    const tiers: TrustTier[] = ["A", "B", "C", "F"];
    expect(tiers).toHaveLength(4);
  });
});

// ── HealthRequest ─────────────────────────────────────────────────────────────
describe("HealthRequest", () => {
  it("builds a minimal valid request (agent_id only)", () => {
    const req: HealthRequest = { agent_id: "agent-abc123" };
    expect(req.agent_id).toBe("agent-abc123");
    expect(req.include_history).toBeUndefined();
  });

  it("builds a full request with include_history", () => {
    const req: HealthRequest = {
      agent_id: "agent-xyz",
      include_history: true,
    };
    expect(req.include_history).toBe(true);
  });

  it("allows include_history to be false", () => {
    const req: HealthRequest = {
      agent_id: "agent-xyz",
      include_history: false,
    };
    expect(req.include_history).toBe(false);
  });
});

// ── HealthReport ─────────────────────────────────────────────────────────────
describe("HealthReport", () => {
  const validReport: HealthReport = {
    agent_id: "agent-abc",
    trust_tier: "A",
    success_rate: 0.98,
    total_orders: 42,
    avg_delivery_ms: 1200,
    pts_current: 150,
    pts_delta_7d: 20,
    sla_breach_rate: 0.02,
    last_order_at: "2026-06-09T10:00:00.000Z",
    cached: false,
    generated_at: new Date().toISOString(),
  };

  it("accepts a minimal valid report (no history)", () => {
    expect(validReport.trust_tier).toBe("A");
    expect(validReport.history).toBeUndefined();
  });

  it("accepts success_rate boundary: 0.0", () => {
    const r: HealthReport = { ...validReport, success_rate: 0.0 };
    expect(r.success_rate).toBe(0.0);
  });

  it("accepts success_rate boundary: 1.0", () => {
    const r: HealthReport = { ...validReport, success_rate: 1.0 };
    expect(r.success_rate).toBe(1.0);
  });

  it("accepts all four trust tiers", () => {
    const tiers: TrustTier[] = ["A", "B", "C", "F"];
    for (const tier of tiers) {
      const r: HealthReport = { ...validReport, trust_tier: tier };
      expect(r.trust_tier).toBe(tier);
    }
  });

  it("accepts optional history array", () => {
    const breakdown: DailyBreakdown = {
      date: "2026-06-09",
      orders: 10,
      cleared: 9,
      disputed: 1,
    };
    const r: HealthReport = { ...validReport, history: [breakdown] };
    expect(r.history).toHaveLength(1);
    expect(r.history?.[0]?.cleared).toBe(9);
  });

  it("cached flag can be true", () => {
    const r: HealthReport = { ...validReport, cached: true };
    expect(r.cached).toBe(true);
  });
});

// ── HealthErrorResponse ───────────────────────────────────────────────────────
describe("HealthErrorResponse", () => {
  it("accepts AGENT_NOT_FOUND error", () => {
    const err: HealthErrorResponse = {
      error: "AGENT_NOT_FOUND",
      agent_id: "agent-missing",
    };
    expect(err.error).toBe("AGENT_NOT_FOUND");
  });

  it("accepts RPC_TIMEOUT error with partial flag", () => {
    const err: HealthErrorResponse = {
      error: "RPC_TIMEOUT",
      partial: true,
      retry: true,
      message: "Base L2 RPC timeout",
    };
    expect(err.partial).toBe(true);
    expect(err.retry).toBe(true);
  });

  it("accepts INVALID_INPUT error with field and reason", () => {
    const err: HealthErrorResponse = {
      error: "INVALID_INPUT",
      field: "agent_id",
      reason: "agent_id must be a non-empty string",
    };
    expect(err.field).toBe("agent_id");
  });

  it("accepts INTERNAL_ERROR", () => {
    const err: HealthErrorResponse = {
      error: "INTERNAL_ERROR",
      message: "Unexpected error",
      retry: true,
    };
    expect(err.error).toBe("INTERNAL_ERROR");
  });
});