/**
 * A copy of the shape cache-mere shares (its `types/index.d.ts`), for reading
 * it here: meter-maid draws the cache's line from it. No dependency is declared,
 * so meter-maid loads with cache-mere turned off, and then draws no cache line.
 */
export type CacheMereView = {
  lastWarm: number | null
  isCold: boolean
  keepWarm: boolean
  ttl: number
  isWarming: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'cache-mere': { view: CacheMereView }
  }
}
