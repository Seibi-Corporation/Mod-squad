import type { EngineInterface, Register, Timer } from 'claude-code'

import { chat, ROWS } from './chat'
import { ask, EFFORTS, parse, RULES } from './rules'
import type { Advice } from './rules'

// Ask only after a pause, so a burst of keys costs one call.
const PAUSE_MS = 1000
const MIN_LENGTH = 4

// Claude's terracotta.
const MODEL_COLOR = '#d97757'

// Green to red, one step per level.
const EFFORT_COLORS: Record<Advice['effort'], string> = {
  low: '#4ade80',
  medium: '#a3d93f',
  high: '#facc15',
  xhigh: '#fb923c',
  max: '#ef4444',
}

// The meter: filled bars in the level's color, then hollow ones in gray.
const UNLIT_COLOR = '#6b6b6b'
// The app draws no Svg in this row: the closest character to Claude's mark.
const LOGO = '✺'
const REST_LABEL = `${LOGO} Claude`
const LIT = '▰'
const UNLIT = '▱'

// While Haiku decides, one light runs along the bars and back.
const FRAME_MS = 160
const PATH = [0, 1, 2, 3, 4, 3, 2, 1]
// Past the call's own time limit: the light never outlives it.
const MAX_FRAMES = 75



type View = Advice | { model: null; reason: string } | null

const UNAVAILABLE: View = { model: null, reason: 'model advice unavailable' }

let current: View = null
let draft = ''
let timer: Timer | undefined
let light: Timer | undefined
let frame: number | null = null
let call = new AbortController()

function show($: EngineInterface, view: View) {
  if (view === current) return
  current = view
  $.ui.invalidate('ui.render')
}

function stopLight($: EngineInterface) {
  light?.cancel()
  light = undefined
  if (frame === null) return
  frame = null
  $.ui.invalidate('ui.render')
}

function startLight($: EngineInterface) {
  light?.cancel()
  frame = 0
  $.ui.invalidate('ui.render')
  light = $.clock.every(FRAME_MS, () => {
    if (frame === null) return
    if (frame >= MAX_FRAMES) {
      stopLight($)
      return
    }
    frame += 1
    $.ui.invalidate('ui.render')
  })
}

function watch($: EngineInterface, text: string) {
  const next = text.trim()
  if (next === draft) return
  draft = next
  timer?.cancel()
  call.abort()
  stopLight($)
  // Slash commands are not sent to a model as a task.
  if (next.length < MIN_LENGTH || next.startsWith('/')) {
    show($, null)
    return
  }
  timer = $.clock.after(PAUSE_MS, () => void classify($, next))
}

// Without the chat the draft alone still gets its advice.
async function recent($: EngineInterface): Promise<string> {
  try {
    const rows = await $.session.messages({ last: ROWS })
    return Array.isArray(rows) ? chat(rows) : ''
  } catch {
    return ''
  }
}

async function classify($: EngineInterface, text: string) {
  if (text !== draft) return
  const mine = new AbortController()
  call = mine
  startLight($)
  const before = await recent($)
  if (text !== draft || mine.signal.aborted) return
  let view: View = UNAVAILABLE
  try {
    const reply = await $.model.complete(
      {
        model: 'haiku',
        system: RULES,
        prompt: before + ask(text),
        // A cap, not a cost: most replies take about 15.
        maxTokens: 300,
        timeoutMs: 8000,
      },
      { signal: mine.signal },
    )
    if (reply.isAnswered) view = parse(reply.text) ?? UNAVAILABLE
  } catch {
    // Refused before it was sent (a blocked model): say it is unavailable.
  }
  // The draft changed or was sent meanwhile: this answer is stale.
  if (text !== draft || mine.signal.aborted) return
  stopLight($)
  show($, view)
}


export const register: Register = on => {
  on('prompt.edit', async ($, e, next) => {
    const box = await next(e)
    watch($, box.text)
    return box
  })

  // History, undo, clear: changes that are not keystrokes.
  on('prompt.change', ($, e, next) => {
    watch($, e.text)
    return next(e)
  })

  // A message or a slash command sent from the box: the draft is gone. (No
  // hook on command.run: one on every command made the app name this mod in
  // front of every command's answer, "…+opus-pocus: …".)
  on('prompt.submit', ($, e, next) => {
    // A system notice does not hide the line for a draft in progress.
    if (['composer', 'bridge', 'sdk'].includes(e.origin.kind)) watch($, '')
    return next(e)
  })

  // The right of the prompt footer. One Text: the app keeps words and colors
  // there, but draws no Svg or border.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const modes = await next(e)
    // The running light hides the last advice: it is being replaced.
    const step = frame === null ? null : PATH[frame % PATH.length]
    const advice = step === null ? current : null
    const { Box, Text } = $.ui.resolve(e)

    if (advice !== null && advice.model === null) {
      return (
        <Box flexDirection="row" gap={1}>
          <Text dimColor italic>
            {advice.reason}
          </Text>
          {modes}
        </Box>
      )
    }

    // At rest, every bar is lit in its own level's color.
    const lit = advice === null ? 0 : EFFORTS.indexOf(advice.effort) + 1
    const bars =
      advice === null
        ? EFFORTS.map((effort, index) =>
            step === null || step === index ? (
              <Text color={EFFORT_COLORS[effort]}>{LIT}</Text>
            ) : (
              <Text color={UNLIT_COLOR}>{UNLIT}</Text>
            ),
          )
        : [
            <Text color={EFFORT_COLORS[advice.effort]}>{LIT.repeat(lit)}</Text>,
            <Text color={UNLIT_COLOR}>
              {UNLIT.repeat(EFFORTS.length - lit)}
            </Text>,
          ]

    // No width on this Box: the engine refuses one around its own node.
    return (
      <Box flexDirection="row" gap={1}>
        <Text>
          <Text color={MODEL_COLOR} bold>
            {advice?.model ? `${LOGO} ${advice.model}` : REST_LABEL}
          </Text>
          <Text dimColor> · </Text>
          {bars}
        </Text>
        {modes}
      </Box>
    )
  })
}
