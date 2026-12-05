/** Server only. Picks how Honyaku reaches the model: the Claude Code CLI, the Claude API or OpenRouter. */
import type { HistoryTurn, ImageInput } from "./types";

const BACKENDS = ["cli", "api", "openrouter"] as const;
export type Backend = (typeof BACKENDS)[number];

/**
 * HONYAKU_BACKEND: "cli" (default) uses your Claude Code login, "api" uses ANTHROPIC_API_KEY,
 * "openrouter" uses OPENROUTER_API_KEY and OPENROUTER_MODEL. Anything else means "cli".
 */
export const BACKEND: Backend = BACKENDS.find((b) => b === process.env.HONYAKU_BACKEND?.trim().toLowerCase()) ?? "cli";

/** HONYAKU_MODEL: for the cli and api backends, a model ID or a Claude Code alias (sonnet, opus, haiku). */
export const MODEL = process.env.HONYAKU_MODEL?.trim() || "claude-sonnet-5-5";

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

/** HONYAKU_EFFORT: optional. Unset means the model's default. */
export const EFFORT: Effort | undefined = EFFORTS.find((e) => e === process.env.HONYAKU_EFFORT?.trim().toLowerCase());

export interface TranslateCall {
  history: HistoryTurn[];
  /** The direction instruction followed by the user's text. */
  prompt: string;
  image?: ImageInput;
}

/** A failure with a message that is safe to show in the UI. */
export class BackendError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
