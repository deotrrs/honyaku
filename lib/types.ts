/** Types shared by the API route and the client. Keep this file free of Node imports. */

export type Direction = "ja-en" | "en-ja";
export type DirectionChoice = "auto" | Direction;

export interface ImageInput {
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  /** base64, without the data: prefix */
  data: string;
}

export interface Suggestion {
  label: string;
  japanese: string;
  /** Hiragana reading of `japanese` (katakana kept for loanwords). Missing on replies saved before it existed. */
  kana?: string;
  /** Hepburn romaji of `japanese`. */
  romaji?: string;
  english: string;
}

export interface Translation {
  direction: Direction;
  /** The text that was translated. Transcribed from the image when there is one. */
  source: string;
  translation: string;
  /** en-ja only: full reading of the Japanese translation in hiragana (katakana kept for loanwords). */
  kana?: string;
  /** en-ja only: Hepburn romaji of the Japanese translation. */
  romaji?: string;
  /** Optional short note on nuance, politeness level or ambiguity. */
  note?: string;
  /** Reply suggestions. When present, `translation` is empty. */
  suggestions?: Suggestion[];
}

/** A finished exchange, sent back as context for follow-ups. */
export interface HistoryTurn {
  source: string;
  translation: string;
}

export interface TranslateRequest {
  direction: DirectionChoice;
  text: string;
  image?: ImageInput;
  history?: HistoryTurn[];
}

export type TranslateResponse = { ok: true; result: Translation } | { ok: false; error: string };

export const MAX_TEXT = 4000;
export const MAX_IMAGE_BASE64 = 6_000_000; // ~4.5 MB decoded; the client downsizes before sending
export const MAX_HISTORY = 8;
