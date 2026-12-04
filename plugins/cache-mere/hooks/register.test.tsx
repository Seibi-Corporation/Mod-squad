import { expect, mock, test } from 'claude-code/testing'

import { tokensText, ttlOf, warmAfter } from './format'

const MIN = 60_000
const HR = 60 * MIN

test('format', async () => {
  expect([ttlOf(true), ttlOf(false)]).toEqual([HR, 5 * MIN])
  expect([warmAfter(HR), warmAfter(5 * MIN)]).toEqual([50 * MIN, 4 * MIN])
  expect([tokensText(330000), tokensText(1200000)]).toEqual(['330k', '1.2M'])
})

function setup($: any, on: any, opts: { tokens?: number; plan?: boolean; stored?: unknown; read?: number; fresh?: boolean } = {}) {
  const clock = mock.clock(on)
  const forks: any[] = []
  const toasts: string[] = []
  const views: any[] = []
  // Keep warm is off until turned on: most tests start with it turned on.
  const store: Record<string, unknown> = opts.fresh ? {} : { keepWarm: opts.stored ?? true }
  let read = opts.read ?? 90000
  on('ui.toast', (_: any, e: any) => { toasts.push(e.text); return { value: undefined } })
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => { store[e.key] = e.value; return { value: undefined } })
  on('state.set', (_: any, e: any) => { views.push(e.value); return { value: { isSet: true, version: views.length } } })
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000, tokens: opts.tokens ?? 100000, percent: 10 }, rateLimits: (opts.plan ?? true) ? [{ kind: 'five_hour', percentUsed: 10 }] : [] } }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }))
  on('model.fork', (_: any, e: any) => { forks.push(e); return { value: { isAnswered: true, text: 'ok', effort: 'medium', usage: { input_tokens: 5, output_tokens: 1, cache_read_input_tokens: read, cache_creation_input_tokens: 0 } } } })
  let turns = 0
  const start = () => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  const turn = async () => {
    turns += 1
    const turnId = `t${turns}`
    await $.turn.start({ text: 'hi', turnId } as any)
    await $.turn.complete({ text: '', answer: '', durationMs: 1, isAborted: false, turnId, reason: 'answer' } as any)
  }
  const view = () => views.at(-1)
  return { clock, forks, toasts, store, views, start, turn, view, setRead: (n: number) => { read = n } }
}

test('it shares the cache\'s state: warm from a reload, its time to live, keep warm', async ($, on) => {
  const s = setup($, on)
  await s.start()
  expect(s.view()).toEqual({ lastWarm: 0, isCold: false, keepWarm: true, ttl: HR, isWarming: false })
  await s.clock.advance(5 * MIN); await s.turn()
  expect(s.view().lastWarm).toBe(5 * MIN)
})

test('idle near the end of the hour, it warms the cache with a tool-less fork', async ($, on) => {
  const s = setup($, on)
  await s.start(); await s.turn()
  await s.clock.advance(49 * MIN)
  expect(s.forks.length).toBe(0)
  await s.clock.advance(MIN + 30_000)
  expect(s.forks.length).toBe(1)
  expect(s.forks[0].prompt.includes('Do not use tools')).toBe(true)
  expect(s.forks[0].effort).toBe(undefined)
  expect(s.view().lastWarm).toBe(50 * MIN)
  await s.clock.advance(40 * MIN)
  expect(s.forks.length).toBe(1)
  await s.clock.advance(11 * MIN)
  expect(s.forks.length).toBe(2)
})

test('on an API key the cache lives five minutes: it warms at four', async ($, on) => {
  const s = setup($, on, { plan: false })
  await s.start(); await s.turn()
  expect(s.view().ttl).toBe(5 * MIN)
  await s.clock.advance(3 * MIN + 30_000)
  expect(s.forks.length).toBe(0)
  await s.clock.advance(MIN)
  expect(s.forks.length).toBe(1)
})

test('a warm that read nothing means it was cold: no more until a turn', async ($, on) => {
  const s = setup($, on, { read: 0 })
  await s.start(); await s.turn()
  await s.clock.advance(51 * MIN)
  expect([s.forks.length, s.view().isCold]).toEqual([1, true])
  await s.clock.advance(HR); await s.clock.advance(HR)
  expect(s.forks.length).toBe(1)
  s.setRead(90000)
  await s.turn()
  expect(s.view().isCold).toBe(false)
})

test('it stops six hours after the person\'s last message', async ($, on) => {
  const s = setup($, on)
  await s.start(); await s.turn()
  for (let i = 0; i < 6; i += 1) await s.clock.advance(HR)
  const done = s.forks.length
  expect(done).toBeGreaterThan(5)
  for (let i = 0; i < 3; i += 1) await s.clock.advance(HR)
  expect(s.forks.length).toBe(done)
})

test('a small conversation is not worth warming', async ($, on) => {
  const s = setup($, on, { tokens: 5000 })
  await s.start(); await s.turn()
  await s.clock.advance(HR); await s.clock.advance(HR)
  expect(s.forks.length).toBe(0)
})

test('off by default; /keepwarm turns it on and off, kept and shared', async ($, on) => {
  const s = setup($, on, { fresh: true })
  await s.start(); await s.turn()
  expect(s.view().keepWarm).toBe(false)
  await s.clock.advance(HR); await s.clock.advance(HR)
  expect(s.forks.length).toBe(0)
  expect((await $.command.run({ command: 'keepwarm', args: '' } as any)).text).toBe('Keep warm: on')
  expect([s.store.keepWarm, s.view().keepWarm]).toEqual([true, true])
  expect((await $.command.run({ command: 'keepwarm', args: 'off' } as any)).text).toBe('Keep warm: off')
  expect([s.store.keepWarm, s.view().keepWarm]).toEqual([false, false])
})

test('a message on a cold cache with a long conversation says what it costs', async ($, on) => {
  const s = setup($, on, { tokens: 330000, stored: false })
  await s.start(); await s.turn()
  await $.prompt.submit({ text: 'hola', origin: { kind: 'composer' } } as any)
  expect(s.toasts).toEqual([])
  await s.clock.advance(HR + MIN)
  await $.prompt.submit({ text: 'hola', origin: { kind: 'composer' } } as any)
  expect(s.toasts).toEqual(['Cold cache: this message writes 330k tokens again'])
})

test('a subagent\'s turn does not count as the conversation\'s', async ($, on) => {
  const s = setup($, on)
  await s.start(); await s.turn()
  await s.clock.advance(30 * MIN)
  await $.turn.start({ text: 'x', turnId: 'sub', agentId: 'a1' } as any)
  await $.turn.complete({ text: '', answer: '', durationMs: 1, isAborted: false, turnId: 'sub', reason: 'answer' } as any)
  await s.clock.advance(21 * MIN)
  expect(s.forks.length).toBe(1)
})
