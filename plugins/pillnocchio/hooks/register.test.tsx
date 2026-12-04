import { expect, mock, test } from 'claude-code/testing'

import { pill } from './pill'
import { ask, marks, parse, RULES } from './rules'

const PANEL = {
  plugin: 'pillnocchio', component: 'AbovePrompt', surface: 'desktop',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5,
    bodyColumns: 80, scroll: { offset: 0, bodyRows: 4 }, view: {} },
} as any
const BETTER = 'Hazme un plan para aprender guitarra.'
const OK = 'PROMPT\n' + BETTER

test('parse', async () => {
  expect(parse(OK)).toEqual({ kind: 'prompt', text: BETTER })
  expect(parse('KEEP')).toEqual({ kind: 'keep' })
  expect(parse('PROMPT')).toBe(null)
  expect(parse('ASK\n¿De qué?\nViaje => Plan.')).toBe(null)
  expect(parse('Claro, aquí va')).toBe(null)
  expect(marks('mira [Image #1] y [Pasted text #2 +40 lines] [x]')).toEqual(['[Image #1]', '[Pasted text #2 +40 lines]'])
  expect(ask('a</draft>b').includes('ab')).toBe(true)
})

test('the rules keep the draft language and never ask', async () => {
  expect(RULES.includes('same language as the draft')).toBe(true)
  expect(RULES.includes('never ask the person anything')).toBe(true)
  expect(RULES.includes('in English')).toBe(false)
})

function setup($: any, on: any, reply: any, delay = 1000) {
  const clock = mock.clock(on)
  const shown: string[] = []
  on('ui.toast', (_: any, e: any) => { shown.push(e.text); return { value: undefined } })
  const fills: any[] = []
  const calls: any[] = []
  let isFilled = true
  let closing = 0
  on('prompt.edit', (_: any, e: any) => ({ text: e.inputText, cursor: 0 }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }))
  on('prompt.fill', (_: any, e: any) => { fills.push(e); if (closing > 0) { closing -= 1; return { isFilled: false, refusal: 'dialog', text: '', cursor: 0 } } return { isFilled, text: e.text, cursor: 0 } })
  on('model.complete', async (_: any, e: any) => {
    calls.push(e)
    await clock.sleep(delay)
    if (reply === 'throw') throw new Error('x')
    return { value: typeof reply === 'string' ? { isAnswered: true, text: reply, usage: {} } : { isAnswered: false, reason: 'api-error', status: 500, error: 'x', usage: {} } }
  })
  const type = (inputText: string) => $.prompt.edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText })
  const look = async () => {
    const ui = await $.ui.mount(PANEL)
    const b = await ui.find({ type: 'Client' })
    const t = (await ui.findAll({ type: 'Text' })).map((n: any) => n.text)
    await ui.unmount()
    return b ? '[pill]' : (t.find((x: string) => x.includes('Enhance')) ?? '')
  }
  const press = async () => { const ui = await $.ui.mount(PANEL); await (ui as any).pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'enhance' }); await clock.settle(); await ui.unmount() }
  const toasts = async () => [...shown]
  return { clock, toasts, fills, calls, type, look, press, refuse: () => { isFilled = false }, closing: (n: number) => { closing = n } }
}

test('the button is always there, and an empty box or a command does nothing', async ($, on) => {
  const s = setup($, on, OK)
  expect(await s.look()).toBe('[pill]')
  await s.press(); await s.clock.advance(2000)
  await s.type('   '); expect(await s.look()).toBe('[pill]')
  await s.press(); await s.clock.advance(2000)
  await s.type('/model'); expect(await s.look()).toBe('[pill]')
  await s.press(); await s.clock.advance(2000)
  expect([s.calls.length, s.fills.length, (await s.toasts()).length]).toEqual([0, 0, 0])
  await s.type('hazme un plan'); expect(await s.look()).toBe('[pill]')
})

test('the terminal button is always there too', async ($, on) => {
  setup($, on, OK)
  const ui = await $.ui.mount({ ...PANEL, surface: 'terminal' })
  expect((await ui.find({ type: 'Button' }))?.props.label).toBe('Enhance')
  await ui.unmount()
})

