import type { HealthReport, TrustTier } from "@capscan/types";
import type { PTSData, OrderStats } from "@capscan/rpc";
import type { AgentMeta } from "@capscan/rpc";

/**
 * scoreEngine
 *
 * Computes a trust tier and builds the full HealthReport from three
 * data sources: on-chain PTS, on-chain order stats, and CROO API metadata.
 *
 * Trust tier logic:
 *   A — success_rate >= 0.95 AND pts trending up (7d delta > 0)
 *   B — success_rate >= 0.80
 *   C — success_rate >= 0.60
 *   F — below 0.60 or no data
 */
export function scoreEngine(
  agentId: string,
  pts: PTSData,
  stats: OrderStats,
  _meta: AgentMeta | null,
  includeHistory: boolean
): HealthReport {
  const totalOrders = stats.total_orders;
  const resolvedOrders = stats.cleared + stats.disputed;

  const successRate =
    resolvedOrders === 0 ? 0 : stats.cleared / resolvedOrders;

  const slaBreachRate =
    totalOrders === 0 ? 0 : stats.sla_breaches / totalOrders;

  const ptsDelta7d = pts.current - pts.seven_days_ago;

  let trustTier: TrustTier;
  if (successRate >= 0.95 && ptsDelta7d >= 0) {
    trustTier = "A";
  } else if (successRate >= 0.80) {
    trustTier = "B";
  } else if (successRate >= 0.60) {
    trustTier = "C";
  } else {
    trustTier = "F";
  }

  const report: HealthReport = {
    agent_id: agentId,
    trust_tier: trustTier,
    success_rate: Math.round(successRate * 10000) / 10000,   // 4 decimal places
    total_orders: totalOrders,
    avg_delivery_ms: stats.avg_delivery_ms,
    pts_current: pts.current,
    pts_delta_7d: ptsDelta7d,
    sla_breach_rate: Math.round(slaBreachRate * 10000) / 10000,
    last_order_at: stats.last_order_at,
    cached: false,
    generated_at: new Date().toISOString(),
  };

  if (includeHistory) {
    // Placeholder — real implementation queries CROO API for 7-day breakdown
    report.history = [];
  }

  return report;
}