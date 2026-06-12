import { LRUCache } from "lru-cache";

// Default TTL: 2 minutes (120,000 ms)
const DEFAULT_TTL_MS = 120_000;
const DEFAULT_MAX_ITEMS = 500;

/**
 * CAPScan shared in-process LRU cache.
 *
 * Keys are namespaced by service:
 *   health:{agent_id}
 *   trace:{order_id}
 *
 * All three services share one process and therefore one cache instance,
 * so identical requests from different callers within the TTL window
 * return instantly without another RPC round-trip.
 */
export class CAPScanCache<T extends {} = any> {
  private cache: LRUCache<string, T>;

  constructor(ttlMs = DEFAULT_TTL_MS, maxItems = DEFAULT_MAX_ITEMS) {
    this.cache = new LRUCache<string, T>({
      max: maxItems,
      ttl: ttlMs,
    });
  }

  get(key: string): T | undefined {
    return this.cache.get(key);
  }

  set(key: string, value: T): void {
    this.cache.set(key, value);
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }
}

// Singleton instances — imported directly by each service
export const healthCache = new CAPScanCache<any>(120_000);
export const traceCache = new CAPScanCache<any>(60_000); // shorter TTL for trace (live debug data)