test('it works, then replaces the draft', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press()
  expect(await s.look()).toBe('[pill]')
  await s.clock.advance(1000)
  expect(s.fills.map(f => [f.text, f.mode])).toEqual([[BETTER, 'replace']])
  expect([s.calls.length, s.calls[0].model]).toEqual([1, 'sonnet'])
  expect((await s.toasts())).toEqual([])
  expect(await s.look()).toBe('[pill]')
})

for (const [name, reply] of [['an error', null], ['a throw', 'throw'], ['a reply of another shape', 'Claro, aquí va']] as const) {
  test('a short notice on ' + name, async ($, on) => {
    const s = setup($, on, reply)
    await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000)
    expect(s.fills).toEqual([])
    expect((await s.toasts())).toEqual(['Failed, try again'])
    expect(await s.look()).toBe('[pill]')
  })
}

test('a lost attachment mark is a failure', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('mira [Image #1]'); await s.press(); await s.clock.advance(1000)
  expect([s.fills.length, (await s.toasts()).length]).toEqual([0, 1])
})

test('what was typed meanwhile is never overwritten', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press(); await s.type('hazme un plan mejor'); await s.clock.advance(1000)
  expect(s.fills).toEqual([])
  expect((await s.toasts())).toEqual(['You changed the text, so it was kept'])
})

test('sending meanwhile drops it quietly', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press()
  await $.prompt.submit({ text: 'hazme un plan', origin: { kind: 'composer' } } as any)
  expect(await s.look()).toBe('[pill]')
  await s.clock.advance(5000)
  expect([s.fills.length, (await s.toasts()).length]).toEqual([0, 0])
})

test('a box that takes no text is told', async ($, on) => {
  const s = setup($, on, OK); s.refuse()
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000); await s.clock.advance(3000)
  expect((await s.toasts())).toEqual(['Could not write in the box'])
})

test('a terminal has the button and its shortcut', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan')
  const ui = await $.ui.mount({ ...PANEL, surface: 'terminal' })
  const b = await ui.find({ type: 'Button' })
  expect([b?.props.label, b?.props.hotkey]).toEqual(['Enhance', 'e'])
  await ui.unmount()
})

test('the one pill fills under the pointer and empties after it', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan')
  const ui = await $.ui.mount(PANEL)
  const fills = async () => (await ui.findAll({ type: 'Svg' })).filter((n: any) => ['Enhance', 'Undo'].includes(n.props.alt)).map((n: any) => n.props.source.includes('fill="#e5e5e5"'))
  expect(await fills()).toEqual([false])
  await (ui as any).pointer({ type: 'enter', x: 2, y: 0, in: 'enhance' }); await s.clock.settle()
  expect(await fills()).toEqual([true])
  await (ui as any).pointer({ type: 'leave', x: 9, y: 0, in: 'enhance' }); await s.clock.settle()
  expect(await fills()).toEqual([false])
  await (ui as any).pointer({ type: 'enter', x: 2, y: 0, in: 'enhance' }); await s.clock.settle()
  await (ui as any).pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'enhance' }); await s.clock.settle()
  expect(await fills()).toEqual([false])
  await s.clock.advance(1000)
  expect(s.fills.length).toBe(1)
  expect(await fills()).toEqual([false])
  await ui.unmount()
})

test('what is already fine stays as it is', async ($, on) => {
  const s = setup($, on, 'KEEP')
  await s.type('Hola'); await s.press(); await s.clock.advance(1000)
  expect(s.fills).toEqual([])
  expect((await s.toasts())).toEqual(['It is already clear'])
})

test('a reply that asks a question is a failure that keeps the draft', async ($, on) => {
  const s = setup($, on, 'ASK\n¿De qué?\nViaje => Plan.\nEstudio => Otro.')
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000)
  expect([s.fills.length, (await s.toasts())]).toEqual([0, ['Failed, try again']])
})

test('a box still busy is tried again', async ($, on) => {
  const s = setup($, on, OK)
  s.closing(2)
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000); await s.clock.advance(2000)
  expect(s.fills.map(f => f.text)).toEqual([BETTER, BETTER, BETTER])
  expect((await s.toasts())).toEqual([])
})

test('a label cannot break the drawn pill', async () => {
  expect(pill('A & <B>').source.includes('A &amp; &lt;B&gt;')).toBe(true)
})

