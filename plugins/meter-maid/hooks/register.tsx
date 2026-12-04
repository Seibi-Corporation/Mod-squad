import type { EngineInterface, Register, SessionContextUsage, SessionRateLimit, Timer } from 'claude-code'

import type {} from './cache-view'
import {
  BLOCK_COLORS,
  BLOCKS,
  CACHE_COLORS,
  cacheLit,
  clockText,
  countdownText,
  gaugeRuns,
  LIT,
  lit,
  percentText,
  tokensText,
  UNLIT,
  WINDOWS,
} from './format'
import { GAUGE_BLOCKS, gaugeSvg, lineSvg } from './line'
import type { Segment } from './line'
import { columnsOf, pill, widthOf } from './pill'

// As the recommendation draws its model: Claude's terracotta, bold.
const CLAUDE_COLOR = '#d97757'
const GRAY = '#8a8a8a'
const UNLIT_COLOR = '#6b6b6b'
// The separator's dim gray, as the app draws dim text, for the drawn line.
const DIM_COLOR = '#6b6b6b'

let rateLimits: readonly SessionRateLimit[] = []
let context: SessionContextUsage | null = null

type Figures = { rateLimits: readonly SessionRateLimit[]; context: SessionContextUsage }

function keep(next: Figures) {
  rateLimits = next.rateLimits
  context = next.context
}

// The figures the session already has: after a reload this module starts with
// none, and the measurement that brought them may have come before it.
async function fetchFigures($: EngineInterface) {
  try {
    keep(await $.session.usage())
  } catch {
    // None yet: the next measurement brings them.
  }
}

// ---- The prompt cache's line: drawn from what cache-mere shares -------------

// cache-mere keeps the cache warm and shares its state; meter-maid draws it.
// With cache-mere turned off nothing is shared, and no cache line is drawn.
const CACHE_VIEW = { plugin: 'cache-mere', key: 'view' } as const
// A press on the pill: counted here, heard by cache-mere, which switches
// keeping warm. No command runs, so nothing shows in the chat.
const KEEP_PRESS = { plugin: 'meter-maid', key: 'keepWarmPress' } as const
// Whether cache-mere shared anything at the last drawing.
let hasCacheMere = false

// The countdown moves each second.
let secondTick: Timer | undefined
// The Keep warm pill: its press area's key, and whether the pointer is on it.
const KEEP = 'keepwarm'
// The pill says what a click does: start keeping warm, or stop.
const KEEP_LABEL = 'Keep warm'
const STOP_LABEL = 'Stop keeping warm'
let isOverKeep = false
// Cells kept free between the gauge's end and the time (the terminal).
const GAUGE_GAP = 1
// Cells the time takes at the right: "54:53" or "cold", and its margin.
const TIME_COLUMNS = 7

function redraw($: EngineInterface) {
  $.ui.invalidate('ui.render')
}

