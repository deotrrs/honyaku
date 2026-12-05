# Honyaku 翻訳

Next.js chat app that translates between Japanese and English with the Claude API.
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
- `@anthropic-ai/sdk` for the API call. Model from `HONYAKU_MODEL`, default `claude-sonnet-5-5`.
- Plain CSS in `app/globals.css`, tokens as CSS variables on `:root` with a dark-mode override. No Tailwind or UI library.
- No database. Chat lives in React state only.

## Layout

```
app/page.tsx                 client chat UI (direction toggle, image attach/paste/drop, result cards)
app/api/translate/route.ts   POST: validates input, calls Claude with a forced tool for structured output
lib/prompt.ts                system prompt and the record_translation tool schema
lib/image.ts                 browser-side image downscale to base64
lib/types.ts                 types and limits shared by the route and the UI (no Node imports)
.claude/agents/translator.md Claude Code subagent with the same rules
```

## Conventions

- The route always forces `record_translation`, so results are structured JSON, not free text.
- `kana` and `romaji` are only returned for `en-ja`.
- Previous turns go back as context (last 8) so follow-ups like "more casual" work.
- Keep `lib/prompt.ts` and `.claude/agents/translator.md` in step when the translation rules change.
- UI copy is short and plain.
