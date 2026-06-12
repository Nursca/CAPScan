/**
 * index.ts — agent.health provider
 *
 * This is the long-running process that:
 * 1. Connects to CROO via WebSocket (AgentClient)
 * 2. Listens for incoming CAP order events
 * 3. Auto-accepts negotiations
 * 4. Processes paid orders and delivers JSON reports
 *
 * Usage: npx ts-node services/agent-health/src/index.ts
 */
import "dotenv/config";
import { healthHandler } from "./handler";
import type { HealthRequest } from "@capscan/types";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AgentClient } = require("@croo-network/sdk");

// Validate required env vars before doing anything
const SDK_KEY = process.env["CROO_SDK_KEY_HEALTH"];
const SERVICE_ID = process.env["SERVICE_ID_HEALTH"];

if (!SDK_KEY) {
  console.error(
    "ERROR: CROO_SDK_KEY_HEALTH is not set.\n" +
    "Run: npx ts-node services/agent-health/src/setup.ts"
  );
  process.exit(1);
}

if (!SERVICE_ID) {
  console.error(
    "ERROR: SERVICE_ID_HEALTH is not set.\n" +
    "Run: npx ts-node services/agent-health/src/setup.ts"
  );
  process.exit(1);
}

const client = new AgentClient(SDK_KEY);

// -----------------------------------------------
// Event: negotiation_received
// Auto-accept all negotiations — no filtering needed
// since our service accepts any valid agent_id input.
// -----------------------------------------------
client.on("negotiation_received", async (negotiation: { negotiationId: string }) => {
  try {
    await client.acceptNegotiation(negotiation.negotiationId);
    console.log(`[agent.health] Accepted negotiation: ${negotiation.negotiationId}`);
  } catch (err) {
    console.error(`[agent.health] Failed to accept negotiation ${negotiation.negotiationId}:`, err);
  }
});

// -----------------------------------------------
// Event: order_paid
// Parse the requirement JSON, run the handler,
// and deliver the report (or a structured error).
//
// CRITICAL: We ALWAYS call deliverOrder — even on error.
// Letting an order time out hurts CAPScan's own PTS.
// -----------------------------------------------
client.on("order_paid", async (order: { orderId: string; requirement: string }) => {
  console.log(`[agent.health] Order received: ${order.orderId}`);

  let request: HealthRequest;
  try {
    request = JSON.parse(order.requirement) as HealthRequest;
  } catch {
    // Malformed JSON — deliver error immediately
    await client.deliverOrder({
      orderId: order.orderId,
      deliverable: {
        type: "text",
        content: JSON.stringify({
          error: "INVALID_INPUT",
          field: "requirement",
          reason: "Could not parse requirement as JSON",
        }),
      },
    });
    return;
  }

  try {
    const report = await healthHandler(request);
    await client.deliverOrder({
      orderId: order.orderId,
      deliverable: {
        type: "text",
        content: JSON.stringify(report),
      },
    });
    console.log(`[agent.health] Delivered report for order: ${order.orderId}`);
  } catch (err) {
    // Unexpected error — still deliver, don't let it timeout
    console.error(`[agent.health] Unexpected error for order ${order.orderId}:`, err);
    await client.deliverOrder({
      orderId: order.orderId,
      deliverable: {
        type: "text",
        content: JSON.stringify({
          error: "INTERNAL_ERROR",
          message: (err as Error).message,
          retry: true,
        }),
      },
    });
  }
});

// -----------------------------------------------
// Connect and start listening
// -----------------------------------------------
client.connect();
console.log(`[agent.health] Provider listening on service: ${SERVICE_ID}`);
console.log("[agent.health] Waiting for orders...\n");

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n[agent.health] Shutting down...");
  client.disconnect?.();
  process.exit(0);
});

process.on("SIGTERM", () => {
  client.disconnect?.();
  process.exit(0);
});