// Keep warm lives in cache-mere: a press is counted, and cache-mere, hearing
// the count change, switches it.
async function switchKeepWarm($: EngineInterface) {
  if (!hasCacheMere) {
    $.ui.toast('cache-mere is off: turn it on in /mods')
    return
  }
  try {
    const { value = 0 } = await $.state.get(KEEP_PRESS)
    await $.state.set(KEEP_PRESS, value + 1)
  } catch {
    $.ui.toast('Could not switch Keep warm')
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await fetchFigures($)
    secondTick?.cancel()
    secondTick = $.clock.every(1000, () => redraw($))
    redraw($)
    return started
  })

  on('session.measure', ($, e, next) => {
    keep(e)
    redraw($)
    return next(e)
  })

  // The Keep warm pill: a press switches it, the pointer lights it.
  on('ui.message', ($, e, next) => {
    if (e.element !== KEEP) return next(e)
    if (e.data === 'press') {
      isOverKeep = false
      void switchKeepWarm($)
    }
    if (e.data === 'enter' || e.data === 'leave') {
      const over = e.data === 'enter'
      if (over !== isOverKeep) {
        isOverKeep = over
        redraw($)
      }
    }
    return next(e)
  })

  // The band above the prompt: the usage line laid over the pills' row at its
  // right, and the cache line in the dark space above the pills. Laid over,
  // they take no row of their own.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    const stacked = await next(e)
    if (e.props.hasSurvey || e.props.rows.length === 0) return stacked
    const { Box, Text } = $.ui.resolve(e)
    if (rateLimits.length === 0 && context === null) await fetchFigures($)

    // One meter, as runs of words: its name, the lit blocks one each (their
    // colors differ), the unlit ones together, then its figures.
    const meter = (name: string, blocks: number, figures: string): Segment[] => [
      { text: `${name} `, color: CLAUDE_COLOR, isBold: true },
      ...BLOCK_COLORS.slice(0, blocks).map(color => ({ text: LIT, color })),
      { text: UNLIT.repeat(BLOCKS - blocks), color: UNLIT_COLOR },
      ...(figures === '' ? [] : [{ text: ` ${figures}`, color: GRAY }]),
    ]
    const blocksOf = (percent: number | undefined) => (percent === undefined ? 0 : lit(percent))

    const meters = WINDOWS.map(({ kind, name }) => {
      const limit = rateLimits.find(one => one.kind === kind)
      if (limit === undefined) return meter(name, 0, '')
      // The Plan (the 5-hour window) also says at what time it resets.
      const reset =
        kind === 'five_hour' && limit.resetsAt !== undefined ? ` ${clockText(limit.resetsAt)}` : ''
      return meter(name, blocksOf(limit.percentUsed), percentText(limit.percentUsed) + reset)
    })

    // The conversation: how full the context window is.
    const percent = context?.percent
    const tokens = context?.tokens
    const figures =
      percent === undefined || tokens === undefined || context === null
        ? ''
        : `${percentText(percent)} ${tokensText(tokens)}/${tokensText(context.window)}`
    meters.push(meter('Ctx', blocksOf(percent), figures))

    // The separator as the recommendation's.
    const segments = meters.flatMap((parts, index) =>
      index === 0 ? parts : [{ text: ' · ', color: DIM_COLOR, isDim: true }, ...parts],
    )
    // Desktop: a picture, placed to the pixel. Elsewhere: the same runs as text.
    const usage =
      e.surface === 'desktop' ? (
        (() => {
          const { Svg } = $.ui.resolve(e)
          return <Svg {...lineSvg(segments)} />
        })()
      ) : (
        <Text>
          {segments.map(segment =>
            segment.isDim ? (
              <Text dimColor>{segment.text}</Text>
            ) : (
              <Text color={segment.color} bold={segment.isBold === true}>
                {segment.text}
              </Text>
            ),
          )}
        </Text>
      )
    const usageLine = (
      // As the Enhance row places its pill and its text: a small top padding.
      <Box position="absolute" top={0} right={0} paddingTop="md">
        {usage}
      </Box>
    )

    // What cache-mere shares; none with it turned off, and then no cache line.
    let view
    try {
      view = (await $.state.get(CACHE_VIEW)).value
    } catch {
      view = undefined
    }
    hasCacheMere = view !== undefined
    if (view === undefined) {
      return (
        <Box>
          {stacked}
          {usageLine}
        </Box>
      )
    }

    // The cache, as a fuel gauge: the countdown (minutes:seconds) to the moment
    // Claude stops reading it and has to read the whole conversation again,
    // then the bar, full to the red when fresh, emptying from the right.
    const now = await $.clock.now()
    const { lastWarm, isCold, keepWarm, ttl } = view
    const isGone = lastWarm !== null && (isCold || now - lastWarm >= ttl)
    const left = lastWarm === null ? 0 : ttl - (now - lastWarm)
    const time = lastWarm === null ? '' : isGone ? 'cold' : countdownText(left)

    // Keep warm: a pill as pillnocchio's, filled while on, at the right end.
    // The app's own button where nothing drawn is taken (the terminal).
    let keepPill
    const keepLabel = keepWarm ? STOP_LABEL : KEEP_LABEL
    let keepColumns = STOP_LABEL.length + 6
    if (e.surface === 'desktop') {
      const { Client, Svg } = $.ui.resolve(e)
      // One width for both labels, the longer one's: it does not jump.
      const shape = pill(keepLabel, keepWarm, widthOf(STOP_LABEL), isOverKeep)
      const columns = columnsOf(shape.width)
      keepColumns = columns
      keepPill = (
        <Box>
          <Svg {...shape} />
          <Box position="absolute" top={0} left={0}>
            <Client key={KEEP} module="./press.tsx" width={columns} height={1} props={{ columns }} />
          </Box>
        </Box>
      )
    } else {
      const { Button } = $.ui.resolve(e)
      keepPill = <Button key={KEEP} label={keepLabel} hotkey="k" onPress={() => void switchKeepWarm($)} />
    }

    // One row, edge to edge above the pills: "Cache ·", the gauge in the room
    // left, the time, and the pill right after it. The gauge's colors run blue
    // to red along it, and it empties from the right as the cache cools.
    const name = (
      <Text>
        <Text color={CLAUDE_COLOR} bold>
          Cache
        </Text>
        <Text dimColor> ·</Text>
      </Text>
    )
    let gauge
    if (e.surface === 'desktop') {
      // A picture with no width of its own: the app stretches it across the
      // room the row leaves it, so it always ends at the time, whatever the
      // window's width and however wide the app draws a block.
      const { Svg } = $.ui.resolve(e)
      const colors = Array.from({ length: GAUGE_BLOCKS }, (_, i) =>
        CACHE_COLORS[Math.min(CACHE_COLORS.length - 1, Math.floor((i * CACHE_COLORS.length) / GAUGE_BLOCKS))]!,
      )
      const litBlocks = lastWarm === null || isGone ? 0 : cacheLit(left, ttl, GAUGE_BLOCKS)
      gauge = <Svg {...gaugeSvg(colors, litBlocks, UNLIT_COLOR)} />
    } else {
      // The terminal draws a block in one cell: as many as the room holds.
      const room = e.props.bodyColumns - 'Cache · '.length - TIME_COLUMNS - keepColumns - GAUGE_GAP
      const total = Math.max(BLOCKS, room)
      const litBlocks = lastWarm === null || isGone ? 0 : cacheLit(left, ttl, total)
      gauge = (
        <Text>
          {gaugeRuns(litBlocks, total).map(run => (
            <Text color={run.color}>{LIT.repeat(run.count)}</Text>
          ))}
          <Text color={UNLIT_COLOR}>{UNLIT.repeat(total - litBlocks)}</Text>
        </Text>
      )
    }

    return (
      <Box>
        {stacked}
        {usageLine}
        {/* Above the pills, where pillnocchio's dark ground already reaches,
            from the pills' left edge to the right end. */}
        <Box
          position="absolute"
          top={-1}
          left={-1}
          right={0}
          paddingLeft="xs"
          paddingTop="md"
          flexDirection="row"
          alignItems="center"
          gap={1}
        >
          <Box flexShrink={0}>{name}</Box>
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            {gauge}
          </Box>
          {time === '' ? null : (
            <Box flexShrink={0}>
              <Text color={GRAY}>{time}</Text>
            </Box>
          )}
          <Box flexShrink={0}>{keepPill}</Box>
        </Box>
      </Box>
    )
  })
}
