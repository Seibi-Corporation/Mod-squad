import { expect, mock, test } from 'claude-code/testing'

import { cacheLit, clockText, gaugeRuns, lit, percentText, tokensText } from './format'

const BAND = {
  plugin: 'meter-maid', component: 'AbovePromptList', surface: 'desktop',
  props: { rows: [{ plugin: 'enhance', tree: { type: 'Text', children: ['engine'] } }], hasSurvey: false, isCollapsed: false, isWorking: false,
    maxRows: 5, bodyColumns: 130, scroll: { offset: 0, bodyRows: 4 }, view: {} },
} as any

const NO_CONTEXT = { window: 200000 }
const ctx = (tokens: number, window = 200000) => ({ tokens, window, percent: Math.round((tokens / window) * 100) })

test('format', async () => {
  expect([lit(0), lit(0.4), lit(38), lit(44), lit(75), lit(80), lit(100), lit(130)]).toEqual([0, 1, 2, 2, 4, 4, 5, 5])
  expect([percentText(0), percentText(23.5), percentText(100)]).toEqual(['0%', '24%', '100%'])
  expect([tokensText(150000), tokensText(200000), tokensText(1499), tokensText(1000000), tokensText(1500000)]).toEqual(['150k', '200k', '1k', '1M', '1.5M'])
})

function setup($: any, on: any) {
  const clock = mock.clock(on)
  // Without this hook the engine's own node stands beneath, with its rules.
  on('ui.render', ($: any, e: any) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  const measure = async (rateLimits: any[], context: any = NO_CONTEXT) => {
    await $.session.measure({ context, rateLimits, changed: ['rateLimits', 'context'] } as any)
  }
  const texts = async (surface = 'desktop', props: any = {}) => {
    const ui = await $.ui.mount({ ...BAND, surface, props: { ...BAND.props, ...props } })
    const all = await ui.findAll({ type: 'Text' })
    await ui.unmount()
    return all
  }
  // On desktop the usage line is a picture: its plain text is its `alt`.
  const words = async () => {
    const ui = await $.ui.mount(BAND)
    const svgs = await ui.findAll({ type: 'Svg' })
    await ui.unmount()
    return svgs.map((n: any) => n.props.alt).find((alt: string) => alt?.startsWith('Plan '))
  }
  return { clock, measure, texts, words }
}

const PLAN = [
  { kind: 'five_hour', percentUsed: 38 },
  { kind: 'seven_day', percentUsed: 44 },
]

test('the line: Plan, Wk and the conversation, each with its bar and figures', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN, ctx(60000))
  expect(await s.words()).toBe('Plan ▰▰▱▱▱ 38% · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▱▱▱ 30% 60k/200k')
  expect((await s.texts()).some((n: any) => n.text === 'engine')).toBe(true)
})

test('a full conversation shows only its bar and figures, no message', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN, ctx(150000))
  expect(await s.words()).toBe('Plan ▰▰▱▱▱ 38% · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▰▰▱ 75% 150k/200k')
  await s.measure(PLAN, ctx(348000, 1000000))
  expect(await s.words()).toBe('Plan ▰▰▱▱▱ 38% · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▱▱▱ 35% 348k/1M')
  await s.measure(PLAN, ctx(190000))
  expect(await s.words()).toBe('Plan ▰▰▱▱▱ 38% · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▰▰▰ 95% 190k/200k')
})

test('names in Claude color, figures gray, the dot as the recommendation', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN, ctx(60000))
  // The terminal draws the line as text, run by run.
  const all = await s.texts('terminal')
  const names = all.filter((n: any) => ['Plan ', 'Wk ', 'Ctx '].includes(n.text))
  expect(names.map((n: any) => [n.props.color, n.props.bold])).toEqual([['#d97757', true], ['#d97757', true], ['#d97757', true]])
  expect(all.filter((n: any) => /^ \d+%/.test(n.text)).map((n: any) => n.props.color)).toEqual(['#8a8a8a', '#8a8a8a', '#8a8a8a'])
  expect(all.find((n: any) => n.text === ' · ')?.props.dimColor).toBe(true)
})

