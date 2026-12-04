import type { EngineInterface, Register, Timer } from 'claude-code'

import type { CacheMereView } from '../types'
import { tokensText, ttlOf, warmAfter } from './format'
import type {} from './meter-maid-press'

// What this mod shares: meter-maid reads it and draws the cache's line.
const VIEW = { plugin: 'cache-mere', key: 'view' } as const

const MINUTE = 60_000
const HOUR = 60 * MINUTE

// How often it looks at the clock, to warm in time.
const TICK_MS = 30_000
// Keeping warm stops after this long without a message from the person.
const WINDOW_MS = 6 * HOUR
// Not worth warming a small conversation, nor warning about one.
const MIN_TOKENS = 20_000
const WARN_TOKENS = 50_000
// A failed warm is tried again after this long.
const RETRY_MS = MINUTE
// What the warm request asks: one word back, no tools, no real work.
const PING = 'Keep-alive ping to refresh the prompt cache. Do not use tools. Reply with the single word: ok'
const STORE_KEY = 'keepWarm'
const COMMAND = 'keepwarm'

let lastWarm: number | null = null
let lastUser: number | null = null
let mainTurn: string | null = null
let isBusy = false
let isWarming = false
let isCold = false
let lastTry = 0
// Off until the person turns it on (the pill meter-maid draws, or /keepwarm).
let keepWarm = false
let isSettingRead = false
let tokens = 0
let hasPlan = false
let tick: Timer | undefined

const isGone = (now: number) => lastWarm !== null && (isCold || now - lastWarm >= ttlOf(hasPlan))

// Shares the cache's state; meter-maid's drawing reads it and is drawn again.
async function publish($: EngineInterface) {
  const view: CacheMereView = { lastWarm, isCold, keepWarm, ttl: ttlOf(hasPlan), isWarming }
  try {
    await $.state.set(VIEW, view)
  } catch {
    // Shown at the next change.
  }
}

async function readSetting($: EngineInterface) {
  if (isSettingRead) return
  try {
    keepWarm = (await $.store.get(STORE_KEY)) === true
  } catch {
    // An unreadable store: off, the default.
  }
  isSettingRead = true
}

async function readFigures($: EngineInterface) {
  try {
    const usage = await $.session.usage()
    tokens = usage.context.tokens ?? tokens
    hasPlan = usage.rateLimits.length > 0
  } catch {
    // None yet: the next measurement brings them.
  }
}

async function setKeepWarm($: EngineInterface, next: boolean) {
  keepWarm = next
  isSettingRead = true
  if (next) isCold = false
  await publish($)
  try {
    await $.store.set(STORE_KEY, next)
  } catch {
    // Kept for this session at least.
  }
}

// Once a tick: warm the cache when it is about to go cold, and nobody is busy.
async function check($: EngineInterface) {
  if (!keepWarm || isBusy || isWarming || isCold || lastWarm === null || tokens < MIN_TOKENS) return
  const now = await $.clock.now()
  const ttl = ttlOf(hasPlan)
  const idle = now - lastWarm
  if (lastUser !== null && now - lastUser > WINDOW_MS) return
  if (idle < warmAfter(ttl)) return
  // Already gone cold: a warm would pay for the whole write and keep nothing.
  if (idle >= ttl) {
    isCold = true
    await publish($)
    return
  }
  if (now - lastTry < RETRY_MS) return
  lastTry = now
  isWarming = true
  await publish($)
  try {
    const reply = await $.model.fork({ prompt: PING })
    if (reply.isAnswered) {
      // Read nothing from the cache: it was cold after all.
      if (reply.usage.cache_read_input_tokens === 0) isCold = true
      else lastWarm = await $.clock.now()
    } else if (reply.reason === 'nothing-to-fork') {
      isCold = true
    }
  } catch {
    // Tried again after RETRY_MS.
  } finally {
    isWarming = false
    await publish($)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'Turn keeping the prompt cache warm on or off (on, off, or nothing to switch)',
    })
    await readSetting($)
    await readFigures($)
    lastUser = await $.clock.now()
    // A reload comes as a turn ends, when the cache was last written: a
    // conversation with a reading counts as warm from now, not unknown.
    if (lastWarm === null && tokens > 0) lastWarm = lastUser
    tick?.cancel()
    tick = $.clock.every(TICK_MS, () => void check($))
    await publish($)
    return started
  })

  on('session.measure', async ($, e, next) => {
    tokens = e.context.tokens ?? tokens
    const plan = e.rateLimits.length > 0
    if (plan !== hasPlan) {
      hasPlan = plan
      await publish($)
    }
    return next(e)
  })

  // Only the main conversation's turns: its cache is the one kept warm. A
  // subagent's turn carries its `agentId`.
  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) {
      mainTurn = e.turnId
      isBusy = true
    }
    return next(e)
  })

  // Each main turn reaches the API: the cache is warm again from here.
  on('turn.complete', async ($, e, next) => {
    if (e.turnId === mainTurn) {
      isBusy = false
      isCold = false
      lastWarm = await $.clock.now()
      await publish($)
    }
    return next(e)
  })

  // The person's message: the six-hour window starts over, and a cold cache
  // with a long conversation is said, before the whole of it is written again.
  on('prompt.submit', async ($, e, next) => {
    if (!['composer', 'bridge', 'sdk'].includes(e.origin.kind) || e.command !== undefined || e.isMeta) {
      return next(e)
    }
    const now = await $.clock.now()
    lastUser = now
    if (isGone(now) && tokens >= WARN_TOKENS) {
      $.ui.toast(`Cold cache: this message writes ${tokensText(tokens)} tokens again`)
    }
    return next(e)
  })

  // meter-maid's Keep warm pill: a press counts in meter-maid's state, and each
  // change of the count switches keeping warm here. No command runs, so the
  // chat shows nothing.
  on('state.set', { plugin: 'meter-maid', key: 'keepWarmPress' }, async ($, e, next) => {
    const set = await next(e)
    await readSetting($)
    await setKeepWarm($, !keepWarm)
    return set
  })

  // /keepwarm switches it; /keepwarm on or off sets it. Kept across sessions.
  on('command.run', { command: COMMAND }, async ($, e) => {
    await readSetting($)
    const arg = e.args.trim().toLowerCase()
    const next = arg === 'on' ? true : arg === 'off' ? false : !keepWarm
    await setKeepWarm($, next)
    return { text: next ? 'Keep warm: on' : 'Keep warm: off' }
  })
}
