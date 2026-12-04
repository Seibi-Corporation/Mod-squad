/**
 * What meter-maid keeps in `$.state`: a count of presses on its Keep warm pill.
 * cache-mere hooks its `state.set` and switches keeping warm, so a press goes
 * there with no command, and nothing shows in the chat.
 */
export type MeterMaidKeepWarmPress = number

declare module 'claude-code' {
  interface PluginState {
    'meter-maid': { keepWarmPress: MeterMaidKeepWarmPress }
  }
}
