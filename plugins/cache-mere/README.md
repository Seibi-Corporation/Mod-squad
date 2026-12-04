# cache-mere

![cache-mere](../../docs/cache-mere.svg)

Keeps the prompt cache warm while you are away, so coming back does not
reprocess the whole conversation. Inspired by
[cache-tax](https://github.com/karanb192/cache-tax).

- The cache lives 1 hour on a plan, 5 minutes on an API key.
- With **Keep warm** on, it refreshes the cache at 50 minutes idle (4 on an API
  key) with a tool-less one-word request that reads the conversation from cache.
- Skips conversations under 20k tokens; stops 6 hours after your last message.
- If a refresh reads nothing from cache, the cache is marked `cold` until your
  next message.
- Writing into a cold cache on a conversation of 50k+ tokens shows a toast with
  the tokens it will process again.
- Off by default. `/keepwarm` toggles it; `/keepwarm on|off` sets it.

**meter-maid** draws its countdown and Keep warm pill; install both.

Tests: `claude plugin test plugins/cache-mere`
