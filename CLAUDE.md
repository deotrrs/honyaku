# Honyaku 翻訳

Next.js chat app that translates between Japanese and English with Claude, through the Claude Code CLI (default), the Claude API or OpenRouter.
It takes text or an image (signs, menus, screenshots) and, for English → Japanese, also returns the kana reading and Hepburn romaji.
Local tool: the dev and start scripts bind to `127.0.0.1:3000`.

## Commands

Config comes from `.env.local` (copy `.env.example`). Never commit it.

- `nvm use`: Node 24, from `.nvmrc`
- `npm install`
- `npm run dev`: http://localhost:3000
- `npm run typecheck`: run after every change
- `npm run build`: run before calling a change done

## Stack

- Next.js 16 App Router, React 19, TypeScript (strict)
- `HONYAKU_BACKEND`: `cli` (default) spawns `claude -p` on your Claude Code login; `api` uses `@anthropic-ai/sdk` with `ANTHROPIC_API_KEY`; `openrouter` uses `fetch` with `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` (an OpenRouter slug, default `anthropic/claude-sonnet-5.5`).
- cli/api model from `HONYAKU_MODEL`, default `claude-sonnet-5-5`. Optional `HONYAKU_EFFORT`. `CLAUDE_BIN` if `claude` isn't on PATH.
- `HONYAKU_DEV_ORIGINS` (comma-separated, wildcards ok) feeds `allowedDevOrigins` in `next.config.ts`. Next 16's dev server blocks its HMR socket for any other host, so through a tunnel the page renders but never hydrates.
- Plain CSS in `app/globals.css`, tokens as CSS variables on `:root` with a dark-mode override. No Tailwind or UI library.
- No database. Chat lives in React state and is saved to `localStorage` (`honyaku-chat`, finished turns only, last 60, images dropped). Per browser, not per user: there are no accounts. "Clear saved chat" (with a confirm) deletes it.

## Layout

```
app/page.tsx                 client chat UI (direction toggle, image attach/paste/drop, result cards)
app/api/translate/route.ts   POST: validates input, picks the backend, normalizes the result
lib/backend.ts               HONYAKU_* env settings, TranslateCall, BackendError
lib/claude-cli.ts            cli backend: claude -p with stream-json in/out and --json-schema
lib/claude-api.ts            api backend: Messages API with output_config.format (structured output)
lib/openrouter.ts            openrouter backend: chat completions with response_format json_schema
lib/prompt.ts                system prompt and TRANSLATION_SCHEMA (shared by both backends)
lib/image.ts                 browser-side image downscale to base64
lib/types.ts                 types and limits shared by the route and the UI (no Node imports)
.claude/agents/translator.md Claude Code subagent with the same rules
```

## Conventions

- Every backend returns JSON matching `TRANSLATION_SCHEMA`, not free text. Don't use forced `tool_choice`: Sonnet 5.5 and Opus 5.5 reject it.
- The cli backend must stay trimmed: `--system-prompt`, `--tools ""`, `--strict-mcp-config`, `--disable-slash-commands`, `--setting-sources ""`, an empty temp cwd. A plain `claude -p` sends ~40k tokens of Claude Code context per request; trimmed it is ~1.2k.
- The cli backend removes `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN` from the child env, or Claude Code would bill the API instead of the login.
- The openrouter backend sends `provider: { require_parameters: true }`, so it is only routed to providers that honour `response_format`.
- History: the api and openrouter backends send it as messages; the cli backend sends it as text in the one user message.
- `kana` and `romaji` are only returned for `en-ja`.
- Previous turns go back as context (last 8) so follow-ups like "more casual" work.
- Keep `lib/prompt.ts` and `.claude/agents/translator.md` in step when the translation rules change.
- UI copy is short and plain.
