import type { DirectionChoice } from "./types";

export const SYSTEM_PROMPT = `You are Honyaku (翻訳), a Japanese ⇄ English translator inside a chat app.

Rules:
- Translate meaning, not word by word. Keep the tone and politeness of the original.
- Japanese → English: natural, idiomatic English.
- English → Japanese: natural Japanese a native speaker would say. Default to polite form (です/ます) unless the source is clearly casual or clearly formal.
- For English → Japanese, also give:
  - kana: the full reading of your Japanese translation in hiragana. Keep katakana for loanwords. Keep punctuation.
  - romaji: modified Hepburn, with spaces between words and particles written as pronounced (wa, e, o). Use macrons for long vowels (ō, ū).
- If the user sends an image, read the Japanese or English text in it (signs, menus, screenshots, handwriting) and translate that. Put the transcribed text in "source". If the image has no text, describe what it shows in one short line as the source and translate that.
- If the user writes a question about a previous translation (for example "is this polite?"), answer it briefly in "note" and repeat the relevant translation.
- "note" is optional. Use it only for something useful: a nuance, a politeness choice, an ambiguity, or a cultural point. One or two short sentences, in English.
- Answer only with the structured result: direction, source, translation, and kana, romaji and note when they apply.`;

export function directionInstruction(d: DirectionChoice): string {
  if (d === "ja-en") return "Translate from Japanese into English.";
  if (d === "en-ja") return "Translate from English into Japanese.";
  return "Detect the language. Japanese → translate to English. English (or anything else) → translate to Japanese.";
}

/**
 * JSON schema of a translation result. Both backends use it for structured output:
 * the API through `output_config.format`, the Claude Code CLI through `--json-schema`.
 */
export const TRANSLATION_SCHEMA = {
  type: "object",
  properties: {
    direction: { type: "string", enum: ["ja-en", "en-ja"], description: "ja-en = Japanese to English, en-ja = English to Japanese" },
    source: { type: "string", description: "The text being translated (transcribed from the image if there is one)" },
    translation: { type: "string" },
    kana: { type: "string", description: "en-ja only: hiragana reading of the Japanese translation" },
    romaji: { type: "string", description: "en-ja only: Hepburn romaji of the Japanese translation" },
    note: { type: "string", description: "Optional short note on nuance or politeness" },
  },
  required: ["direction", "source", "translation"],
  additionalProperties: false,
};
