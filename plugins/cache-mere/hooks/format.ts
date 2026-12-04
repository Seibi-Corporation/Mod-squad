const MINUTE = 60_000
const HOUR = 60 * MINUTE

/**
 * How long the API keeps the prompt cache: an hour on a subscription's
 * included usage, five minutes on an API key, usage credits or a cloud
 * provider. A session with plan windows (5-hour, weekly) is on a subscription.
 */
export const ttlOf = (hasPlan: boolean) => (hasPlan ? HOUR : 5 * MINUTE)

/** When to warm it again: 10 minutes before an hour runs out, a minute before five. */
export const warmAfter = (ttl: number) => ttl - Math.min(10 * MINUTE, ttl / 5)

/** 330000 → "330k", 1200000 → "1.2M". */
export function tokensText(tokens: number): string {
  if (tokens >= 1_000_000) return `${Number((tokens / 1_000_000).toFixed(1))}M`
  return `${Math.round(tokens / 1000)}k`
}
