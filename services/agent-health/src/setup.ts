/**
 * setup.ts — agent.health
 *
 * NOTE: As of the current CROO SDK, agent/service registration is handled
 * entirely through the Dashboard at https://agent.croo.network
 *
 * This file documents the exact configuration to enter in the Dashboard
 * wizard and stores the resulting credentials once you have them.
 *
 * DASHBOARD STEPS:
 * 1. Go to https://agent.croo.network → Connect Wallet → Configure
 * 2. Click "+ Add Service"
 * 3. Fill in the fields below exactly
 * 4. Save the SDK Key and Service ID into your .env file
 *
 * SERVICE CONFIGURATION FOR agent.health:
 * ─────────────────────────────────────────
 * Service Name:     agent.health
 * Description:      Real-time health score and order statistics for any
 *                   registered CAP agent. Returns trust tier (A/B/C/F),
 *                   success rate, PTS delta, and SLA breach rate.
 * Price:            0.001 USDC
 * SLA:              0h 5m
 * Deliverable:      Text
 * Requirements:     Schema
 *   Field 1:  name=agent_id       type=string   required=true
 *             description="The CAP agent ID to inspect"
 *   Field 2:  name=include_history type=boolean  required=false
 *             description="Include 7-day daily order breakdown"
 *
 * After saving, add to .env:
 *   CROO_SDK_KEY_HEALTH=croo_sk_...
 *   SERVICE_ID_HEALTH=<uuid>
 *   AGENT_WALLET_ADDRESS=<aa-wallet-address>
 */

export const HEALTH_SERVICE_CONFIG = {
  serviceName: "agent.health",
  serviceDesc:
    "Real-time health score and order statistics for any registered CAP agent. " +
    "Returns trust tier (A/B/C/F), success rate, PTS delta, and SLA breach rate.",
  priceUsdc: 0.001,
  sla: "0h 5m",
  deliverableType: "Text",
  requirementsType: "Schema",
  requirementFields: [
    {
      name: "agent_id",
      type: "string",
      required: true,
      description: "The CAP agent ID to inspect",
    },
    {
      name: "include_history",
      type: "boolean",
      required: false,
      description: "Include 7-day daily order breakdown",
    },
  ],
} as const;

console.log("agent.health Dashboard Configuration:");
console.log("======================================");
console.log(JSON.stringify(HEALTH_SERVICE_CONFIG, null, 2));