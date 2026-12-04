/**
 * The usage line drawn as a picture (SVG) on desktop, so it can be placed to
 * the pixel, as pillnocchio's pills are; the terminal keeps it as text.
 */

/** One run of the line: its words, their color, and whether they are bold. */
export type Segment = { text: string; color: string; isBold?: boolean; isDim?: boolean }

const FONT = 13
const HEIGHT = 19
// Where the letters stand: their middle level with the middle of pillnocchio's
// pills (15 px tall, 1 px down). Its letters are bigger than the pills', so on
// a shared baseline it looked higher.
const BASELINE = 13.1

/**
 * Pixels the line is drawn lower inside its picture: the knob for moving it a
 * pixel at a time (negative moves it up).
 */
export const LINE_DROP = 3

// A generous guess at each character's width: the picture is wider than the
// words, and they are drawn from its right edge, so a guess too wide only
// leaves room at the left, never cuts the words.
const BLOCK_PX = FONT * 0.95
const CHAR_PX = FONT * 0.62

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const widthOfText = (text: string) =>
  [...text].reduce((sum, char) => sum + (char === '▰' || char === '▱' ? BLOCK_PX : CHAR_PX), 0)

/** Blocks in the drawn cache gauge: the picture stretches them to the room. */
export const GAUGE_BLOCKS = 60
const BLOCK_UNIT = 10
const BLOCK_FILL = 7
// The gauge's height on screen, in pixels: the height of the line's letters.
export const GAUGE_HEIGHT = 11

/**
 * The cache gauge as a picture with no width of its own: the app stretches it
 * across the room it is given, so it always ends where the room does, whatever
 * the window's width. `lit` of its `GAUGE_BLOCKS` blocks shine, in `colors`
 * along it (one per block), the rest in `unlit`. `alt` is the gauge as blocks.
 */
export function gaugeSvg(colors: readonly string[], lit: number, unlit: string) {
  const width = GAUGE_BLOCKS * BLOCK_UNIT
  const blocks = Array.from({ length: GAUGE_BLOCKS }, (_, i) => {
    const color = i < lit ? colors[i] : unlit
    const shape = i < lit ? '' : ` fill-opacity="0" stroke="${unlit}" stroke-width="1.2"`
    return `<rect x="${i * BLOCK_UNIT + 0.6}" y="0.6" width="${BLOCK_FILL}" height="8.8" rx="1.5" fill="${color}"${shape}/>`
  }).join('')
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="10" viewBox="0 0 ${width} 10" preserveAspectRatio="none">` +
    blocks +
    `</svg>`
  const alt = '▰'.repeat(lit) + '▱'.repeat(GAUGE_BLOCKS - lit)
  return { source, height: GAUGE_HEIGHT, alt }
}

/** The line's picture, its words right-aligned in it. `alt` is its plain text. */
export function lineSvg(segments: readonly Segment[], drop = LINE_DROP) {
  const alt = segments.map(segment => segment.text).join('')
  const width = Math.ceil(widthOfText(alt)) + 6
  const height = HEIGHT + Math.max(0, drop)
  const spans = segments
    .map(segment => {
      const weight = segment.isBold ? ' font-weight="600"' : ''
      return `<tspan fill="${segment.color}"${weight}>${escape(segment.text)}</tspan>`
    })
    .join('')
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<text x="${width - 1}" y="${BASELINE + drop}" text-anchor="end" xml:space="preserve" ` +
    `font-family="system-ui, 'Segoe UI', sans-serif" font-size="${FONT}">${spans}</text>` +
    `</svg>`
  return { source, width, height, alt }
}
