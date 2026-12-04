/**
 * What cache-mere shares for another mod to draw (meter-maid): when the cache
 * was last warm, whether it went cold, whether it is kept warm, and its time to
 * live. Any mod reads it; cache-mere alone writes it.
 */
export type CacheMereView = {
  /** When the conversation, or a warm, last reached the API (ms); null before. */
  lastWarm: number | null
  /** Found cold (a warm read nothing): it stays cold until the next turn. */
  isCold: boolean
  /** Keep warm is on: a ping refreshes the cache before it goes cold. */
  keepWarm: boolean
  /** How long the cache lives, in ms: an hour on a subscription, five minutes otherwise. */
  ttl: number
  /** A warm is on its way. */
  isWarming: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'cache-mere': { view: CacheMereView }
  }
}