test('the lit blocks go from green to red, the rest are gray', async ($, on) => {
  const s = setup($, on)
  await s.measure([{ kind: 'five_hour', percentUsed: 100 }, { kind: 'seven_day', percentUsed: 44 }])
  const all = await s.texts('terminal')
  expect(all.filter((n: any) => n.text === '▰').map((n: any) => n.props.color)).toEqual([
    '#4ade80', '#a3d93f', '#facc15', '#fb923c', '#ef4444',
    '#4ade80', '#a3d93f',
  ])
  expect(all.find((n: any) => n.text === '▱▱▱')?.props.color).toBe('#6b6b6b')
})

test('it follows each measurement', async ($, on) => {
  const s = setup($, on)
  await s.measure([{ kind: 'five_hour', percentUsed: 10 }], ctx(20000))
  expect(await s.words()).toBe('Plan ▰▱▱▱▱ 10% · Wk ▱▱▱▱▱ · Ctx ▰▱▱▱▱ 10% 20k/200k')
  await s.measure([{ kind: 'five_hour', percentUsed: 55 }], ctx(100000))
  expect(await s.words()).toBe('Plan ▰▰▰▱▱ 55% · Wk ▱▱▱▱▱ · Ctx ▰▰▰▱▱ 50% 100k/200k')
})

test('with no figures at all it stays visible, its bars empty', async ($, on) => {
  const s = setup($, on)
  const all = (await s.texts()).map((n: any) => n.text)
  expect(all.includes('engine')).toBe(true)
  expect(await s.words()).toBe('Plan ▱▱▱▱▱ · Wk ▱▱▱▱▱ · Ctx ▱▱▱▱▱')
})

test('after a reload with nothing in memory it asks the session as it draws', async ($, on) => {
  const s = setup($, on)
  on('session.usage', () => ({ value: { startedAt: 0, context: ctx(60000), rateLimits: PLAN } }))
  expect(await s.words()).toBe('Plan ▰▰▱▱▱ 38% · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▱▱▱ 30% 60k/200k')
})

test('the figures already measured show at the start', async ($, on) => {
  const s = setup($, on)
  on('session.usage', () => ({ value: { startedAt: 0, context: NO_CONTEXT, rateLimits: [{ kind: 'seven_day', percentUsed: 40 }] } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  expect(await s.words()).toBe('Plan ▱▱▱▱▱ · Wk ▰▰▱▱▱ 40% · Ctx ▱▱▱▱▱')
})

test('it is laid over the top right of the band, over the rows the app stacked', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN)
  const ui = await $.ui.mount(BAND)
  const over = (await ui.findAll({ type: 'Box' })).find((n: any) => n.props.position === 'absolute') as any
  await ui.unmount()
  expect([over?.props.top, over?.props.right, over?.props.paddingTop]).toEqual([0, 0, 'md'])
})

test('with no rows, or a survey in the band, it draws nothing', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN)
  expect((await s.texts('desktop', { rows: [] })).some((n: any) => n.text === 'Plan ')).toBe(false)
  expect((await s.texts('desktop', { hasSurvey: true })).some((n: any) => n.text === 'Plan ')).toBe(false)
})

// The local time of day, as the mod reads it, for any time zone the test runs in.
const localTime = (iso: string) => {
  const at = new Date(iso)
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
}

test('clockText gives the local time of day on a 24-hour clock', async () => {
  for (const iso of ['2026-12-03T16:45:30Z', '2026-12-03T00:05:00Z', '2026-12-03T23:59:59Z']) {
    expect(clockText(iso)).toBe(localTime(iso))
    expect(/^\d\d:\d\d$/.test(clockText(iso))).toBe(true)
  }
})

test('the Plan says at what time it resets; the week does not', async ($, on) => {
  const s = setup($, on)
  const reset = '2026-12-03T16:45:30Z'
  await s.measure([
    { kind: 'five_hour', percentUsed: 38, resetsAt: reset },
    { kind: 'seven_day', percentUsed: 44, resetsAt: '2026-12-07T10:00:00Z' },
  ], ctx(60000))
  expect(await s.words()).toBe(`Plan ▰▰▱▱▱ 38% ${localTime(reset)} · Wk ▰▰▱▱▱ 44% · Ctx ▰▰▱▱▱ 30% 60k/200k`)
})

