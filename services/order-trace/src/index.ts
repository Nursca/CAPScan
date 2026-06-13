/**
 * index.ts — order.trace provider (stub)
 * Full implementation: Week 3 sprint (Days 15–17)
 */
import "dotenv/config";
import { AgentClient, EventType, DeliverableType } from "@croo-network/sdk";
import type { Event } from "@croo-network/sdk";

const SDK_KEY = process.env["CROO_SDK_KEY_TRACE"];
const SERVICE_ID = process.env["SERVICE_ID_TRACE"];
const API_URL = process.env["CROO_API_URL"] ?? "https://api.croo.network";
const WS_URL = process.env["CROO_WS_URL"] ?? "wss://api.croo.network/ws";

if (!SDK_KEY || !SERVICE_ID) {
  console.log("[order.trace] SDK key not configured — skipping (register in Dashboard first)");
  process.exit(0);
}

const client = new AgentClient({ baseURL: API_URL, wsURL: WS_URL }, SDK_KEY);

async function main() {
  const stream = await client.connectWebSocket();

  stream.on(EventType.NegotiationCreated, async (e: Event) => {
    if (!e.negotiation_id) return;
    const result = await client.acceptNegotiation(e.negotiation_id);
    console.log(`[order.trace] accepted neg=${e.negotiation_id} order=${result.order.orderId}`);
  });

  stream.on(EventType.OrderPaid, async (e: Event) => {
    if (!e.order_id) return;
    await client.deliverOrder(e.order_id, {
      deliverableType: DeliverableType.Text,
      deliverableText: JSON.stringify({
        error: "NOT_IMPLEMENTED",
        message: "order.trace is under construction. Available from Jun 26.",
      }),
    });
  });

  console.log(`[order.trace] ✓ listening  service=${SERVICE_ID}`);
  process.on("SIGINT", () => { stream.close(); process.exit(0); });
}

main().catch(console.error);