/**
 * index.ts — cap.trace provider (stub)
 *
 * Full implementation in Week 2 sprint (Days 8–11).
 * This stub lets the monorepo compile cleanly from Day 1.
 */
import "dotenv/config";
import process from "process";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AgentClient } = require("@croo-network/sdk");

const SDK_KEY = process.env["CROO_SDK_KEY_TRACE"];
const SERVICE_ID = process.env["SERVICE_ID_TRACE"];

if (SDK_KEY && SERVICE_ID) {
  const client = new AgentClient(SDK_KEY);
  client.connect();
  console.log(`[cap.trace] Provider listening on service: ${SERVICE_ID}`);
} else {
  console.log("[cap.trace] Skipping — SDK key not yet configured. Run setup first.");
}