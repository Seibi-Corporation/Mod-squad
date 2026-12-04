export const LIT = '▰'
export const UNLIT = '▱'

// One color per block, green to red, as the recommendation's effort bars.
export const BLOCK_COLORS = ['#4ade80', '#a3d93f', '#facc15', '#fb923c', '#ef4444'] as const
export const BLOCKS = BLOCK_COLORS.length

/** The windows shown, in order, with their names. */
export const WINDOWS = [
  { kind: 'five_hour', name: 'Plan' },
  { kind: 'seven_day', name: 'Wk' },
] as const

/** How many of the five blocks are lit: any use lights one, 100 % lights all. */
export function lit(percent: number): number {
  if (percent <= 0) return 0
  return Math.min(BLOCKS, Math.max(1, Math.round(percent / (100 / BLOCKS))))
}

/** 23.5 → "24%". */
export const percentText = (percent: number) => `${Math.round(percent)}%`

/** The local time of day a window resets, on a 24-hour clock: "16:45". */
export function clockText(resetsAt: string): string {
  const at = new Date(resetsAt)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(at.getHours())}:${two(at.getMinutes())}`
}

// The cache's bar, block by block from the left: blue to red. Full (to the red)
// while the cache is fresh; it empties from the right as the cache cools.
export const CACHE_COLORS = ['#60a5fa', '#818cf8', '#c084fc', '#f472b6', '#ef4444'] as const

/** The time the cache has left as minutes:seconds: 49 min 30 s → "49:30". */
export function countdownText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * How many of `total` blocks are lit by the time the cache has left, as a fuel
 * gauge: all of them just warmed, down to one at the end, none once cold.
 */
export function cacheLit(left: number, ttl: number, total: number = BLOCKS): number {
  if (left <= 0) return 0
  return Math.min(total, Math.max(1, Math.ceil((left / ttl) * total)))
}

/**
 * The gauge's lit blocks, as runs of one color each: the bar's `total` blocks
 * run blue to red, a fifth of it per color, and the first `lit` of them shine.
 */
export function gaugeRuns(lit: number, total: number): { color: string; count: number }[] {
  const runs: { color: string; count: number }[] = []
  for (let i = 0; i < lit; i += 1) {
    const color = CACHE_COLORS[Math.min(CACHE_COLORS.length - 1, Math.floor((i * CACHE_COLORS.length) / total))]!
    const last = runs.at(-1)
    if (last?.color === color) last.count += 1
    else runs.push({ color, count: 1 })
  }
  return runs
}

/** 150000 → "150k", 1000000 → "1M", 1500000 → "1.5M". */
export function tokensText(tokens: number): string {
  if (tokens >= 1_000_000) return `${Number((tokens / 1_000_000).toFixed(1))}M`
  return `${Math.round(tokens / 1000)}k`
}
