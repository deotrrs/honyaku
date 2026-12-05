/**
 * Server only. Translates through OpenRouter (https://openrouter.ai) with OPENROUTER_API_KEY, billed per token
 * from your OpenRouter credits. Works with any model whose provider supports structured outputs.
 */
import { BackendError, EFFORT, type TranslateCall } from "./backend";
import { SYSTEM_PROMPT, TRANSLATION_SCHEMA } from "./prompt";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const TIMEOUT_MS = 120_000;
/** OpenRouter reserves credit for the whole cap, so keep it near what a translation needs (thinking included). */
const MAX_TOKENS = 8192;

/** OPENROUTER_MODEL: an OpenRouter model slug. Pick one with "structured outputs" (and image input for photos). */
export const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL?.trim() || "anthropic/claude-sonnet-5.5";

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
type Message = { role: "system" | "user" | "assistant"; content: string | Part[] };

interface OpenRouterError {
  code?: number | string;
  message?: string;
  metadata?: { error_type?: string };
}

interface CompletionBody {
  error?: OpenRouterError;
  choices?: { finish_reason?: string | null; error?: OpenRouterError; message?: { content?: string | null } }[];
}

function failure(status: number, err: OpenRouterError | undefined): BackendError {
  const type = err?.metadata?.error_type;
  if (status === 401) return new BackendError(401, "OpenRouter rejected the key. Check OPENROUTER_API_KEY.");
  if (status === 402 || type === "payment_required") return new BackendError(402, "Not enough OpenRouter credits. Add credits and try again.");
  if (status === 429 || type === "rate_limit_exceeded") return new BackendError(429, "Rate limited. Wait a moment and try again.");
  if (status === 503) {
    return new BackendError(503, `No OpenRouter provider can serve ${OPENROUTER_MODEL} with structured outputs right now. Try again, or pick another OPENROUTER_MODEL.`);
  }
  const why = err?.message?.trim() || "OpenRouter could not finish the translation.";
  return new BackendError(status >= 400 && status < 600 ? status : 502, `OpenRouter: ${why}`);
}

export async function translateWithOpenRouter(call: TranslateCall): Promise<unknown> {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new BackendError(500, "OPENROUTER_API_KEY is not set. Add it to .env.local and restart the dev server, or set HONYAKU_BACKEND=cli.");
  }

  // Earlier exchanges give context for follow-ups like "make it more casual".
  const messages: Message[] = [{ role: "system", content: SYSTEM_PROMPT }];
  for (const t of call.history) {
    messages.push({ role: "user", content: t.source });
    messages.push({ role: "assistant", content: t.translation });
  }
  const content: Part[] = [];
  if (call.image) {
    content.push({ type: "image_url", image_url: { url: `data:${call.image.mediaType};base64,${call.image.data}` } });
  }
  content.push({ type: "text", text: call.prompt });
  messages.push({ role: "user", content });

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages,
        max_tokens: MAX_TOKENS,
        response_format: {
          type: "json_schema",
          json_schema: { name: "translation", strict: true, schema: TRANSLATION_SCHEMA },
        },
        // Only route to providers that honour response_format, so the answer is always the JSON we expect.
        provider: { require_parameters: true },
        ...(EFFORT ? { reasoning: { effort: EFFORT } } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") throw new BackendError(504, "OpenRouter took too long. Try again.");
    throw new BackendError(502, "Couldn't reach OpenRouter.");
  }

  let body: CompletionBody;
  try {
    body = (await res.json()) as CompletionBody;
  } catch {
    throw new BackendError(502, `OpenRouter sent an unreadable response (HTTP ${res.status}).`);
  }

  // Errors come back as an HTTP status, or inside a 200 when generation fails.
  const choice = body.choices?.[0];
  const err = body.error ?? choice?.error;
  if (!res.ok || err) throw failure(res.ok ? 502 : res.status, err);
  if (!choice) throw new BackendError(502, "No translation came back. Try again.");
  if (choice.finish_reason === "content_filter") throw new BackendError(422, "The model declined to translate this.");
  if (choice.finish_reason === "length") throw new BackendError(502, "The translation was cut off. Try a shorter text or a lower HONYAKU_EFFORT.");

  // Some models wrap JSON in a code fence even in structured-output mode.
  const text = (choice.message?.content ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BackendError(502, "The translation came back malformed. Try again, or pick another OPENROUTER_MODEL.");
  }
}
