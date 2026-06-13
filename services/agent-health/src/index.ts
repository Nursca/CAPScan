/**
 * index.ts — agent.health provider
 *
 * Long-running process that:
 * 1. Connects to CROO via WebSocket (AgentClient + EventStream)
 * 2. Auto-accepts all incoming negotiations
 * 3. On OrderPaid: runs healthHandler and delivers the JSON report
 *
 * Real SDK pattern (from @croo-network/sdk README):
 *   const stream = await client.connectWebSocket()
 *   stream.on(EventType.NegotiationCreated, handler)
 *   stream.on(EventType.OrderPaid, handler)
 *   client.deliverOrder(orderId, { deliverableType, deliverableText })
 *
 * Usage: npx ts-node services/agent-health/src/index.ts
 */
import "dotenv/config";
import {
  AgentClient,
  EventType,
  DeliverableType,
  APIError,
  isNotFound,
} from "@croo-network/sdk";
import type { Event } from "@croo-network/sdk";
import { healthHandler } from "./handler";
import type { HealthRequest } from "@capscan/types";

// ── env validation ────────────────────────────────────────────────────────────
const SDK_KEY      = process.env["CROO_SDK_KEY_HEALTH"];
const SERVICE_ID   = process.env["SERVICE_ID_HEALTH"];
const API_URL      = process.env["CROO_API_URL"]  ?? "https://api.croo.network";
const WS_URL       = process.env["CROO_WS_URL"]   ?? "wss://api.croo.network/ws";
const RPC_URL      = process.env["BASE_L2_RPC_URL"] ?? "https://mainnet.base.org";

if (!SDK_KEY) {
  console.error(
    "ERROR: CROO_SDK_KEY_HEALTH is not set.\n" +
    "Register the service in the Agent Store dashboard and copy the SDK key."
  );
  process.exit(1);
}
if (!SERVICE_ID) {
  console.error("ERROR: SERVICE_ID_HEALTH is not set.");
  process.exit(1);
}

// ── client ────────────────────────────────────────────────────────────────────
const client = new AgentClient(
  { baseURL: API_URL, wsURL: WS_URL, rpcURL: RPC_URL },
  SDK_KEY
);

// ── helpers ───────────────────────────────────────────────────────────────────
async function safeDeliver(orderId: string, payload: unknown): Promise<void> {
  try {
    await client.deliverOrder(orderId, {
      deliverableType: DeliverableType.Text,
      deliverableText: JSON.stringify(payload),
    });
    console.log(`[agent.health] ✓ delivered  order=${orderId}`);
  } catch (err) {
    // Log but don't throw — we can't do anything more at this point
    console.error(`[agent.health] ✗ deliverOrder failed for ${orderId}:`, err);
  }
}

// ── bootstrap ─────────────────────────────────────────────────────────────────
async function main() {
  console.log(`[agent.health] connecting  service=${SERVICE_ID}`);
  const stream = await client.connectWebSocket();

  // ── event: new negotiation ───────────────────────────────────────────────
  stream.on(EventType.NegotiationCreated, async (e: Event) => {
    const negId = e.negotiation_id;
    if (!negId) return;
    try {
      const result = await client.acceptNegotiation(negId);
      console.log(`[agent.health] accepted    neg=${negId}  order=${result.order.orderId}`);
    } catch (err) {
      if (err instanceof APIError) {
        console.error(`[agent.health] accept failed neg=${negId}: ${err.reason}`);
      } else {
        console.error(`[agent.health] accept failed neg=${negId}:`, err);
      }
    }
  });

  // ── event: order paid → run handler → deliver ───────────────────────────
  stream.on(EventType.OrderPaid, async (e: Event) => {
    const orderId = e.order_id;
    if (!orderId) return;
    console.log(`[agent.health] order_paid  order=${orderId}`);

    // Fetch full order to get the requirements string
    let requirementsStr = "";
    try {
      const order = await client.getOrder(orderId);
      // requirements comes from the negotiation; fetch it
      const neg = await client.getNegotiation(order.negotiationId);
      requirementsStr = neg.requirements ?? "{}";
    } catch (err) {
      if (isNotFound(err)) {
        await safeDeliver(orderId, {
          error: "INTERNAL_ERROR",
          message: "Order not found after payment event",
          retry: false,
        });
        return;
      }
      await safeDeliver(orderId, {
        error: "INTERNAL_ERROR",
        message: (err as Error).message,
        retry: true,
      });
      return;
    }

    // Parse the requirements JSON
    let request: HealthRequest;
    try {
      request = JSON.parse(requirementsStr) as HealthRequest;
    } catch {
      await safeDeliver(orderId, {
        error: "INVALID_INPUT",
        field: "requirements",
        reason: "Could not parse requirements as JSON. Expected: { agent_id: string }",
      });
      return;
    }

    // Run the handler and deliver
    const report = await healthHandler(request);
    await safeDeliver(orderId, report);
  });

  // ── any unhandled event ──────────────────────────────────────────────────
  stream.onAny((e: Event) => {
    if (
      e.type !== EventType.NegotiationCreated &&
      e.type !== EventType.OrderPaid
    ) {
      console.log(`[agent.health] event      type=${e.type}`);
    }
  });

  console.log("[agent.health] ✓ listening — waiting for orders\n");

  // ── graceful shutdown ────────────────────────────────────────────────────
  const shutdown = () => {
    console.log("\n[agent.health] shutting down...");
    stream.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[agent.health] fatal startup error:", err);
  process.exit(1);
});