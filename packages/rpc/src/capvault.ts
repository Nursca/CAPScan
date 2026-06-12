import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import type { CAPVaultState } from "@capscan/types";

const CAP_VAULT_ABI = [
  {
    name: "getEscrow",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "orderId", type: "bytes32" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "balance", type: "uint256" },
          { name: "lockedAt", type: "uint256" },
          { name: "timeoutDeadline", type: "uint256" },
          { name: "refundTriggered", type: "bool" },
          { name: "platformFeeBps", type: "uint256" },
          { name: "providerFeeBps", type: "uint256" },
        ],
      },
    ],
  },
] as const;

// Placeholder — replace with real address
const CAP_VAULT_ADDRESS = (process.env["CAP_VAULT_ADDRESS"] ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

const RPC_TIMEOUT_MS = 3000;

function createClient() {
  return createPublicClient({
    chain: base,
    transport: http(process.env["BASE_L2_RPC_URL"] ?? "https://mainnet.base.org"),
  });
}

/**
 * Read escrow/vault state for a given order from CAPVault.
 */
export async function readCAPVaultState(orderId: string): Promise<CAPVaultState | null> {
  const client = createClient();

  try {
    const result = await Promise.race([
      client.readContract({
        address: CAP_VAULT_ADDRESS,
        abi: CAP_VAULT_ABI,
        functionName: "getEscrow",
        args: [orderId as `0x${string}`],
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("RPC_TIMEOUT")), RPC_TIMEOUT_MS)
      ),
    ]);

    const escrow = result as {
      balance: bigint;
      lockedAt: bigint;
      timeoutDeadline: bigint;
      refundTriggered: boolean;
      platformFeeBps: bigint;
      providerFeeBps: bigint;
    };

    const nowMs = Date.now();
    const deadlineMs = Number(escrow.timeoutDeadline) * 1000;

    return {
      order_id: orderId,
      escrow_balance_usdc: Number(escrow.balance) / 1_000_000,  // convert from 6-decimal units
      lock_timestamp: Number(escrow.lockedAt) * 1000,
      timeout_deadline: deadlineMs,
      timeout_expired: deadlineMs > 0 && nowMs > deadlineMs,
      refund_triggered: escrow.refundTriggered,
      fee_split: {
        platform_bps: Number(escrow.platformFeeBps),
        provider_bps: Number(escrow.providerFeeBps),
      },
    };
  } catch (err) {
    if ((err as Error).message === "RPC_TIMEOUT") throw err;
    return null;
  }
}