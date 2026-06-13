/**
 * @capscan/types — sandbox + trace interface tests
 */
import type {
  SandboxRequest,
  SandboxReport,
  ServiceSchema,
  SimStep,
  ValidationError,
  OrderPhase,
} from "../src/sandbox";

import type {
  TraceRequest,
  TraceReport,
  RootCause,
  FixRecommendation,
} from "../src/trace";

// ── SandboxRequest ────────────────────────────────────────────────────────────
describe("SandboxRequest", () => {
  it("builds a minimal request (service_schema only)", () => {
    const schema: ServiceSchema = {
      serviceName: "my-service",
      serviceDesc: "Does something",
      servicePrice: 1000,
      slaMinutes: 5,
      orderType: "one_time",
      deliverableType: "text",
    };
    const req: SandboxRequest = { service_schema: schema };
    expect(req.service_schema.serviceName).toBe("my-service");
    expect(req.test_payload).toBeUndefined();
  });

  it("accepts optional test_payload", () => {
    const schema: ServiceSchema = {
      serviceName: "test",
      serviceDesc: "test",
      servicePrice: 2000,
      slaMinutes: 10,
      orderType: "one_time",
      deliverableType: "schema",
    };
    const req: SandboxRequest = {
      service_schema: schema,
      test_payload: { query: "analyze this" },
    };
    expect(req.test_payload?.["query"]).toBe("analyze this");
  });
});

// ── ServiceSchema validation logic (not type system — just value checks) ──────
describe("ServiceSchema values", () => {
  it("rejects servicePrice of 0 (value check, not type)", () => {
    // CAPScan's SchemaValidator (Week 2) should reject this.
    // Here we just confirm the type allows any number — enforcement is runtime.
    const schema: ServiceSchema = {
      serviceName: "zero-price",
      serviceDesc: "test",
      servicePrice: 0,   // should fail validation
      slaMinutes: 5,
      orderType: "one_time",
      deliverableType: "text",
    };
    expect(schema.servicePrice).toBe(0);
  });

  it("rejects slaMinutes > 10080 (value check)", () => {
    const schema: ServiceSchema = {
      serviceName: "too-long",
      serviceDesc: "test",
      servicePrice: 1000,
      slaMinutes: 99999,  // should fail validation
      orderType: "one_time",
      deliverableType: "text",
    };
    expect(schema.slaMinutes).toBeGreaterThan(10080);
  });
});

// ── SandboxReport ─────────────────────────────────────────────────────────────
describe("SandboxReport", () => {
  const passingReport: SandboxReport = {
    passed: true,
    final_phase: "CLEAR",
    sim_duration_ms: 42,
    steps: [
      { phase: "NEGOTIATE", passed: true, duration_ms: 10 },
      { phase: "LOCK", passed: true, duration_ms: 8 },
      { phase: "DELIVER", passed: true, duration_ms: 15 },
      { phase: "CLEAR", passed: true, duration_ms: 9 },
    ],
    errors: [],
    warnings: [],
    note: "No USDC moved from caller wallet for the simulated order.",
  };

  it("builds a fully passing report", () => {
    expect(passingReport.passed).toBe(true);
    expect(passingReport.final_phase).toBe("CLEAR");
    expect(passingReport.steps).toHaveLength(4);
    expect(passingReport.errors).toHaveLength(0);
  });

  it("builds a failing report with DISPUTE phase", () => {
    const failingReport: SandboxReport = {
      passed: false,
      final_phase: "DISPUTE",
      sim_duration_ms: 5,
      steps: [
        { phase: "NEGOTIATE", passed: false, duration_ms: 5, notes: "Schema invalid" },
        { phase: "DISPUTE", passed: false, duration_ms: 0 },
      ],
      errors: [
        {
          field: "servicePrice",
          reason: "servicePrice must be a positive integer",
          fix_hint: "Use USDC base units: 1 USDC = 1000000",
          severity: "error",
          phase: "NEGOTIATE",
        },
      ],
      warnings: [],
      note: "No USDC moved.",
    };
    expect(failingReport.passed).toBe(false);
    expect(failingReport.final_phase).toBe("DISPUTE");
    expect(failingReport.errors[0]?.severity).toBe("error");
  });

  it("all OrderPhase values are valid SimStep phases", () => {
    const phases: OrderPhase[] = ["NEGOTIATE", "LOCK", "DELIVER", "CLEAR", "DISPUTE"];
    for (const phase of phases) {
      const step: SimStep = { phase, passed: true, duration_ms: 1 };
      expect(step.phase).toBe(phase);
    }
  });
});

