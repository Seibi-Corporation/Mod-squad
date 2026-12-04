import type { EngineInterface, Register } from 'claude-code'

import { columnsOf, pill, widthOf } from './pill'
import { ask, marks, parse, RULES } from './rules'
import type { Reply } from './rules'
import { DEFAULT_STYLE, INSTRUCTIONS, LABELS, STYLE_KEY, STYLES, styleOf } from './style'
import type { Style } from './style'

// Toast texts: the app shows the mod's name in front, so none repeats it.
const FAILED = 'Failed, try again'
const CHANGED = 'You changed the text, so it was kept'
const FINE = 'It is already clear'
const NOT_WRITTEN = 'Could not write in the box'

// The app background in dark mode, measured on screen; a mod cannot read it.
const PAGE = '#191919'

const ENHANCE = 'Enhance'
const UNDO = 'Undo'

// One size for the pill, Enhance's, whatever it says and under the pointer.
const PILL_WIDTH = widthOf(ENHANCE)

// The box may take no text for a moment (a dialog closing): try again.
const CLOSING_MS = 400
const TRIES = 5

let isNative = false
let isOver = false
let draft = ''
let isWorking = false
let call = new AbortController()
// After an enhance: the text before it and the one it wrote. While the box
// holds the written text the pill is Undo; any change to it ends that.
let undo: { original: string; improved: string } | null = null
// The answer style the pills hold; read from the store once, kept there on
// every pick, so the last one is the default next time.
let style: Style = DEFAULT_STYLE
let isStyleRead = false
// The style pill under the pointer.
let hoveredStyle: Style | null = null

function redraw($: EngineInterface) {
  $.ui.invalidate('ui.render')
}

// A pop-up toast. The app always puts the mod's name in front of it
// ("pillnocchio: …") and no option takes that away; the texts carry no name.
function tell($: EngineInterface, text: string) {
  $.ui.toast(text)
}

async function readStyle($: EngineInterface) {
  if (isStyleRead) return
  try {
    style = styleOf(await $.store.get(STYLE_KEY))
  } catch {
    // An unreadable store: the default stands.
  }
  isStyleRead = true
}

// One of the two is always on: picking one turns the other off.
async function pickStyle($: EngineInterface, next: Style) {
  isStyleRead = true
  if (next === style) return
  style = next
  redraw($)
  tell($, `Mode ${LABELS[next]}`)
  try {
    await $.store.set(STYLE_KEY, next)
  } catch {
    tell($, 'Could not save the answer style')
  }
}

const isStyle = (element: string): element is Style => STYLES.includes(element as Style)

// An empty box or a slash command: the button is there, and a press does nothing.
const canEnhance = (text: string) => text.trim() !== '' && !text.trim().startsWith('/')

const canUndo = () => undo !== null && draft === undo.improved

function watch($: EngineInterface, text: string) {
  draft = text
  if (undo !== null && text !== undo.improved) {
    undo = null
    redraw($)
  }
}

// One pill: Undo while the enhanced text is untouched, Enhance otherwise.
function press($: EngineInterface) {
  if (isWorking) return
  if (canUndo()) void restore($)
  else void enhance($)
}

// Puts back the text from before the enhance; no model call.
async function restore($: EngineInterface) {
  const before = undo
  if (before === null) return
  undo = null
  isOver = false
  redraw($)
  if (!(await fill($, before.original))) tell($, NOT_WRITTEN)
}

async function request(
  $: EngineInterface,
  text: string,
  signal: AbortSignal,
): Promise<Reply | null> {
  const reply = await $.model.complete(
    {
      model: 'sonnet',
      system: RULES,
      prompt: ask(text),
      maxTokens: 4000,
      effort: 'low',
      timeoutMs: 60000,
    },
    { signal },
  )
  if (!reply.isAnswered) return null
  const result = parse(reply.text)
  if (result?.kind !== 'prompt') return result
  const isWhole = marks(text).every(mark => result.text.includes(mark))
  return isWhole ? result : null
}

async function fill($: EngineInterface, text: string) {
  for (let i = 0; i < TRIES; i += 1) {
    const filled = await $.prompt.fill({ text, mode: 'replace' })
    if (filled.isFilled) {
      draft = text
      return true
    }
    // No box at all, or a write that may have landed: not tried again.
    if (filled.refusal === 'no_composer' || filled.refusal === 'unanswered') return false
    await $.clock.sleep(CLOSING_MS)
  }
  return false
}

async function enhance($: EngineInterface) {
  const text = draft
  if (isWorking || !canEnhance(text)) return
  const mine = new AbortController()
  call = mine
  isWorking = true
  // The pill goes away under the pointer, which then never leaves it.
  isOver = false
  redraw($)
  try {
    const result = await request($, text, mine.signal)
    // Sent or cleared meanwhile: there is nothing left to replace.
    if (mine.signal.aborted) return
    if (result === null) tell($, FAILED)
    else if (draft !== text) tell($, CHANGED)
    else if (result.kind === 'keep' || result.text === text.trim()) tell($, FINE)
    else {
      // Set first: the fill's own change must not end the Undo it starts.
      undo = { original: text, improved: result.text }
      if (!(await fill($, result.text))) {
        undo = null
        tell($, NOT_WRITTEN)
      }
    }
  } catch {
    if (!mine.signal.aborted) tell($, FAILED)
  } finally {
    if (call === mine) {
      isWorking = false
      redraw($)
    }
  }
}

