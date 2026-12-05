/** Server only. Translates through the Claude API with ANTHROPIC_API_KEY, billed per token. */
import Anthropic from "@anthropic-ai/sdk";
import { BackendError, EFFORT, MODEL, type TranslateCall } from "./backend";
import { SYSTEM_PROMPT, TRANSLATION_SCHEMA } from "./prompt";

/** Models that take `fallbacks: "default"`: if one declines a request, the API retries it on another model. */
const HAS_FALLBACKS = /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/;

export async function translateWithApi(call: TranslateCall): Promise<unknown> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new BackendError(500, "ANTHROPIC_API_KEY is not set. Add it to .env.local and restart the dev server, or set HONYAKU_BACKEND=cli.");
  }

  // Earlier exchanges give context for follow-ups like "make it more casual".
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const t of call.history) {
    messages.push({ role: "user", content: t.source });
    messages.push({ role: "assistant", content: t.translation });
  }
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (call.image) {
    content.push({ type: "image", source: { type: "base64", media_type: call.image.mediaType, data: call.image.data } });
  }
  content.push({ type: "text", text: call.prompt });
  messages.push({ role: "user", content });

  try {
    const client = new Anthropic();
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      output_config: {
        format: { type: "json_schema", schema: TRANSLATION_SCHEMA },
        ...(EFFORT ? { effort: EFFORT } : {}),
      },
      ...(HAS_FALLBACKS.test(MODEL) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      messages,
    });

    if (msg.stop_reason === "refusal") throw new BackendError(422, "Claude declined to translate this.");
    if (msg.stop_reason === "max_tokens") throw new BackendError(502, "The translation was cut off. Try a shorter text.");
    const block = msg.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") throw new BackendError(502, "No translation came back. Try again.");
    try {
      return JSON.parse(block.text) as unknown;
    } catch {
      throw new BackendError(502, "The translation came back malformed. Try again.");
    }
  } catch (err) {
    if (err instanceof BackendError) throw err;
    if (err instanceof Anthropic.AuthenticationError) throw new BackendError(401, "The API key was rejected. Check ANTHROPIC_API_KEY.");
    if (err instanceof Anthropic.RateLimitError) throw new BackendError(429, "Rate limited. Wait a moment and try again.");
    if (err instanceof Anthropic.APIError) {
      const status = err.status ?? 502;
      throw new BackendError(status >= 400 && status < 600 ? status : 502, err.message);
    }
    throw err;
  }
}