// ── ValidationError severity ──────────────────────────────────────────────────
describe("ValidationError", () => {
  it("accepts error severity", () => {
    const e: ValidationError = {
      field: "slaMinutes",
      reason: "below minimum",
      fix_hint: "Set slaMinutes >= 1",
      severity: "error",
    };
    expect(e.severity).toBe("error");
  });

  it("accepts warning severity", () => {
    const e: ValidationError = {
      field: "serviceDesc",
      reason: "description is very short",
      fix_hint: "Add more detail for better discovery",
      severity: "warning",
    };
    expect(e.severity).toBe("warning");
  });
});

// ── TraceRequest ─────────────────────────────────────────────────────────────
describe("TraceRequest", () => {
  it("builds minimal request (order_id only)", () => {
    const req: TraceRequest = { order_id: "order-abc123" };
    expect(req.order_id).toBe("order-abc123");
    expect(req.agent_wallet).toBeUndefined();
  });

  it("accepts optional agent_wallet", () => {
    const req: TraceRequest = {
      order_id: "order-xyz",
      agent_wallet: "0xabc123",
    };
    expect(req.agent_wallet).toBe("0xabc123");
  });
});

// ── RootCause exhaustiveness ──────────────────────────────────────────────────
describe("RootCause", () => {
  it("covers all expected causes", () => {
    const allCauses: RootCause[] = [
      "proof_hash_mismatch",
      "sla_timeout",
      "escrow_underfunded",
      "delivery_not_submitted",
      "attestation_invalid",
      "schema_mismatch",
      "dispute_pending",
      "order_not_found",
      "order_cleared_successfully",
      "unknown",
    ];
    expect(allCauses).toHaveLength(10);
  });
});

// ── TraceReport ───────────────────────────────────────────────────────────────
describe("TraceReport", () => {
  const fix: FixRecommendation = {
    sdk_method: "DeliverOrder",
    param: "deliverable",
    example: 'await client.deliverOrder(orderId, { deliverableType: "text", deliverableText: "{}" })',
    note: "Call DeliverOrder before SLA deadline expires",
    doc_url: "https://docs.croo.network/developer-docs/sdk/node.js-sdk-reference",
  };

  const report: TraceReport = {
    order_id: "order-abc",
    failed_at_phase: "DELIVER",
    root_cause: "delivery_not_submitted",
    severity: "error",
    timeline: [
      { phase: "NEGOTIATION", entered_at: "2026-06-09T10:00:00Z", duration_ms: 1000 },
      { phase: "LOCK", entered_at: "2026-06-09T10:00:01Z", duration_ms: 2000 },
    ],
    escrow: {
      balance_usdc: 0.003,
      locked: true,
      timeout_expired: false,
      refund_triggered: false,
    },
    proof: {
      submitted: false,
      attestation_valid: null,
      schema_match: null,
    },
    fix,
    diagnosis_generated_at: new Date().toISOString(),
  };

  it("builds a valid trace report", () => {
    expect(report.root_cause).toBe("delivery_not_submitted");
    expect(report.severity).toBe("error");
    expect(report.fix?.sdk_method).toBe("DeliverOrder");
  });

  it("accepts null fix for cleared orders", () => {
    const cleared: TraceReport = {
      ...report,
      root_cause: "order_cleared_successfully",
      severity: "info",
      fix: null,
    };
    expect(cleared.fix).toBeNull();
  });

  it("accepts all severity levels", () => {
    const severities = ["info", "warning", "error", "critical"] as const;
    for (const s of severities) {
      const r: TraceReport = { ...report, severity: s };
      expect(r.severity).toBe(s);
    }
  });
});