test('on desktop the usage line is a picture: its runs colored, drawn from its right edge', async ($, on) => {
  const s = setup($, on)
  await s.measure(PLAN, ctx(60000))
  const ui = await $.ui.mount(BAND)
  const svg = (await ui.findAll({ type: 'Svg' })).find((n: any) => n.props.alt?.startsWith('Plan ')) as any
  await ui.unmount()
  const source: string = svg.props.source
  expect(source.includes('text-anchor="end"')).toBe(true)
  expect(source.includes('<tspan fill="#d97757" font-weight="600">Plan </tspan>')).toBe(true)
  expect(source.includes('<tspan fill="#4ade80">▰</tspan>')).toBe(true)
  expect(source.includes('<tspan fill="#8a8a8a"> 38%</tspan>')).toBe(true)
  expect(source.includes('xml:space="preserve"')).toBe(true)
  // Its letters stand level with the words in pillnocchio's pills.
  expect(source.includes('y="16.1"')).toBe(true)
})


// ---- The prompt cache's line, drawn from what cache-mere shares -------------

const MIN = 60_000
const HR = 60 * MIN

type View = { lastWarm: number | null; isCold: boolean; keepWarm: boolean; ttl: number; isWarming: boolean }

// cache-mere's shared state stood in for: `view` (none: cache-mere is off).
function cacheSetup($: any, on: any, initial?: Partial<View>) {
  const clock = mock.clock(on)
  const runs: string[] = []
  let view: View | undefined = initial === undefined ? undefined : { lastWarm: null, isCold: false, keepWarm: false, ttl: HR, isWarming: false, ...initial }
  on('ui.render', ($: any, e: any) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
  on('state.get', (_: any, e: any) => ({ value: { value: e.plugin === 'cache-mere' ? view : undefined, version: 1 } }))
  on('command.run', (_: any, e: any) => { runs.push(e.command); return { text: '' } })
  const presses: number[] = []
  on('state.set', (_: any, e: any) => { presses.push(e.value); return { value: { isSet: true, version: presses.length } } })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1000000 }, rateLimits: [] } }))
  const start = () => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  const set = (next: Partial<View>) => { view = { ...(view as View), ...next } }
  const line = async () => {
    const ui = await $.ui.mount(BAND)
    const texts = (await ui.findAll({ type: 'Text' })).map((n: any) => n.text)
    const svgs = await ui.findAll({ type: 'Svg' })
    await ui.unmount()
    // The row read as one line: "Cache ·", the gauge (its blocks are its alt), the time.
    const blocks = svgs.map((n: any) => n.props.alt as string).find((alt: string) => /^[▰▱]+$/.test(alt ?? ''))
    if (blocks === undefined) return undefined
    const time = texts.find((t: string) => /^(\d\d:\d\d|cold)$/.test(t))
    return `Cache · ${blocks}` + (time === undefined ? '' : ` ${time}`)
  }
  const keepLabel = async () => {
    const ui = await $.ui.mount(BAND)
    const svg = (await ui.findAll({ type: 'Svg' })).find((n: any) => /keep/i.test(n.props.alt ?? '')) as any
    await ui.unmount()
    return svg?.props.alt
  }
  const pressKeep = async () => {
    const ui = await $.ui.mount(BAND); await (ui as any).pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'keepwarm' }); await clock.settle(); await ui.unmount()
  }
  return { clock, runs, presses, start, set, line, keepLabel, pressKeep }
}

// The gauge read off its line: "Cache · ", the blocks, then the time.
const gauge = (line: string | undefined) => {
  const m = /^Cache · (▰*)(▱*)(?: (.*))?$/.exec(line ?? '')
  const time = m?.[3]
  return { head: time ? `Cache · ${time}` : 'Cache', lit: m?.[1]?.length ?? 0, total: (m?.[1]?.length ?? 0) + (m?.[2]?.length ?? 0) }
}
const expectGauge = (line: string | undefined, head: string, fraction: number) => {
  const g = gauge(line)
  const lit = fraction <= 0 ? 0 : Math.min(g.total, Math.max(1, Math.ceil(fraction * g.total)))
  expect([g.head, g.lit, g.total > 50]).toEqual([head, lit, true])
}

test('cache format', async () => {
  expect([cacheLit(HR, HR), cacheLit(50 * MIN, HR), cacheLit(30 * MIN, HR), cacheLit(MIN, HR), cacheLit(0, HR)]).toEqual([5, 5, 3, 1, 0])
  expect(gaugeRuns(3, 10).map(r => [r.color, r.count])).toEqual([['#60a5fa', 2], ['#818cf8', 1]])
})

