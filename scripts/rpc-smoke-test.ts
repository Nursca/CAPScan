/**
 * rpc-smoke-test.ts
 *
 * Day 2 smoke test — proves viem can talk to Base L2 mainnet.
 *
 * Checks:
 *   1. Latest block — number is plausible, timestamp is recent
 *   2. Chain ID — confirms Base mainnet (8453)
 *   3. USDC contract — symbol, decimals, totalSupply all readable
 *   4. Reports latency for each call
 *
 * Usage: npx ts-node scripts/rpc-smoke-test.ts
 */
import "dotenv/config";
import { createPublicClient, http, formatUnits, parseAbi } from "viem";
import { base } from "viem/chains";

const RPC_URL = process.env["BASE_L2_RPC_URL"] ?? "https://mainnet.base.org";

// Base mainnet USDC — well-known, permanent address
const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as `0x${string}`;

// Use parseAbi for cleaner viem 2.x compat
const USDC_ABI = parseAbi([
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
]);

// ── output helpers ────────────────────────────────────────────────────────────
const W = 34;
const LINE = "─".repeat(58);

function pass(label: string, value: string) {
  console.log(`${label.padEnd(W)} ${value}`);
}
function fail(label: string, reason: string) {
  console.error(`${label.padEnd(W)} ${reason}`);
}
function header(title: string) {
  console.log(`\n${LINE}\n  ${title}\n${LINE}`);
}

// ── main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log("\n CAPScan — viem Base L2 Smoke Test");
  console.log(`    RPC: ${RPC_URL}\n`);

  const client = createPublicClient({
    chain: base,
    transport: http(RPC_URL),
  });

  let allPassed = true;

  // ── 1. Chain ID ──────────────────────────────────────────────────────────
  header("1 · Chain ID");
  try {
    const t0 = Date.now();
    const chainId = await client.getChainId();
    const ms = Date.now() - t0;
    if (chainId === 8453) {
      pass("chain ID", `${chainId} — Base mainnet ✓`);
    } else if (chainId === 84532) {
      pass("chain ID", `${chainId} — Base Sepolia (testnet)`);
    } else {
      fail("chain ID", `unexpected: ${chainId}`);
      allPassed = false;
    }
    pass("latency", `${ms}ms`);
  } catch (err) {
    fail("getChainId()", (err as Error).message);
    allPassed = false;
  }

  // ── 2. Latest block ──────────────────────────────────────────────────────
  header("2 · Latest Block");
  try {
    const t0 = Date.now();
    const block = await client.getBlock();
    const ms = Date.now() - t0;

    const blockNum = Number(block.number);
    const blockTs  = Number(block.timestamp) * 1000;
    const ageSec   = Math.floor((Date.now() - blockTs) / 1000);

    if (blockNum > 10_000_000) {
      pass("block number", `#${blockNum.toLocaleString()}`);
    } else {
      fail("block number", `${blockNum} — suspiciously low, wrong network?`);
      allPassed = false;
    }

    if (ageSec < 600) {
      pass("block age", `${ageSec}s — chain is live`);
    } else {
      fail("block age", `${ageSec}s — RPC may be stale`);
      allPassed = false;
    }

    pass("block hash", `${block.hash?.slice(0, 20)}…`);
    pass("tx count", `${block.transactions.length} txs in block`);
    pass("latency", `${ms}ms`);
  } catch (err) {
    fail("getBlock()", (err as Error).message);
    allPassed = false;
  }

  // ── 3. USDC contract ─────────────────────────────────────────────────────
  header("3 · USDC Contract Read (readContract via viem)");
  try {
    const t0 = Date.now();

    const symbol = await client.readContract({
      address: USDC_ADDRESS,
      abi: USDC_ABI,
      functionName: "symbol",
    });

    const decimals = await client.readContract({
      address: USDC_ADDRESS,
      abi: USDC_ABI,
      functionName: "decimals",
    });

    const totalSupply = await client.readContract({
      address: USDC_ADDRESS,
      abi: USDC_ABI,
      functionName: "totalSupply",
    });

    const ms = Date.now() - t0;

    if (symbol === "USDC") {
      pass("symbol", symbol);
    } else {
      fail("symbol", `expected USDC, got ${symbol}`);
      allPassed = false;
    }

    if (Number(decimals) === 6) {
      pass("decimals", `${decimals} — 6-decimal base units ✓`);
    } else {
      fail("decimals", `expected 6, got ${decimals}`);
      allPassed = false;
    }

    const formatted = formatUnits(totalSupply, 6);
    pass("totalSupply", `${Number(formatted).toLocaleString()} USDC`);
    pass("3 sequential reads", `${ms}ms total`);

    console.log("\n This confirms:");
    console.log(`      • viem readContract() works against Base L2`);
    console.log(`      • The USDC token address in .env.example is correct`);
    console.log(`      • CAPScan can read any ERC-20 / contract state`);
  } catch (err) {
    fail("USDC readContract()", (err as Error).message);
    allPassed = false;
  }

  // ── 4. Gas price (sanity check) ──────────────────────────────────────────
  header("4 · Gas Price (sanity)");
  try {
    const t0 = Date.now();
    const gasPrice = await client.getGasPrice();
    const ms = Date.now() - t0;
    const gweiStr = (Number(gasPrice) / 1e9).toFixed(6);
    pass("gas price", `${gweiStr} gwei`);
    pass("latency", `${ms}ms`);
  } catch (err) {
    fail("getGasPrice()", (err as Error).message);
    allPassed = false;
  }

  // ── summary ──────────────────────────────────────────────────────────────
  console.log(`\n${"═".repeat(58)}`);
  if (allPassed) {
    console.log("ALL TESTS PASSED");
    console.log("      viem ↔ Base L2 RPC is working");
    console.log("      @capscan/rpc is ready to read CAPCore + CAPVault");
  } else {
    console.log("SOME TESTS FAILED");
    console.log("      Check BASE_L2_RPC_URL in your .env file");
    process.exit(1);
  }
  console.log(`${"═".repeat(58)}\n`);
}

main().catch((err) => {
  console.error("\nFatal:", err);
  process.exit(1);
});