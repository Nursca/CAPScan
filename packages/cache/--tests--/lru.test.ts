/**
 * @capscan/cache — LRU wrapper tests
 *
 * Tests the CAPScanCache class and the two singletons
 * (healthCache, traceCache) used across CAPScan services.
 */
import { CAPScanCache, healthCache, traceCache } from "../src/lru";

// ── CAPScanCache ──────────────────────────────────────────────────────────────
describe("CAPScanCache", () => {
  let cache: CAPScanCache<string>;

  beforeEach(() => {
    cache = new CAPScanCache<string>(5000, 10);  // 5s TTL, 10 items max
  });

  afterEach(() => {
    cache.clear();
  });

  it("stores and retrieves a value by key", () => {
    cache.set("hello", "world");
    expect(cache.get("hello")).toBe("world");
  });

  it("returns undefined for a missing key", () => {
    expect(cache.get("does-not-exist")).toBeUndefined();
  });

  it("has() returns true for a stored key", () => {
    cache.set("key", "value");
    expect(cache.has("key")).toBe(true);
  });

  it("has() returns false for a missing key", () => {
    expect(cache.has("missing")).toBe(false);
  });

  it("delete() removes a specific key", () => {
    cache.set("remove-me", "gone");
    cache.delete("remove-me");
    expect(cache.get("remove-me")).toBeUndefined();
    expect(cache.has("remove-me")).toBe(false);
  });

  it("clear() removes all entries", () => {
    cache.set("a", "1");
    cache.set("b", "2");
    cache.set("c", "3");
    cache.clear();
    expect(cache.size()).toBe(0);
    expect(cache.get("a")).toBeUndefined();
  });

  it("size() reflects stored item count", () => {
    expect(cache.size()).toBe(0);
    cache.set("x", "1");
    expect(cache.size()).toBe(1);
    cache.set("y", "2");
    expect(cache.size()).toBe(2);
    cache.delete("x");
    expect(cache.size()).toBe(1);
  });

  it("overwrites an existing key with a new value", () => {
    cache.set("key", "old");
    cache.set("key", "new");
    expect(cache.get("key")).toBe("new");
    expect(cache.size()).toBe(1);  // still just 1 item
  });

  it("works with object values", () => {
    const objCache = new CAPScanCache<{ score: number }>();
    objCache.set("agent-1", { score: 95 });
    const val = objCache.get("agent-1");
    expect(val?.score).toBe(95);
  });

  it("works with complex nested objects", () => {
    const reportCache = new CAPScanCache<{ trust_tier: string; history: string[] }>();
    reportCache.set("health:agent-abc", {
      trust_tier: "A",
      history: ["2026-06-01", "2026-06-02"],
    });
    const result = reportCache.get("health:agent-abc");
    expect(result?.trust_tier).toBe("A");
    expect(result?.history).toHaveLength(2);
  });
});

// ── Cache namespacing pattern ─────────────────────────────────────────────────
describe("Cache key namespacing", () => {
  let cache: CAPScanCache<number>;

  beforeEach(() => {
    cache = new CAPScanCache<number>();
  });

  afterEach(() => {
    cache.clear();
  });

  it("supports health: namespace", () => {
    cache.set("health:agent-xyz:false", 1);
    expect(cache.has("health:agent-xyz:false")).toBe(true);
  });

  it("supports trace: namespace", () => {
    cache.set("trace:order-abc", 2);
    expect(cache.has("trace:order-abc")).toBe(true);
  });

  it("namespaced keys don't collide", () => {
    cache.set("health:id-123", 100);
    cache.set("trace:id-123", 200);
    expect(cache.get("health:id-123")).toBe(100);
    expect(cache.get("trace:id-123")).toBe(200);
  });
});

// ── Singletons ────────────────────────────────────────────────────────────────
describe("healthCache singleton", () => {
  afterEach(() => {
    healthCache.clear();
  });

  it("is a CAPScanCache instance", () => {
    expect(healthCache).toBeInstanceOf(CAPScanCache);
  });

  it("stores and retrieves a health report shape", () => {
    const report = {
      agent_id: "agent-test",
      trust_tier: "B",
      cached: false,
    };
    healthCache.set("health:agent-test:false", report);
    const result = healthCache.get("health:agent-test:false");
    expect(result).toEqual(report);
  });
});

describe("traceCache singleton", () => {
  afterEach(() => {
    traceCache.clear();
  });

  it("is a CAPScanCache instance", () => {
    expect(traceCache).toBeInstanceOf(CAPScanCache);
  });

  it("stores and retrieves a trace report shape", () => {
    const trace = {
      order_id: "order-test",
      root_cause: "sla_timeout",
    };
    traceCache.set("trace:order-test", trace);
    const result = traceCache.get("trace:order-test");
    expect(result).toEqual(trace);
  });

  it("health and trace caches are separate instances", () => {
    healthCache.set("shared-key", { type: "health" });
    traceCache.set("shared-key", { type: "trace" });

    const h = healthCache.get("shared-key") as { type: string } | undefined;
    const t = traceCache.get("shared-key") as { type: string } | undefined;

    expect(h?.type).toBe("health");
    expect(t?.type).toBe("trace");
  });
});

// ── TTL behaviour (real timers for reliability) ──────────────────────────────
describe("CAPScanCache TTL expiry", () => {
  it("expires entries after the configured TTL", async () => {
    const shortCache = new CAPScanCache<string>(50, 100);  // 50ms TTL
    shortCache.set("expires-soon", "value");
    expect(shortCache.get("expires-soon")).toBe("value");

    await new Promise(resolve => setTimeout(resolve, 100));

    // LRU-cache purges stale on next access — get() returns undefined
    expect(shortCache.get("expires-soon")).toBeUndefined();
  });

  it("does not expire entries before the TTL", async () => {
    const shortCache = new CAPScanCache<string>(5000, 100);  // 5s TTL
    shortCache.set("still-alive", "yes");

    await new Promise(resolve => setTimeout(resolve, 50));

    expect(shortCache.get("still-alive")).toBe("yes");
  });
});