import type { HealthRequest, HealthReport, HealthErrorResponse } from "@capscan/types";
import { readPTSFromChain, readOrderStatsFromChain, readAgentMetadata } from "@capscan/rpc";
import { healthCache } from "@capscan/cache";
import { scoreEngine } from "./score-engine";

type HandlerResult = HealthReport | HealthErrorResponse;

/**
 * healthHandler
 *
 * Called by the CAP provider listener when an order_paid event fires.
 * 1. Validate input
 * 2. Check LRU cache
 * 3. Fan-out 3 parallel async reads (PTS, order stats, metadata)
 * 4. Score and build report
 * 5. Cache and return
 */
export async function healthHandler(request: HealthRequest): Promise<HandlerResult> {
  // --- 1. Validate ---
  if (!request.agent_id || typeof request.agent_id !== "string") {
    return {
      error: "INVALID_INPUT",
      field: "agent_id",
      reason: "agent_id is required and must be a string",
    };
  }

  const agentId = request.agent_id.trim();
  const includeHistory = request.include_history ?? false;

  // --- 2. Cache check ---
  const cacheKey = `health:${agentId}:${includeHistory}`;
  const cached = healthCache.get(cacheKey) as HealthReport | undefined;
  if (cached) {
    return { ...cached, cached: true };
  }

  // --- 3. Fan-out parallel reads ---
  try {
    const [pts, stats, meta] = await Promise.all([
      readPTSFromChain(agentId),
      readOrderStatsFromChain(agentId),
      readAgentMetadata(agentId),
    ]);

    // If meta is null the agent_id wasn't found in the CROO registry
    if (meta === null) {
      return { error: "AGENT_NOT_FOUND", agent_id: agentId };
    }

    // --- 4. Score ---
    const report = scoreEngine(agentId, pts, stats, meta, includeHistory);

    // --- 5. Cache ---
    healthCache.set(cacheKey, report);

    return report;
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "RPC_TIMEOUT") {
      return {
        error: "RPC_TIMEOUT",
        agent_id: agentId,
        partial: true,
        message: "Base L2 RPC did not respond within 3 seconds. Partial data may be available.",
        retry: true,
      };
    }
    return {
      error: "INTERNAL_ERROR",
      message: msg,
      retry: true,
    };
  }
}