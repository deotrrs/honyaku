import { BACKEND, BackendError, type TranslateCall } from "@/lib/backend";
import { translateWithApi } from "@/lib/claude-api";
import { translateWithCli } from "@/lib/claude-cli";
import { translateWithOpenRouter } from "@/lib/openrouter";
import { directionInstruction } from "@/lib/prompt";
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
export const maxDuration = 60;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function reply(body: TranslateResponse, status = 200) {
  return Response.json(body, { status });
}

export async function POST(req: Request) {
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

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((t) => typeof t?.source === "string" && typeof t?.translation === "string")
    .slice(-MAX_HISTORY)
    .map((t) => ({ source: t.source.slice(0, MAX_TEXT), translation: t.translation.slice(0, MAX_TEXT) }));

  const call: TranslateCall = {
    history,
    prompt: `${directionInstruction(direction)}\n\n${text || "(Translate the text in the image.)"}`,
    image,
  };

  try {
    const raw = await (BACKEND === "api"
      ? translateWithApi(call)
      : BACKEND === "openrouter"
        ? translateWithOpenRouter(call)
        : translateWithCli(call));
    const input = (raw ?? {}) as Partial<Translation>;
    const result: Translation = {
      direction: input.direction === "ja-en" ? "ja-en" : "en-ja",
      source: String(input.source ?? text),
      translation: String(input.translation ?? ""),
      note: input.note ? String(input.note) : undefined,
    };
    const suggestions = (Array.isArray(input.suggestions) ? input.suggestions : [])
      .filter((s) => s?.japanese && s?.english)
      .map((s) => ({
        label: String(s.label ?? ""),
        japanese: String(s.japanese),
        kana: s.kana ? String(s.kana) : undefined,
        romaji: s.romaji ? String(s.romaji) : undefined,
        english: String(s.english),
      }));
    if (suggestions.length) {
      return reply({ ok: true, result: { ...result, direction: "en-ja", translation: "", suggestions } });
    }
    if (!result.translation) return reply({ ok: false, error: "No translation came back. Try again." }, 502);
    if (result.direction === "en-ja") {
      result.kana = input.kana ? String(input.kana) : undefined;
      result.romaji = input.romaji ? String(input.romaji) : undefined;
    }
    return reply({ ok: true, result });
  } catch (err) {
    if (err instanceof BackendError) return reply({ ok: false, error: err.message }, err.status);
    console.error(err);
    return reply({ ok: false, error: "Translation failed. Check the server log." }, 500);
  }
}