function stop($: EngineInterface) {
  call.abort()
  if (isWorking) {
    isWorking = false
    redraw($)
  }
}

// Enter while a pill holds the keyboard sends nothing: a mod sees only the
// box's text, never the images attached to it, and a prompt a mod sends carries
// none, so sending from here would lose them. The keys go back with Esc.
const SEND_IN_BOX = 'Press Esc, then Enter'

function enterOnPill($: EngineInterface) {
  if (draft.trim() !== '') tell($, SEND_IN_BOX)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await readStyle($)
    redraw($)
    return started
  })

  on('prompt.edit', async ($, e, next) => {
    const box = await next(e)
    watch($, box.text)
    return box
  })

  // History, undo, a clear, this mod's own fill.
  on('prompt.change', ($, e, next) => {
    watch($, e.text)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // The person's own prompts. A system notice does not touch the draft, nor
    // carry the style.
    if (!['composer', 'bridge', 'sdk'].includes(e.origin.kind)) return next(e)
    stop($)
    watch($, '')
    // A slash command, or a prompt the person does not see: as it is.
    if (e.command !== undefined || e.isMeta) return next(e)
    // Beside the message, unseen: the style every answer follows.
    await readStyle($)
    return next({ ...e, context: [...(e.context ?? []), INSTRUCTIONS[style]] })
  })

  on('ui.message', ($, e, next) => {
    // Enter on any pill: a word on how to send, nothing sent.
    if (e.data === 'submit' && (e.element === 'enhance' || isStyle(e.element))) {
      enterOnPill($)
      return next(e)
    }
    // The style pills: a press picks one, the pointer lights it.
    if (isStyle(e.element)) {
      const element = e.element
      if (e.data === 'press') void pickStyle($, element)
      if (e.data === 'enter' || e.data === 'leave') {
        const over = e.data === 'enter' ? element : hoveredStyle === element ? null : hoveredStyle
        if (over !== hoveredStyle) {
          hoveredStyle = over
          redraw($)
        }
      }
      return next(e)
    }
    if (e.element !== 'enhance') return next(e)
    if (e.data === 'press') press($)
    if (e.data === 'enter' || e.data === 'leave') {
      const over = e.data === 'enter'
      if (over !== isOver) {
        isOver = over
        redraw($)
      }
    }
    return next(e)
  })

  // The drawn pill failed: fall back to the app's own button.
  on('ui.fault', ($, e, next) => {
    isNative = true
    redraw($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // Always shown, as the recommendation is; a survey still takes the band.
    if (e.props.hasSurvey) return next(e)
    const { Box, Button } = $.ui.resolve(e)
    await readStyle($)

    // The pill stays as it is while Sonnet works: no progress text.
    const label = canUndo() ? UNDO : ENHANCE
    const button = (
      <Button key="enhance" label={label} hotkey="e" onPress={() => press($)} />
    )
    // The style pills as the app's buttons: the one on is ticked.
    const styleButtons = STYLES.map(one => (
      <Button
        key={one}
        label={one === style ? `✓ ${LABELS[one]}` : LABELS[one]}
        hotkey={one === 'concise' ? 'c' : 'x'}
        onPress={() => void pickStyle($, one)}
      />
    ))
    const buttons = (
      <Box flexDirection="row" gap={1}>
        {button}
        {styleButtons}
      </Box>
    )
    if (e.surface !== 'desktop') return buttons

    const { Client, Svg } = $.ui.resolve(e)
    // A drawn pill with its invisible press area laid over it.
    const drawnPill = (key: string, shape: ReturnType<typeof pill>) => {
      const columns = columnsOf(shape.width)
      return (
        <Box>
          <Svg {...shape} />
          <Box position="absolute" top={0} left={0}>
            <Client
              key={key}
              module="./press.tsx"
              width={columns}
              height={1}
              props={{ columns }}
            />
          </Box>
        </Box>
      )
    }
    // The one on is filled; the other is outlined, brighter under the pointer.
    const drawn = (
      <Box flexDirection="row">
        {drawnPill('enhance', pill(label, isOver, PILL_WIDTH))}
        {STYLES.map(one =>
          drawnPill(one, pill(LABELS[one], one === style, undefined, hoveredStyle === one)),
        )}
      </Box>
    )

    // The app paints a gray card behind the band: cover it with the page color
    // and pull the row out of its padding to the left edge.
    return (
      <Box height={1} width="100%">
        <Box
          position="absolute"
          top={-1}
          bottom={-1}
          left={-2}
          right={-2}
          backgroundColor={PAGE}
        />
        <Box position="absolute" top={0} left={-1} paddingLeft="xs" paddingTop="md">
          <Box flexDirection="row" alignItems="center" height={1}>
            {isNative ? buttons : drawn}
          </Box>
        </Box>
      </Box>
    )
  })
}
