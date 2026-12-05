import type { ImageInput } from "./types";

const MAX_SIDE = 1568; // larger images are downscaled by the API anyway

/** Read an image file in the browser, downscale it and return base64 JPEG/PNG for the API. */
export async function prepareImage(file: File): Promise<{ input: ImageInput; preview: string }> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't an image.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Couldn't read that image."));
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process that image.");
    const keepPng = file.type === "image/png" && w * h < 800_000; // small screenshots stay crisp
    if (!keepPng) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const mediaType = keepPng ? "image/png" : "image/jpeg";
    const dataUrl = canvas.toDataURL(mediaType, 0.88);
    return { input: { mediaType, data: dataUrl.split(",")[1] }, preview: dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}