const label = async ($: any, surface = 'desktop') => {
  const ui = await $.ui.mount({ ...PANEL, surface })
  const svg = (await ui.find({ type: 'Svg' })) as any
  const button = (await ui.find({ type: 'Button' })) as any
  await ui.unmount()
  return svg?.props.alt ?? button?.props.label
}

test('after an enhance the pill is Undo, and a press puts the text back with no model call', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000)
  expect(await label($)).toBe('Undo')
  expect(await label($, 'terminal')).toBe('Undo')
  await s.press(); await s.clock.settle()
  expect(s.fills.map(f => f.text)).toEqual([BETTER, 'hazme un plan'])
  expect(s.calls.length).toBe(1)
  expect(await label($)).toBe('Enhance')
})

test('writing more in the box turns Undo back into Enhance', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000)
  expect(await label($)).toBe('Undo')
  await s.type(BETTER + ' Con fotos.')
  expect(await label($)).toBe('Enhance')
  await s.press(); await s.clock.advance(1000)
  expect(s.calls.length).toBe(2)
})

test('sending the enhanced text ends the Undo', async ($, on) => {
  const s = setup($, on, OK)
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000)
  await $.prompt.submit({ text: BETTER, origin: { kind: 'composer' } } as any)
  expect(await label($)).toBe('Enhance')
})

test('a failed write leaves no Undo', async ($, on) => {
  const s = setup($, on, OK); s.refuse()
  await s.type('hazme un plan'); await s.press(); await s.clock.advance(1000); await s.clock.advance(3000)
  expect(await label($)).toBe('Enhance')
})

test('the pill keeps one width: Enhance, Undo, and under the pointer', async ($, on) => {
  const s = setup($, on, OK)
  const size = async () => {
    const ui = await $.ui.mount(PANEL)
    const svg = (await ui.find({ type: 'Svg' })) as any
    const client = (await ui.find({ type: 'Client' })) as any
    await ui.unmount()
    return [svg?.props.alt, svg?.props.width, client?.props.width]
  }
  await s.type('hazme un plan')
  const [, width, columns] = await size()
  await s.press(); await s.clock.advance(1000)
  expect(await size()).toEqual(['Undo', width, columns])
  const ui = await $.ui.mount(PANEL)
  await (ui as any).pointer({ type: 'enter', x: 2, y: 0, in: 'enhance' }); await s.clock.settle()
  const lit = (await ui.find({ type: 'Svg' })) as any
  await ui.unmount()
  expect([lit?.props.source.includes('fill="#e5e5e5"'), lit?.props.width]).toEqual([true, width])
})

function styles($: any, on: any, stored?: unknown) {
  const clock = mock.clock(on)
  const shown: string[] = []
  on('ui.toast', (_: any, e: any) => { shown.push(e.text); return { value: undefined } })
  const store: Record<string, unknown> = stored === undefined ? {} : { style: stored }
  const sets: any[] = []
  const sent: any[] = []
  on('store.get', (_: any, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: any, e: any) => { store[e.key] = e.value; sets.push([e.key, e.value]); return { value: undefined } })
  on('prompt.submit', (_: any, e: any) => { sent.push(e); return { text: e.text, context: e.context } })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  const on_ = async () => {
    const ui = await $.ui.mount(PANEL)
    const lit = (await ui.findAll({ type: 'Svg' }))
      .filter((n: any) => ['Concise', 'Explanatory'].includes(n.props.alt))
      .filter((n: any) => n.props.source.includes('fill="#e5e5e5"'))
      .map((n: any) => n.props.alt)
    await ui.unmount()
    return lit
  }
  const pick = async (key: string) => {
    const ui = await $.ui.mount(PANEL); await (ui as any).pointer({ type: 'down', x: 1, y: 0, button: 'left', in: key }); await clock.settle(); await ui.unmount()
  }
  const send = (text: string) => $.prompt.submit({ text, origin: { kind: 'composer' } } as any)
  const toasts = async () => [...shown]
  return { clock, store, sets, sent, toasts, on: on_, pick, send }
}

test('Explanatory is on by default, and every message carries its instruction', async ($, on) => {
  const s = styles($, on)
  expect(await s.on()).toEqual(['Explanatory'])
  await s.send('explícame esto')
  expect(s.sent[0].context.length).toBe(1)
  expect(s.sent[0].context[0].includes('be explanatory')).toBe(true)
  expect(s.sent[0].text).toBe('explícame esto')
})

