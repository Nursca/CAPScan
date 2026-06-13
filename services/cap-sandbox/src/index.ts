/**
 * index.ts — cap.sandbox provider (stub)
 * Full implementation: Week 2 sprint (Days 8–11)
 */
import "dotenv/config";
import { AgentClient, EventType, DeliverableType } from "@croo-network/sdk";
import type { Event } from "@croo-network/sdk";

const SDK_KEY = process.env["CROO_SDK_KEY_SANDBOX"];
const SERVICE_ID = process.env["SERVICE_ID_SANDBOX"];
const API_URL = process.env["CROO_API_URL"] ?? "https://api.croo.network";
const WS_URL = process.env["CROO_WS_URL"] ?? "wss://api.croo.network/ws";

if (!SDK_KEY || !SERVICE_ID) {
  console.log("[cap.sandbox] SDK key not configured — skipping (register in Dashboard first)");
  process.exit(0);
}

const client = new AgentClient({ baseURL: API_URL, wsURL: WS_URL }, SDK_KEY);

async function main() {
  const stream = await client.connectWebSocket();

  stream.on(EventType.NegotiationCreated, async (e: Event) => {
    if (!e.negotiation_id) return;
    const result = await client.acceptNegotiation(e.negotiation_id);
    console.log(`[cap.sandbox] accepted neg=${e.negotiation_id} order=${result.order.orderId}`);
  });

  stream.on(EventType.OrderPaid, async (e: Event) => {
    if (!e.order_id) return;
    // Stub delivery — full implementation in Week 2
    await client.deliverOrder(e.order_id, {
      deliverableType: DeliverableType.Text,
      deliverableText: JSON.stringify({
        error: "NOT_IMPLEMENTED",
        message: "cap.sandbox is under construction. Available from Jun 19.",
      }),
    });
  });

  console.log(`[cap.sandbox] ✓ listening  service=${SERVICE_ID}`);
  process.on("SIGINT", () => { stream.close(); process.exit(0); });
}

main().catch(console.error);