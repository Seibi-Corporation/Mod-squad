// The size of meter-maid's Keep warm pill.
const HEIGHT = 15
const FONT = 9.5
// The pill is drawn this many pixels down inside its picture: a margin step
// moves too far, a picture's own pixels move exactly.
const DROP = 1
// Pixels of room drawn at each pill's right, inside its picture: the space
// between two pills (a cell between them was too wide).
const GUTTER = 4

// The Enhance pill is 51 px wide over 7 cells.
const CELL_PX = 51 / 7

/** The cells a pill covers, for the press area laid over it. */
export const columnsOf = (width: number) => Math.ceil(width / CELL_PX)

// A label must not break the SVG.
const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The width a label needs: its text and the pill's ends. */
export const widthOf = (label: string) => Math.ceil(label.length * FONT * 0.5) + 14

/**
 * An outlined pill, or a filled one; the corner radius is half the height.
 * `width` fixes its size whatever the label, so a pill that changes its label
 * keeps one size; left out, it fits the label.
 */
export function pill(label: string, isFilled = false, width = widthOf(label), isLit = false) {
  // `isLit`: an outlined pill under the pointer, brighter but not filled.
  const fill = isFilled ? '#e5e5e5' : 'none'
  const stroke = isFilled ? '#e5e5e5' : isLit ? '#a8a8a8' : '#6b6b6b'
  const ink = isFilled ? '#191919' : isLit ? '#e5e5e5' : '#a8a8a8'
  const tall = HEIGHT + DROP
  const wide = width + GUTTER
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${tall}" viewBox="0 0 ${wide} ${tall}">` +
    `<rect x="0.5" y="${0.5 + DROP}" width="${width - 1}" height="${HEIGHT - 1}" rx="${(HEIGHT - 1) / 2}" fill="${fill}" stroke="${stroke}"/>` +
    `<text x="${width / 2}" y="${DROP + HEIGHT / 2 + FONT * 0.35}" text-anchor="middle" font-family="system-ui, 'Segoe UI', sans-serif" font-size="${FONT}" fill="${ink}">${escape(label)}</text>` +
    `</svg>`
  return { source, width: wide, height: tall, alt: label }
}