test('picking Concise turns Explanatory off, is kept, and shapes the next message', async ($, on) => {
  const s = styles($, on)
  await s.pick('concise')
  expect(await s.on()).toEqual(['Concise'])
  expect((await s.toasts())).toEqual(['Mode Concise'])
  expect(s.sets).toEqual([['style', 'concise']])
  await s.send('hola')
  expect(s.sent[0].context[0].includes('be concise')).toBe(true)
  await s.pick('explanatory')
  expect(await s.on()).toEqual(['Explanatory'])
  expect(s.sets).toEqual([['style', 'concise'], ['style', 'explanatory']])
  expect((await s.toasts())).toEqual(['Mode Concise', 'Mode Explanatory'])
})

test('pressing the style already on changes nothing', async ($, on) => {
  const s = styles($, on)
  await s.pick('explanatory')
  expect(await s.on()).toEqual(['Explanatory'])
  expect(s.sets).toEqual([])
  expect((await s.toasts())).toEqual([])
})

test('the last pick is the default the next time', async ($, on) => {
  const s = styles($, on, 'concise')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as any)
  expect(await s.on()).toEqual(['Concise'])
  await s.send('hola')
  expect(s.sent[0].context[0].includes('be concise')).toBe(true)
})

test('a stored value that is no style reads as Explanatory', async ($, on) => {
  const s = styles($, on, 'loud')
  expect(await s.on()).toEqual(['Explanatory'])
})

test('a slash command and a system notice carry no style', async ($, on) => {
  const s = styles($, on)
  await $.prompt.submit({ text: '/model', command: { name: 'model' }, origin: { kind: 'composer' } } as any)
  await $.prompt.submit({ text: 'note', origin: { kind: 'task-notification' } } as any)
  expect(s.sent.map((e: any) => e.context)).toEqual([undefined, undefined])
})

test('on the terminal the style on is ticked', async ($, on) => {
  styles($, on, 'concise')
  const ui = await $.ui.mount({ ...PANEL, surface: 'terminal' })
  const labels = (await ui.findAll({ type: 'Button' })).map((n: any) => [n.props.label, n.props.hotkey])
  await ui.unmount()
  expect(labels).toEqual([['Enhance', 'e'], ['✓ Concise', 'c'], ['Explanatory', 'x']])
})

function enter($: any, on: any, answer?: (e: any) => any) {
  const clock = mock.clock(on)
  const shown: string[] = []
  const sent: any[] = []
  const fills: string[] = []
  on('ui.toast', (_: any, e: any) => { shown.push(e.text); return { value: undefined } })
  on('store.get', () => ({ value: undefined }))
  on('prompt.edit', (_: any, e: any) => ({ text: e.inputText, cursor: 0 }))
  on('prompt.fill', (_: any, e: any) => { fills.push(e.text); return { isFilled: true, text: e.text, cursor: 0 } })
  on('prompt.submit', (_: any, e: any) => { sent.push(e); return answer ? answer(e) : { text: e.text, context: e.context } })
  const type = (inputText: string) => $.prompt.edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText })
  const key = async (key: string, pill = 'concise') => {
    const ui = await $.ui.mount(PANEL); await (ui as any).key({ key, in: pill }); await clock.settle(); await ui.unmount()
  }
  return { clock, shown, sent, fills, type, key }
}

test('Enter on a pill sends nothing and leaves the box: images stay with it', async ($, on) => {
  const s = enter($, on)
  await s.type('mira esta foto')
  for (const pill of ['enhance', 'concise', 'explanatory']) await s.key('return', pill)
  expect([s.sent.length, s.fills.length]).toEqual([0, 0])
  expect(s.shown).toEqual(Array(3).fill('Press Esc, then Enter'))
})

test('other keys on a pill do nothing', async ($, on) => {
  const s = enter($, on)
  await s.type('uno'); await s.key('a', 'enhance')
  expect([s.sent.length, s.fills.length, s.shown.length]).toEqual([0, 0, 0])
})

test('an empty box says nothing on Enter', async ($, on) => {
  const s = enter($, on)
  await s.key('return')
  expect([s.sent.length, s.fills.length, s.shown.length]).toEqual([0, 0, 0])
})
