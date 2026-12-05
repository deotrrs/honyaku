# Honyaku 翻訳

Japanese ⇄ English chat translator. Type, paste or drop an image; English → Japanese results include kana and romaji.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Honyaku translating three phrases between English and Japanese, with kana, romaji and usage notes" width="720">
</picture>

```bash
cp .env.example .env.local   # default: Claude Code login (run `claude` once); or HONYAKU_BACKEND=api + ANTHROPIC_API_KEY
nvm use                      # Node 24, from .nvmrc
npm install
npm run dev                  # http://localhost:3000
```
