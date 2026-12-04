/** The two ways of answering the person can pick; one is always on. */
export const STYLES = ['concise', 'explanatory'] as const
export type Style = (typeof STYLES)[number]

export const DEFAULT_STYLE: Style = 'explanatory'

/** The key the last pick is kept under, across sessions. */
export const STYLE_KEY = 'style'

export const LABELS: Record<Style, string> = {
  concise: 'Concise',
  explanatory: 'Explanatory',
}

/** A stored value read back: one of the styles, or the default. */
export const styleOf = (value: unknown): Style =>
  STYLES.includes(value as Style) ? (value as Style) : DEFAULT_STYLE

/**
 * What the model reads beside each message the person sends, never shown:
 * the style the pill holds, so every answer follows it.
 */
export const INSTRUCTIONS: Record<Style, string> = {
  concise:
    'Answer style chosen by the person (the Concise pill): be concise. Keep the reply short and direct: give the answer or the result first, in as few words as it takes. Leave out background, long explanations, recaps and options nobody asked for, unless the person asks. This sets how the reply reads, not how much work is done: still do the whole task.',
  explanatory:
    'Answer style chosen by the person (the Explanatory pill): be explanatory. Explain the reasoning and the why behind what you do or recommend, in plain words. Define terms that may be unfamiliar, walk through steps in order, and give a short example where it helps, so the reply is easy to follow. Stay focused: explain what matters for the request, without filler.',
}
