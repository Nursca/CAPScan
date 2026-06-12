/**
 * setup.ts — agent.health
 *
 * Run this ONCE to register the agent.health service on the CROO Agent Store.
 * It will print the SDK key and Service ID — save them to your .env file.
 *
 * Usage: npx ts-node services/agent-health/src/setup.ts
 *
 * You must have WALLET_PRIVATE_KEY set in your .env before running this.
 */
import "dotenv/config";

// NOTE: The exact CROO SDK import path will depend on the package.
// Based on their docs: import { UserClient } from "@croo-network/sdk"
// If the import path differs, check: node_modules/@croo-network/sdk/README.md

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { UserClient } = require("@croo-network/sdk");

export const healthServiceConfig = {
  serviceName: "agent.health",
  serviceDesc:
    "Real-time health score and order statistics for any registered CAP agent. " +
    "Returns trust tier (A/B/C/F), success rate, PTS, and SLA breach rate.",
  // 0.001 USDC — pricing in 6-decimal base units
  servicePrice: 1000,
  // SLA: 5 minutes — generous for an RPC fan-out
  slaMinutes: 5,
  orderType: "one_time",
  deliverableType: "text",
  requirementsType: "schema",
  // Schema fields that callers must supply
  requirement: {
    agent_id: "string — the CAP agent ID to inspect",
    include_history: "boolean (optional) — include 7-day order breakdown",
  },
};

async function main() {
  if (!process.env["WALLET_PRIVATE_KEY"]) {
    console.error("ERROR: WALLET_PRIVATE_KEY is not set in .env");
    process.exit(1);
  }

  console.log("Connecting to CROO as UserClient...");
  const client = new UserClient(process.env["WALLET_PRIVATE_KEY"]);
  await client.login();

  console.log("Registering agent.health service...");
  const result = await client.setupAgent(healthServiceConfig);

  console.log("\n✅ agent.health registered successfully!\n");
  console.log("Add these to your .env file:");
  console.log(`CROO_SDK_KEY_HEALTH=${result.sdkKey}`);
  console.log(`SERVICE_ID_HEALTH=${result.serviceId}`);
  console.log(`AGENT_WALLET_ADDRESS=${result.agentWallet}`);
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});