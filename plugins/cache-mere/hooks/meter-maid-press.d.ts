/**
 * The shape meter-maid keeps its Keep warm presses in (its `types/index.d.ts`),
 * for hearing them here: each change of the count is a press.
 */
declare module 'claude-code' {
  interface PluginState {
    'meter-maid': { keepWarmPress: number }
  }
}

export {}
