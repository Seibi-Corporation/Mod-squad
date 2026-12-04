# meter-maid

![meter-maid](../../docs/meter-maid.svg)

A usage line at the top right of the message box:

- **Plan**: your 5-hour window, with the local time it resets.
- **Wk**: your weekly limit.
- **Ctx**: how full the conversation's context is, e.g. `580k/1M`.

Meters go green to red. Numbers update with each answer from Claude.

With **cache-mere** installed, it also draws the cache row above the pills:
`Cache ·`, a blue-to-red gauge that stretches to the window's width, the time
left (`MM:SS` or `cold`) and the **Keep warm** pill. Without cache-mere, that row
is not drawn. In the terminal, `k` toggles Keep warm.

Tests: `claude plugin test plugins/meter-maid`
