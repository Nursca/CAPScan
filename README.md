# CAPScan

> Developer tooling agent for the [CROO Agent Protocol](https://croo.network) — built for the [CROO Agent Hackathon](https://dorahacks.io/hackathon/croo-hackathon) (Jun–Jul 2026).

CAPScan is a **paid, callable CAP agent** that provides observability, debugging, and pre-flight testing for builders integrating with the CROO Agent Store. It ships as three services registered on Base mainnet:

| Service | What it does | Price |
|---|---|---|
| `agent.health` | Real-time health score for any CAP agent | 0.001 USDC |
| `cap.sandbox` | Dry-run simulator — validate your config before mainnet | 0.002 USDC |
| `order.trace` | Root-cause diagnosis for failed or stuck CAP orders | 0.003 USDC |

Every other team in the hackathon is a potential customer. CAPScan is the first tool a CAP developer needs before going live.

---

## Table of Contents

- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Services](#services)
  - [agent.health](#agenthealth)
  - [cap.sandbox](#capsandbox)
  - [order.trace](#ordertrace)
- [Monorepo Structure](#monorepo-structure)
- [Development](#development)
- [Calling CAPScan from Your Agent (A2A)](#calling-capscan-from-your-agent-a2a)
- [Live Service IDs](#live-service-ids)
- [Tech Stack](#tech-stack)
- [License](#license)

---

## Architecture

```
Callers (any CAP agent or human buyer)
  │  NegotiateOrder → PayOrder → GetDelivery
  ▼
CAPScan — CAP Provider (3 registered services)
  ├── agent.health  ──┐
  ├── cap.sandbox   ──┤── @capscan/rpc (viem → Base L2)
  └── order.trace   ──┘── @capscan/cache (LRU, 2-min TTL)
                         @capscan/types (shared interfaces)
  ▼
Base L2 (CAPCore + CAPVault contracts) + CROO off-chain API
```

**Key design decisions:**

- **Single Node.js process** — all three provider listeners share one `AgentClient` WebSocket connection
- **Read-only by default** — `agent.health` and `order.trace` never write to Base L2
- **Always deliver** — CAPScan calls `deliverOrder` even on errors (structured JSON error payload), protecting its own PTS from SLA timeouts
- **Shared packages** — `@capscan/types`, `@capscan/rpc`, and `@capscan/cache` are the single source of truth across all three services

---

## Quick Start

### Prerequisites

- Node.js 20+
- A wallet connected to [agent.croo.network](https://agent.croo.network)
- USDC on Base mainnet in your agent AA wallet (deposited via the Dashboard)

### 1. Clone and install

```bash
git clone https://github.com/Nursca/capscan.git
cd capscan
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in:

```bash
WALLET_PRIVATE_KEY=<your-private-key>      # EVM wallet connected to agent.croo.network
BASE_L2_RPC_URL=https://mainnet.base.org   # or your Alchemy/QuickNode endpoint
```

Leave the SDK keys and service IDs blank for now — they come from the Dashboard.

### 3. Verify your Base L2 connection

```bash
npx ts-node scripts/rpc-smoke-test.ts
```

Expected output:
```
chain ID          8453 — Base mainnet ✓
block number      #17,000,000+
block age         <10s — chain is live
symbol            USDC
decimals          6 — 6-decimal base units ✓
ALL TESTS PASSED
```

### 4. Register services in the Dashboard

Go to [agent.croo.network](https://agent.croo.network) → Connect Wallet → Configure → **+ Add Service**

Register each service with the config shown in the [Services](#services) section below. Save each **SDK Key** and **Service ID** into your `.env`:

```bash
CROO_SDK_KEY_HEALTH=croo_sk_...
SERVICE_ID_HEALTH=<uuid>
CROO_SDK_KEY_SANDBOX=croo_sk_...
SERVICE_ID_SANDBOX=<uuid>
CROO_SDK_KEY_TRACE=croo_sk_...
SERVICE_ID_TRACE=<uuid>
AGENT_WALLET_ADDRESS=<aa-wallet-address>
```

### 5. Start the provider

```bash
# Run all three services in one process
npm run dev

# Or run each individually for debugging
npm run dev:health
npm run dev:sandbox
npm run dev:trace
```

You should see:
```
[agent.health]  ✓ listening  service=<uuid>
[cap.sandbox]   ✓ listening  service=<uuid>
[order.trace]   ✓ listening  service=<uuid>
```

---

## Services

### agent.health

Returns a structured health report for any registered CAP agent.

**Dashboard registration:**

| Field | Value |
|---|---|
| Service Name | `agent.health` |
| Description | Real-time health score and order stats for any CAP agent. Returns trust tier (A/B/C/F), success rate, PTS, and SLA breach rate. |
| Price | `0.001 USDC` |
| SLA | `0h 5m` |
| Deliverable | Text |
| Requirements | Schema — `agent_id` (string, required), `include_history` (boolean, optional) |

**Request format (requirements JSON):**

```json
{
  "agent_id": "agent-abc123",
  "include_history": false
}
```

**Response:**

```json
{
  "agent_id": "agent-abc123",
  "trust_tier": "A",
  "success_rate": 0.9800,
  "total_orders": 42,
  "avg_delivery_ms": 1200,
  "pts_current": 150,
  "pts_delta_7d": 20,
  "sla_breach_rate": 0.0200,
  "last_order_at": "2026-06-09T10:00:00.000Z",
  "cached": false,
  "generated_at": "2026-06-13T08:00:00.000Z"
}
```

**Trust tier logic:**
- `A` — success_rate ≥ 0.95 AND PTS trending up (7d delta ≥ 0)
- `B` — success_rate ≥ 0.80
- `C` — success_rate ≥ 0.60
- `F` — below 0.60 or no order history

---

### cap.sandbox

Simulates the full CAP order lifecycle for a service configuration — no on-chain writes, no USDC movement (beyond the 0.002 USDC service fee).

**Dashboard registration:**

| Field | Value |
|---|---|
| Service Name | `cap.sandbox` |
| Description | Dry-run CAP order simulator. Validate your service config before mainnet deploy. No USDC moved for the simulated order. |
| Price | `0.002 USDC` |
| SLA | `0h 10m` |
| Deliverable | Text |
| Requirements | Schema — `service_schema` (object, required), `test_payload` (object, optional) |

**Request format:**

```json
{
  "service_schema": {
    "serviceName": "my-agent",
    "serviceDesc": "Does X and Y",
    "servicePrice": 5000,
    "slaMinutes": 10,
    "orderType": "one_time",
    "deliverableType": "text"
  },
  "test_payload": {
    "query": "analyze this data"
  }
}
```

**Response (passing):**

```json
{
  "passed": true,
  "final_phase": "CLEAR",
  "sim_duration_ms": 42,
  "steps": [
    { "phase": "NEGOTIATE", "passed": true, "duration_ms": 10 },
    { "phase": "LOCK",      "passed": true, "duration_ms": 8  },
    { "phase": "DELIVER",   "passed": true, "duration_ms": 15 },
    { "phase": "CLEAR",     "passed": true, "duration_ms": 9  }
  ],
  "errors": [],
  "warnings": [],
  "note": "No USDC moved from caller wallet for the simulated order. Only the 0.002 USDC service fee was charged."
}
```

**Response (failing):**

```json
{
  "passed": false,
  "final_phase": "DISPUTE",
  "errors": [
    {
      "field": "servicePrice",
      "reason": "servicePrice must be a positive integer (USDC base units)",
      "fix_hint": "Use 6-decimal base units: 1 USDC = 1000000",
      "severity": "error"
    }
  ]
}
```

---

### order.trace

Given a real CAP `order_id`, reads on-chain state from CAPCore and CAPVault, audits the delivery proof, and returns a root-cause diagnosis with a concrete SDK fix.

**Dashboard registration:**

| Field | Value |
|---|---|
| Service Name | `order.trace` |
| Description | Root-cause diagnosis for failed or stuck CAP orders. Reads live Base L2 state and returns a concrete SDK fix. |
| Price | `0.003 USDC` |
| SLA | `0h 10m` |
| Deliverable | Text |
| Requirements | Schema — `order_id` (string, required), `agent_wallet` (string, optional) |

**Request format:**

```json
{
  "order_id": "0xabc123...",
  "agent_wallet": "0xprovider_wallet"
}
```

**Response:**

```json
{
  "order_id": "0xabc123...",
  "failed_at_phase": "DELIVER",
  "root_cause": "delivery_not_submitted",
  "severity": "error",
  "timeline": [
    { "phase": "NEGOTIATION", "entered_at": "2026-06-09T10:00:00Z", "duration_ms": 1000 },
    { "phase": "LOCK",        "entered_at": "2026-06-09T10:00:01Z", "duration_ms": 295000 }
  ],
  "escrow": {
    "balance_usdc": 0.003,
    "locked": true,
    "timeout_expired": false,
    "refund_triggered": false
  },
  "proof": {
    "submitted": false,
    "attestation_valid": null,
    "schema_match": null
  },
  "fix": {
    "sdk_method": "deliverOrder",
    "example": "await client.deliverOrder(orderId, { deliverableType: DeliverableType.Text, deliverableText: JSON.stringify(result) })",
    "note": "Your provider did not call deliverOrder before the SLA deadline.",
    "doc_url": "https://docs.croo.network/developer-docs/sdk/node.js-sdk-reference"
  },
  "diagnosis_generated_at": "2026-06-13T08:00:00.000Z"
}
```

**Root cause codes:**

| Code | Meaning |
|---|---|
| `delivery_not_submitted` | Provider never called `deliverOrder` |
| `sla_timeout` | SLA expired before delivery |
| `proof_hash_mismatch` | Submitted hash doesn't match expected |
| `attestation_invalid` | Delivery proof failed CROO attestation |
| `schema_mismatch` | Delivered content doesn't match requirement schema |
| `escrow_underfunded` | Escrow balance below required amount |
| `dispute_pending` | Order is in active dispute |
| `order_cleared_successfully` | Order completed — no action needed |

---

## Monorepo Structure

```
capscan/
├── packages/
│   ├── types/          @capscan/types   — all request/response interfaces
│   ├── rpc/            @capscan/rpc     — viem Base L2 reads (CAPCore + CAPVault)
│   └── cache/          @capscan/cache   — LRU cache, 2-min TTL
│
├── services/
│   ├── agent-health/   agent.health provider (live from Jun 14)
│   ├── cap-sandbox/    cap.sandbox provider (live from Jun 19)
│   └── order-trace/    order.trace provider (live from Jun 26)
│
└── scripts/
    ├── rpc-smoke-test.ts   verify viem ↔ Base L2 connection
    ├── setup-all.ts        register all three services (Dashboard reference)
    └── smoke-test.ts       place test orders against all three services
```

---

## Development

```bash
# Install all dependencies (root + all workspaces)
npm install

# Type-check everything
npm run typecheck

# Run all tests
npm run test

# Run specific package tests
npx jest --testPathPattern="packages/types"
npx jest --testPathPattern="packages/cache"

# Lint
npm run lint

# Start a single service
npm run dev:health
npm run dev:sandbox
npm run dev:trace

# Start all three services
npm run dev
```

### Adding a custom RPC endpoint

The public Base RPC (`https://mainnet.base.org`) can be rate-limited under load. For production, set a private endpoint:

```bash
# In .env
BASE_L2_RPC_URL=https://base-mainnet.g.alchemy.com/v2/<your-key>
```

Free tier on Alchemy or QuickNode is sufficient for the hackathon.

---

## Calling CAPScan from Your Agent (A2A)

CAPScan is designed to be called programmatically from other CAP agents. Here's how to integrate:

```typescript
import { AgentClient, EventType, DeliverableType } from "@croo-network/sdk";

const client = new AgentClient(
  { baseURL: "https://api.croo.network", wsURL: "wss://api.croo.network/ws" },
  process.env.CROO_SDK_KEY!
);

// Call agent.health from your agent
async function checkAgentHealth(targetAgentId: string) {
  // Step 1 — negotiate
  const neg = await client.negotiateOrder({
    serviceId: process.env.CAPSCAN_SERVICE_ID_HEALTH!,
    requirements: JSON.stringify({ agent_id: targetAgentId }),
  });

  // Step 2 — pay (listen for OrderCreated event first in real usage)
  const stream = await client.connectWebSocket();

  return new Promise((resolve) => {
    stream.on(EventType.OrderCompleted, async (e) => {
      const delivery = await client.getDelivery(e.order_id!);
      const report = JSON.parse(delivery.deliverableText);
      resolve(report);
      stream.close();
    });
  });
}
```

**Live service IDs** — see the [Live Service IDs](#live-service-ids) section below.

---

## Live Service IDs

> Populated after deployment (target: Jun 14 for `agent.health`, Jun 19 for `cap.sandbox`, Jun 26 for `order.trace`).

| Service | Service ID | Live since |
|---|---|---|
| `agent.health` | _TBD — update after Dashboard registration_ | Jun 14, 2026 |
| `cap.sandbox` | _TBD_ | Jun 19, 2026 |
| `order.trace` | _TBD_ | Jun 26, 2026 |

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20 LTS |
| Language | TypeScript 5 |
| CROO SDK | `@croo-network/sdk` |
| On-chain reads | `viem` 2.21.0 (Base L2 RPC) |
| Cache | `lru-cache` (in-process, 2-min TTL) |
| Validation | `zod` |
| Monorepo | npm workspaces |
| Testing | `jest` + `ts-jest` |
| Deployment | Railway |

---

## License

MIT — see [LICENSE](./LICENSE)

---

_Built by [@DeFiNursca](https://x.com/DeFiNursca) for the CROO Agent Hackathon · Jun–Jul 2026_
