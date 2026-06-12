/**
 * index.ts — cap.sandbox provider (stub)
 *
 * Full implementation in Week 2 sprint (Days 8–11).
 * This stub lets the monorepo compile cleanly from Day 1.
 */
import "dotenv/config";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AgentClient } = require("@croo-network/sdk");

const SDK_KEY = process.env["CROO_SDK_KEY_SANDBOX"];
const SERVICE_ID = process.env["SERVICE_ID_SANDBOX"];

if (SDK_KEY && SERVICE_ID) {
  const client = new AgentClient(SDK_KEY);
  client.connect();
  console.log(`[cap.sandbox] Provider listening on service: ${SERVICE_ID}`);
} else {
  console.log("[cap.sandbox] Skipping — SDK key not yet configured. Run setup first.");
}