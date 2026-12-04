import type { ClientSurface } from 'claude-code'

type Props = { columns: number }

// An invisible press area over the drawn pill: the app's own button always
// has a fill.
export default function Press(props: Props, surface: ClientSurface) {
  const { Box, Text } = surface.elements

  surface.onPointer(event => {
    if (event.type === 'down' && event.button === 'left') surface.post('press')
    if (event.type === 'enter' || event.type === 'leave') surface.post(event.type)
  })

  // A click gives this area the keyboard, away from the prompt box: Enter here
  // asks the hooks module to send the draft, as Enter in the box would.
  surface.onKey(event => {
    if (event.key === 'return' && !event.shift) surface.post('submit')
  })

  return (
    <Box width={props.columns} height={1}>
      <Text>{' '.repeat(props.columns)}</Text>
    </Box>
  )
}