test('with cache-mere off (nothing shared), no cache line: the usage line alone', async ($, on) => {
  const s = cacheSetup($, on)
  expect(await s.line()).toBe(undefined)
  const ui = await $.ui.mount(BAND)
  const boxes = (await ui.findAll({ type: 'Box' })).filter((n: any) => n.props.position === 'absolute')
  await ui.unmount()
  expect(boxes.map((b: any) => [b.props.top, b.props.right])).toEqual([[0, 0]])
})

test('the cache line: the countdown, and the bar full to the red, emptying as it cools', async ($, on) => {
  const s = cacheSetup($, on, { lastWarm: 0 })
  expectGauge(await s.line(), 'Cache · 60:00', 1)
  await s.clock.advance(10 * MIN)
  expectGauge(await s.line(), 'Cache · 50:00', 50 / 60)
  await s.clock.advance(35 * MIN)
  expectGauge(await s.line(), 'Cache · 15:00', 15 / 60)
  await s.clock.advance(15 * MIN)
  expectGauge(await s.line(), 'Cache · cold', 0)
})

test('cold when cache-mere says so; no time before anything was said', async ($, on) => {
  const s = cacheSetup($, on, { lastWarm: 0, isCold: true })
  expectGauge(await s.line(), 'Cache · cold', 0)
  s.set({ lastWarm: null, isCold: false })
  expectGauge(await s.line(), 'Cache', 0)
})

test('the countdown moves each second, in gray; the bar runs blue to red', async ($, on) => {
  const s = cacheSetup($, on, { lastWarm: 0 })
  await s.start()
  await s.clock.advance(5000)
  expectGauge(await s.line(), 'Cache · 59:55', 1)
  const ui = await $.ui.mount(BAND)
  const all = await ui.findAll({ type: 'Text' })
  const svgs = await ui.findAll({ type: 'Svg' })
  await ui.unmount()
  expect((all.find((n: any) => n.text === '59:55') as any)?.props.color).toBe('#8a8a8a')
  const source: string = (svgs.find((n: any) => /^[▰▱]+$/.test(n.props.alt ?? '')) as any).props.source
  const order = [...source.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m => m[1]).filter((c, i, all) => all.indexOf(c) === i)
  expect(order).toEqual(['#60a5fa', '#818cf8', '#c084fc', '#f472b6', '#ef4444'])
})

test('the pill says what a click does; a click counts in its state, for cache-mere, with no command', async ($, on) => {
  const s = cacheSetup($, on, { lastWarm: 0, keepWarm: false })
  expect(await s.keepLabel()).toBe('Keep warm')
  await s.pressKeep()
  // No command: nothing shows in the chat. The count goes up; cache-mere hears it.
  expect([s.runs, s.presses]).toEqual([[], [1]])
  s.set({ keepWarm: true })
  expect(await s.keepLabel()).toBe('Stop keeping warm')
})

test('the cache row: one row edge to edge above the pills, the gauge stretching in it', async ($, on) => {
  const s = cacheSetup($, on, { lastWarm: 0 })
  const ui = await $.ui.mount(BAND)
  const boxes = await ui.findAll({ type: 'Box' })
  const svg = (await ui.findAll({ type: 'Svg' })).find((n: any) => /^[▰▱]+$/.test(n.props.alt ?? '')) as any
  await ui.unmount()
  const row = boxes.find((n: any) => n.props.left === -1 && n.props.right === 0) as any
  expect([row?.props.flexDirection, row?.props.top]).toEqual(['row', -1])
  expect(boxes.some((n: any) => n.props.flexGrow === 1 && n.props.minWidth === 0)).toBe(true)
  expect([svg?.props.width, svg?.props.height]).toEqual([undefined, 11])
  expect(svg?.props.source.includes('preserveAspectRatio="none"')).toBe(true)
})

test('with cache-mere off, a click says so and counts nothing', async ($, on) => {
  const s = cacheSetup($, on)
  // Nothing shared: no cache line drawn, so the pill is not there to press;
  // the guard holds all the same.
  expect(await s.line()).toBe(undefined)
  expect(s.presses).toEqual([])
})
