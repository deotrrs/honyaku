# Honyaku 翻訳

Japanese ⇄ English chat translator. Type, paste or drop an image; English → Japanese results include kana and romaji.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Honyaku translating three phrases between English and Japanese, with kana, romaji and usage notes" width="720">
</picture>

## Run it

```bash
cp .env.example .env.local   # then pick a backend below
nvm use                      # Node 24, from .nvmrc
npm install
npm run dev                  # http://localhost:3000
```

Restart `npm run dev` after changing `.env.local`.

### On your phone

`npm run dev` listens on this computer only. To try it on a phone, run a tunnel such as `ngrok http 3000` and add its host to `.env.local`, then restart `npm run dev`:

```bash
HONYAKU_DEV_ORIGINS=*.ngrok-free.app
```

Without it the page loads on the phone but no button works: Next.js blocks its dev scripts for any host but localhost. Anyone with the tunnel URL can use your translations, so stop the tunnel when you're done.

## Backends

`HONYAKU_BACKEND` picks how Honyaku reaches the model.

| Backend | What you need | Billing |
|---|---|---|
| `cli` (default) | [Claude Code](https://claude.com/claude-code) installed and logged in: run `claude` once | Your Claude plan (Pro/Max): counts toward its usage limits, nothing per token |
| `api` | `ANTHROPIC_API_KEY` from [console.anthropic.com](https://console.anthropic.com) | Per token, Anthropic API |
| `openrouter` | `OPENROUTER_API_KEY` from [openrouter.ai](https://openrouter.ai/settings/keys) | Per token, from your OpenRouter credits |

A short translation sends about 1.2k input tokens on every backend (more with an image or a long chat). The `cli` backend runs `claude -p` without Claude Code's own system prompt, tools, MCP servers, skills or settings, which would otherwise add about 40k tokens to each request. It also leaves `ANTHROPIC_API_KEY` out of the CLI's environment, so it always uses your login.

## Settings

All optional except the key for the backend you pick. See [.env.example](.env.example).

| Variable | Used by | Default | |
|---|---|---|---|
| `HONYAKU_BACKEND` | all | `cli` | `cli`, `api` or `openrouter` |
| `HONYAKU_MODEL` | `cli`, `api` | `claude-sonnet-5-5` | A Claude model ID, or a Claude Code alias like `sonnet` (`cli` only) |
| `HONYAKU_EFFORT` | all | the model's default | `low`, `medium`, `high`, `xhigh` or `max`. Lower uses fewer tokens |
| `CLAUDE_BIN` | `cli` | `claude` | Full path to the CLI if it isn't on the server's `PATH` (`which claude`) |
| `ANTHROPIC_API_KEY` | `api` | | |
| `OPENROUTER_API_KEY` | `openrouter` | | |
| `OPENROUTER_MODEL` | `openrouter` | `anthropic/claude-sonnet-5.5` | An OpenRouter model slug |
| `HONYAKU_DEV_ORIGINS` | `npm run dev` | | Extra hosts allowed to open the dev server, comma-separated, e.g. `*.ngrok-free.app` |

### Choosing an OpenRouter model

The model needs structured outputs, and image input if you translate photos.
[OpenRouter's model list](https://openrouter.ai/models?supported_parameters=structured_outputs) filters for structured outputs. Some that have both:

| `OPENROUTER_MODEL` | Input / output, per 1M tokens |
|---|---|
| `anthropic/claude-sonnet-5.5` | $2 / $10 |
| `anthropic/claude-haiku-5.5` | $0.10 / $0.50 |
| `google/gemini-3.5-flash-lite` | $0.30 / $2.50 |
| `google/gemini-3.1-flash-lite` | $0.25 / $1.50 |

Prices are OpenRouter's list prices on 2026-12-05 and change over time. If a model can't follow the JSON format, Honyaku shows an error naming it; pick another.

## Using it

- **Direction:** Auto detects the language, or force 日 → EN / EN → 日.
- **Images:** attach, paste or drop a photo of a sign, menu or screenshot. Honyaku reads the text in it and translates that.
- **Follow-ups:** the last 8 exchanges go along as context, so "more casual" or "is this polite?" work. **Clear saved chat** clears them.
- **Saved chat:** the chat is saved in your browser's local storage (last 60 translations, without images), so it's still there after a reload. There are no accounts and nothing is stored on the server: it doesn't sync to other devices or browsers, and clearing site data or using a private window loses it. **Clear saved chat** deletes it.
- **Reply suggestions:** ask "Suggest a reply?" after a message to get 2–3 Japanese replies with kana, romaji and English translations.
