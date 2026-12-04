import type { ClientSurface } from 'claude-code'

type Props = { columns: number }

// An invisible press area over a drawn pill: the app's own button always has
// a fill. A press and the pointer's coming and going go to the hooks module.
export default function Press(props: Props, surface: ClientSurface) {
  const { Box, Text } = surface.elements

  surface.onPointer(event => {
    if (event.type === 'down' && event.button === 'left') surface.post('press')
    if (event.type === 'enter' || event.type === 'leave') surface.post(event.type)
  })

  return (
    <Box width={props.columns} height={1}>
      <Text>{' '.repeat(props.columns)}</Text>
    </Box>
  )
}
