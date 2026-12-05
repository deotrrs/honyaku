import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, TRANSLATION_TOOL, directionInstruction } from "@/lib/prompt";
import {
  MAX_HISTORY,
  MAX_IMAGE_BASE64,
  MAX_TEXT,
  type TranslateRequest,
  type TranslateResponse,
  type Translation,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.HONYAKU_MODEL || "claude-sonnet-5-5";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function reply(body: TranslateResponse, status = 200) {
  return Response.json(body, { status });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return reply({ ok: false, error: "ANTHROPIC_API_KEY is not set. Add it to .env.local and restart the dev server." }, 500);
  }

  let body: TranslateRequest;
  try {
    body = (await req.json()) as TranslateRequest;
  } catch {
    return reply({ ok: false, error: "Invalid JSON" }, 400);
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const image = body.image;
  const direction = body.direction === "ja-en" || body.direction === "en-ja" ? body.direction : "auto";

  if (!text && !image) return reply({ ok: false, error: "Type something or add an image." }, 400);
  if (text.length > MAX_TEXT) return reply({ ok: false, error: `Text is too long (max ${MAX_TEXT} characters).` }, 400);
  if (image) {
    if (!IMAGE_TYPES.has(image.mediaType) || typeof image.data !== "string") {
      return reply({ ok: false, error: "Unsupported image type. Use JPEG, PNG, WebP or GIF." }, 400);
    }
    if (image.data.length > MAX_IMAGE_BASE64) return reply({ ok: false, error: "Image is too large." }, 400);
  }

  // Earlier exchanges give context for follow-ups like "make it more casual".
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((t) => typeof t?.source === "string" && typeof t?.translation === "string")
    .slice(-MAX_HISTORY);
  const messages: Anthropic.MessageParam[] = [];
  for (const t of history) {
    messages.push({ role: "user", content: t.source.slice(0, MAX_TEXT) });
    messages.push({ role: "assistant", content: t.translation.slice(0, MAX_TEXT) });
  }

  const content: Anthropic.ContentBlockParam[] = [];
  if (image) {
    content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
  }
  content.push({
    type: "text",
    text: `${directionInstruction(direction)}\n\n${text || "(Translate the text in the image.)"}`,
  });
  messages.push({ role: "user", content });

  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      tools: [TRANSLATION_TOOL],
      tool_choice: { type: "tool", name: TRANSLATION_TOOL.name },
      messages,
    });
    const block = msg.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") return reply({ ok: false, error: "No translation came back. Try again." }, 502);

    const input = block.input as Partial<Translation>;
    const result: Translation = {
      direction: input.direction === "ja-en" ? "ja-en" : "en-ja",
      source: String(input.source ?? text),
      translation: String(input.translation ?? ""),
      note: input.note ? String(input.note) : undefined,
    };
    if (result.direction === "en-ja") {
      result.kana = input.kana ? String(input.kana) : undefined;
      result.romaji = input.romaji ? String(input.romaji) : undefined;
    }
    return reply({ ok: true, result });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      const status = err.status ?? 502;
      const message =
        status === 401 ? "The API key was rejected. Check ANTHROPIC_API_KEY." :
        status === 429 ? "Rate limited. Wait a moment and try again." :
        err.message;
      return reply({ ok: false, error: message }, status >= 400 && status < 600 ? status : 502);
    }
    console.error(err);
    return reply({ ok: false, error: "Translation failed. Check the server log." }, 500);
  }
}
