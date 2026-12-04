# mod-squad

Pun-named mods for Claude Code: opus-pocus, pillnocchio, meter-maid, cache-mere,
and more to come. They sit above and below the message box: they suggest a
model, polish your prompt, show your usage and keep the prompt cache warm.

![All four mods together](docs/overview.svg)

| Mod | In one line |
|---|---|
| [**opus-pocus**](#opus-pocus) | Tells you which model and effort to use while you type. |
| [**pillnocchio**](#pillnocchio) | Pills to enhance your prompt and pick how Claude answers. |
| [**meter-maid**](#meter-maid) | Meters for your plan, your week and your context. |
| [**cache-mere**](#cache-mere) | The prompt cache's countdown and a button to keep it warm. |

---

## opus-pocus

![opus-pocus](docs/opus-pocus.svg)

Lives in the message box footer, left of the model picker.

- **While you type**, it waits for a one-second pause, then asks **Haiku** to read
  your draft (and the last few messages of the conversation).
- **While it thinks**, a light runs back and forth along the bars.
- **Then it suggests** a model (`Haiku`, `Sonnet`, `Opus`…) and an effort level
  on 5 bars from green to red: `low`, `medium`, `high`, `xhigh`, `max`.
- It only suggests: it **never switches** the model for you.
- Slash commands (`/…`) are skipped.

## pillnocchio

![pillnocchio](docs/pillnocchio.svg)

A row of pills right above the message box.

- **Enhance**: Sonnet rewrites your prompt more clearly, **in the language you
  wrote it in**. If it is already clear, it says so and leaves it alone.
- **Undo**: after enhancing, the pill turns into Undo and brings back your
  original text. Keep typing and it goes back to Enhance.
- **Concise / Explanatory**: pick how Claude answers (short and direct, or with
  more explanation). Only one is on (the filled one). Your choice is remembered
  across sessions; Explanatory is the default.
- On an empty box, Enhance does nothing.
- After clicking a pill, press `Esc` and then `Enter` to send.

## meter-maid

![meter-maid](docs/meter-maid.svg)

One line at the top right, level with the pills.

- **Plan**: how much of your 5-hour window you have used, and **the time it
  resets** (24-hour clock).
- **Wk**: how much of your weekly limit you have used.
- **Ctx**: how full the conversation is (`580k/1M` = 580 thousand of 1 million
  tokens).
- Each meter goes from green to red as it fills.
- The numbers update every time Claude answers.
- It also draws **cache-mere**'s cache row (see below).

## cache-mere

![cache-mere](docs/cache-mere.svg)

Claude keeps your conversation in a prompt cache that lasts **1 hour** (on a
plan) or **5 minutes** (on an API key). Once it goes cold, your next message
processes the whole conversation again, which costs much more of your usage.

- **The bar works like a fuel gauge**: right after you chat it is full up to the
  red, and it empties from the right as time goes by.
- **The time** next to the bar shows what is left (`MM:SS`), or `cold`.
- **Keep warm**: turn it on (it becomes *Stop keeping warm*) and, while you are
  away, it refreshes the cache shortly before it expires (at 50 minutes, or 4
  minutes on an API key) with a tiny one-word request.
- To save usage, it skips small conversations (under 20k tokens) and stops 6
  hours after your last message.
- Before you write into a cold cache on a long conversation, it tells you how
  many tokens will be processed again.
- **Off** by default. Also controlled with `/keepwarm on` and `/keepwarm off`.
- Needs **meter-maid** to be drawn.

---

## Install

In a Claude Code session, type each line (replace `YOUR-USER` with the GitHub
account that hosts this repository):

```
/plugin install opus-pocus --marketplace YOUR-USER/mod-squad
/plugin install pillnocchio --marketplace YOUR-USER/mod-squad
/plugin install meter-maid --marketplace YOUR-USER/mod-squad
/plugin install cache-mere --marketplace YOUR-USER/mod-squad
```

The first time it asks whether to add the marketplace: answer `y`. Then restart
Claude Code or type `/reload-plugins`.

From a regular terminal:

```
claude plugin install opus-pocus --marketplace YOUR-USER/mod-squad
```

(and the same for `pillnocchio`, `meter-maid` and `cache-mere`).

Install only the ones you want, but **meter-maid and cache-mere go together** for
the cache row.

## Good to know

- Built and tested in the Claude Code desktop app on Windows, in **dark mode**.
  In light mode some backgrounds will look off.
- **opus-pocus** (Haiku), **Enhance** (Sonnet) and **Keep warm** make small
  requests that count toward your usage.
- Claude Code's mod API is new and may change.
- Each folder in `plugins/` has its own tests: `claude plugin test plugins/<mod>`.
- cache-mere is inspired by [cache-tax](https://github.com/karanb192/cache-tax).
