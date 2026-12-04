import { expect, mock, test } from 'claude-code/testing'

import { chat, lastMessages } from './chat'
import { ask, parse } from './rules'

const FOOTER = {
  plugin: 'opus-pocus', component: 'SessionMode', surface: 'desktop', props: { modes: [] },
} as any

const REST = '✺ Claude · ▰▰▰▰▰'

test('parse', async () => {
  expect(parse('Opus | high | unclear bug')).toEqual({ model: 'Opus', effort: 'high', reason: 'unclear bug' })
  expect(parse('haiku | LOW | rename files\nmore')).toEqual({ model: 'Haiku', effort: 'low', reason: 'rename files' })
  expect(parse('Opus | xxhigh | debugging')?.effort).toBe('xhigh')
  expect(parse('Opus | extreme | x')).toBe(null)
  expect(parse('Model: Haiku | effort: low | reason: simple thanks')).toEqual({ model: 'Haiku', effort: 'low', reason: 'simple thanks' })
  expect(parse('I think Opus')).toBe(null)
  expect(ask('x'.repeat(9000)).length < 4100).toBe(true)
})

function setup($: any, on: any, delay = 0, isEngine = false) {
  const clock = mock.clock(on)
  const calls: string[] = []
  on('session.messages', () => ({ value: [{ role: 'user', text: 'old one', toolUses: [] }] }))
  on('prompt.edit', (_: any, e: any) => ({ text: e.inputText, cursor: 0 }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }))
  on('model.complete', async (_: any, e: any) => {
    calls.push(e.prompt)
    if (delay) await clock.sleep(delay)
    if (e.prompt.includes('fails')) return { value: { isAnswered: false, reason: 'api-error', status: 500, error: 'x', usage: {} } }
    return { value: { isAnswered: true, text: e.prompt.includes('effort:') ? `Opus | ${/effort:([a-z]+)/.exec(e.prompt)![1]} | x` : 'Opus | high | unclear bug', usage: {} } }
  })
  // Without this hook the engine's own node stands beneath, with its rules.
  if (!isEngine) on('ui.render', ($: any, e: any) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
  const type = (inputText: string) => $.prompt.edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText })
  const line = async () => {
    const ui = await $.ui.mount(FOOTER)
    const x = (await ui.findAll({ type: 'Text' })).map((n: any) => n.text).filter((x: string) => x !== 'engine')
    await ui.unmount()
    return x[0]
  }
  return { clock, calls, type, line }
}

test('a burst asks once, the answer shows, submit hides', async ($, on) => {
  const s = setup($, on)
  await s.type('por que'); await s.clock.advance(500)
  await s.type('por que truena'); await s.clock.advance(999)
  expect(s.calls.length).toBe(0)
  await s.clock.advance(1)
  expect(s.calls.length).toBe(1)
  expect(s.calls[0]!.startsWith('<chat>')).toBe(true)
  expect(s.calls[0]!.includes('[user] old one')).toBe(true)
  expect(await s.line()).toBe('✺ Opus · ▰▰▰▱▱')
  await $.prompt.submit({ text: 'por que truena', origin: { kind: 'composer' } } as any)
  expect(await s.line()).toBe(REST)
})

test('a late answer after submit is dropped', async ($, on) => {
  const s = setup($, on, 3000)
  await s.type('por que truena'); await s.clock.advance(1000)
  expect(await s.line()).toBe('✺ Claude · ▰▱▱▱▱')
  await $.prompt.submit({ text: 'por que truena', origin: { kind: 'composer' } } as any)
  await s.clock.advance(5000)
  expect(await s.line()).toBe(REST)
})

test('failure is told; commands and short drafts ask nothing', async ($, on) => {
  const s = setup($, on)
  await s.type('/model'); await s.clock.advance(2000)
  await s.type('ab'); await s.clock.advance(2000)
  expect(s.calls.length).toBe(0)
  await s.type('this fails'); await s.clock.advance(1000)
  expect(await s.line()).toBe('model advice unavailable')
})

