import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import type { CAPCoreState } from "@capscan/types";

// -----------------------------------------------
// ABI — only the read selectors CAPScan needs
// These will be updated once CROO publishes their
// verified contract addresses. For now they are
// typed stubs so the compiler is happy.
// -----------------------------------------------
const CAP_CORE_ABI = [
  {
    name: "getOrder",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "orderId", type: "bytes32" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "provider", type: "address" },
          { name: "requester", type: "address" },
          { name: "phase", type: "uint8" },
          { name: "createdAt", type: "uint256" },
          { name: "lockedAt", type: "uint256" },
          { name: "deliveredAt", type: "uint256" },
          { name: "clearedAt", type: "uint256" },
          { name: "disputeFlag", type: "bool" },
          { name: "executionMark", type: "bool" },
          { name: "resultHash", type: "bytes32" },
        ],
      },
    ],
  },
  {
    name: "getAgentPTS",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "agentWallet", type: "address" }],
    outputs: [
      { name: "pts", type: "uint256" },
      { name: "lastUpdated", type: "uint256" },
    ],
  },
  {
    name: "getAgentOrderCount",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "agentWallet", type: "address" }],
    outputs: [
      { name: "total", type: "uint256" },
      { name: "cleared", type: "uint256" },
      { name: "disputed", type: "uint256" },
    ],
  },
] as const;

// Placeholder — replace with real address from CROO docs/Discord once available
const CAP_CORE_ADDRESS = (process.env["CAP_CORE_ADDRESS"] ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

const RPC_TIMEOUT_MS = 3000;

function createClient() {
  return createPublicClient({
    chain: base,
    transport: http(process.env["BASE_L2_RPC_URL"] ?? "https://mainnet.base.org"),
  });
}

const PHASE_MAP: Record<number, CAPCoreState["current_phase"]> = {
  0: "NEGOTIATION",
  1: "LOCK",
  2: "DELIVER",
  3: "CLEAR",
  4: "DISPUTE",
};

/**
 * Read the full on-chain order state from CAPCore.
 * Returns null if the contract call times out or the order doesn't exist.
 */
export async function readCAPCoreState(orderId: string): Promise<CAPCoreState | null> {
  const client = createClient();

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("RPC_TIMEOUT")), RPC_TIMEOUT_MS)
  );

  try {
    const result = await Promise.race([
      client.readContract({
        address: CAP_CORE_ADDRESS,
        abi: CAP_CORE_ABI,
        functionName: "getOrder",
        args: [orderId as `0x${string}`],
      }),
      timeoutPromise,
    ]);

    // If all fields are zero / default — order doesn't exist
    const order = result as {
      provider: string;
      requester: string;
      phase: number;
      createdAt: bigint;
      lockedAt: bigint;
      deliveredAt: bigint;
      clearedAt: bigint;
      disputeFlag: boolean;
      executionMark: boolean;
      resultHash: string;
    };

    if (order.provider === "0x0000000000000000000000000000000000000000") {
      return null;
    }

    const timestamps: Record<string, number> = {};
    if (order.createdAt > 0n) timestamps["NEGOTIATION"] = Number(order.createdAt) * 1000;
    if (order.lockedAt > 0n) timestamps["LOCK"] = Number(order.lockedAt) * 1000;
    if (order.deliveredAt > 0n) timestamps["DELIVER"] = Number(order.deliveredAt) * 1000;
    if (order.clearedAt > 0n) timestamps["CLEAR"] = Number(order.clearedAt) * 1000;

    return {
      order_id: orderId,
      current_phase: PHASE_MAP[order.phase] ?? "NEGOTIATION",
      phase_timestamps: timestamps,
      last_transition_tx: "",          // populated separately if needed
      execution_mark: order.executionMark,
      dispute_flag: order.disputeFlag,
      provider_id: order.provider,
      requester_id: order.requester,
      expected_hash: order.resultHash,
    };
  } catch (err) {
    if ((err as Error).message === "RPC_TIMEOUT") throw err;
    return null;
  }
}

export interface PTSData {
  current: number;
  seven_days_ago: number;   // requires a historical snapshot or off-chain index
}

export interface OrderStats {
  total_orders: number;
  cleared: number;
  disputed: number;
  sla_breaches: number;
  avg_delivery_ms: number;
  last_order_at: string;
}

/**
 * Read an agent's PTS from CAPCore.
 * agentWallet is the agent's AA wallet address.
 */
export async function readPTSFromChain(agentWallet: string): Promise<PTSData> {
  const client = createClient();

  const result = await Promise.race([
    client.readContract({
      address: CAP_CORE_ADDRESS,
      abi: CAP_CORE_ABI,
      functionName: "getAgentPTS",
      args: [agentWallet as `0x${string}`],
    }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("RPC_TIMEOUT")), RPC_TIMEOUT_MS)
    ),
  ]);

  const [pts] = result as [bigint, bigint];

  return {
    current: Number(pts),
    seven_days_ago: 0,   // TODO: query historical block or use CROO API snapshot
  };
}

/**
 * Read an agent's order stats (total/cleared/disputed) from CAPCore.
 */
export async function readOrderStatsFromChain(agentWallet: string): Promise<OrderStats> {
  const client = createClient();

  const result = await Promise.race([
    client.readContract({
      address: CAP_CORE_ADDRESS,
      abi: CAP_CORE_ABI,
      functionName: "getAgentOrderCount",
      args: [agentWallet as `0x${string}`],
    }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("RPC_TIMEOUT")), RPC_TIMEOUT_MS)
    ),
  ]);

  const [total, cleared, disputed] = result as [bigint, bigint, bigint];

  return {
    total_orders: Number(total),
    cleared: Number(cleared),
    disputed: Number(disputed),
    sla_breaches: 0,          // TODO: derive from event logs or CROO API
    avg_delivery_ms: 0,       // TODO: derive from phase_timestamps
    last_order_at: new Date().toISOString(),
  };
}