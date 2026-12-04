# opus-pocus

![opus-pocus](../../docs/opus-pocus.svg)

While you type, Haiku reads your draft and the last few messages, then suggests a
model and an effort level in the message box footer: `✺ Opus · ▰▰▰▱▱`.

- Waits for a one-second pause, so a burst of keys costs one call.
- A light runs along the bars while Haiku thinks.
- Effort bars go green to red: low, medium, high, xhigh, max.
- Only suggests; it never switches the model.
- Slash commands and drafts under 4 characters are skipped.

Tests: `claude plugin test plugins/opus-pocus`