test('the model has the Claude color and the effort goes from green to red', async ($, on) => {
  const s = setup($, on)
  const colors = { low: '#4ade80', medium: '#a3d93f', high: '#facc15', xhigh: '#fb923c', max: '#ef4444' }
  for (const [level, color] of Object.entries(colors)) {
    await s.type('effort:' + level); await s.clock.advance(1000)
    const ui = await $.ui.mount(FOOTER)
    expect((await ui.find({ type: 'Text', text: /^✺ Opus$/ }))?.props.color).toBe('#d97757')
    const all = await ui.findAll({ type: 'Text' })
    const lit = Object.keys(colors).indexOf(level) + 1
    expect(all.find((n: any) => n.text === '▰'.repeat(lit) && n.props.color === color) !== undefined).toBe(true)
    await ui.unmount()
  }
})

test('only the last four messages with words, shortened', async () => {
  const rows = [
    { role: 'user', text: 'one' }, { role: 'assistant', text: 'two' },
    { role: 'user', text: 'three <system-reminder>hidden</system-reminder>' },
    { role: 'assistant', text: 'reading' }, { role: 'user', text: '' },
    { role: 'assistant', text: 'four' }, { role: 'user', text: '<task-notification>x' },
    { role: 'user', text: 'y'.repeat(5000) },
  ] as any
  const last = lastMessages(rows)
  expect(last.slice(0, 3).map(m => m.text)).toEqual(['two', 'three', 'four'])
  expect(last.length).toBe(4)
  expect(chat(rows).length < 700).toBe(true)
  expect(chat([])).toBe('')
})

test('an unreadable chat still gets advice', async ($, on) => {
  const s = setup($, on)
  on('session.messages', { last: 200 } as any, () => { throw new Error('no') })
  await s.type('por que truena'); await s.clock.advance(1000)
  expect(await s.line()).toBe('✺ Opus · ▰▰▰▱▱')
})

test('the engine takes the tree around its own node', async ($, on) => {
  const s = setup($, on, 0, true)
  await s.type('por que truena'); await s.clock.advance(1000)
  expect(await s.line()).toBe('✺ Opus · ▰▰▰▱▱')
})

test('at rest the bars are the five colors, with nothing typed', async ($, on) => {
  const s = setup($, on, 0, true)
  expect(await s.line()).toBe(REST)
  const ui = await $.ui.mount(FOOTER)
  const bars = (await ui.findAll({ type: 'Text' })).filter((n: any) => n.text === '▰')
  expect(bars.map((n: any) => n.props.color)).toEqual(['#4ade80', '#a3d93f', '#facc15', '#fb923c', '#ef4444'])
  await ui.unmount()
})

test('a light runs while Haiku decides, and stops', async ($, on) => {
  const s = setup($, on, 2000, true)
  const frames: unknown[] = []
  await s.type('por que truena'); await s.clock.advance(1000)
  for (let i = 0; i < 9; i += 1) { frames.push(await s.line()); await s.clock.advance(160) }
  expect(frames.map(f => String(f).slice(11).indexOf('▰'))).toEqual([0, 1, 2, 3, 4, 3, 2, 1, 0])
  await s.clock.advance(2000)
  expect(await s.line()).toBe('✺ Opus · ▰▰▰▱▱')
  await s.clock.advance(1000)
  expect(await s.line()).toBe('✺ Opus · ▰▰▰▱▱')

  await s.type('por que truena ahora'); await s.clock.advance(1160)
  expect(await s.line()).toBe('✺ Claude · ▱▰▱▱▱')
  await $.prompt.submit({ text: 'x', origin: { kind: 'composer' } } as any)
  expect(await s.line()).toBe(REST)
  await s.clock.advance(5000)
  expect(await s.line()).toBe(REST)
})

test('the light stops by itself when no answer ever comes', async ($, on) => {
  const s = setup($, on, 60000, true)
  await s.type('por que truena'); await s.clock.advance(1160)
  expect(await s.line()).toBe('✺ Claude · ▱▰▱▱▱')
  await s.clock.advance(20000)
  expect(await s.line()).toBe(REST)
})
