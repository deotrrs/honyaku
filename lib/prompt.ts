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
- If the user asks you to suggest a reply (for example "Suggest a reply?" or "How should I answer this?"), don't translate the request, whatever direction instruction came with it. Put 2–3 Japanese replies in "suggestions", differing in a useful way (brief, warmer, asking a question). Each has a short English "label", the "japanese" reply, its "kana" reading and "romaji" (same rules as above), and its "english" translation. Match the politeness the situation calls for, and don't invent facts, names or dates; use a placeholder like 〇〇. Set direction to "en-ja", "source" to the message being replied to, and "translation" to "". Set the top-level kana and romaji to null. If there is no message to reply to, ask for it in "note", set "translation" to that same question in Japanese, and set "suggestions" to null.
- If the user asks for ways to say something (for example "Suggest how to say hello" or "What can I say to thank my host?"), answer the same way: 2–3 Japanese options in "suggestions", with "source" set to what they want to say and "translation" to "".
- Follow-ups on suggested replies ("make the second one shorter") also answer with "suggestions".
- "note" is null unless there is something to say. Use it only for something useful: a nuance, a politeness choice, an ambiguity, or a cultural point. One or two short sentences, in English.
- Answer only with the structured result: direction, source, translation, and kana, romaji, note and suggestions. Set the ones that don't apply to null.`;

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
    kana: { anyOf: [{ type: "string" }, { type: "null" }], description: "en-ja only: hiragana reading of the Japanese translation, otherwise null" },
    romaji: { anyOf: [{ type: "string" }, { type: "null" }], description: "en-ja only: Hepburn romaji of the Japanese translation, otherwise null" },
    note: { anyOf: [{ type: "string" }, { type: "null" }], description: "Short note on nuance or politeness, or null" },
    suggestions: {
      anyOf: [
        {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "Short English label, e.g. Brief" },
              japanese: { type: "string", description: "The suggested reply in Japanese" },
              kana: { type: "string", description: "Hiragana reading of the reply" },
              romaji: { type: "string", description: "Hepburn romaji of the reply" },
              english: { type: "string", description: "English translation of the reply" },
            },
            required: ["label", "japanese", "kana", "romaji", "english"],
            additionalProperties: false,
          },
        },
        { type: "null" },
      ],
      description: "Only when asked to suggest a reply, otherwise null",
    },
  },
  // Every property is required and optional ones are nullable: OpenAI strict mode (via OpenRouter) needs this.
  required: ["direction", "source", "translation", "kana", "romaji", "note", "suggestions"],
  additionalProperties: false,
};
