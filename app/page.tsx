"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { prepareImage } from "@/lib/image";
import {
  MAX_TEXT,
  type DirectionChoice,
  type HistoryTurn,
  type ImageInput,
  type TranslateResponse,
  type Translation,
} from "@/lib/types";

interface Turn {
  id: number;
  text: string;
  imagePreview?: string;
  status: "pending" | "done" | "error";
  result?: Translation;
  error?: string;
}

const DIRECTIONS: { value: DirectionChoice; label: string; title: string }[] = [
  { value: "auto", label: "Auto", title: "Detect the language" },
  { value: "ja-en", label: "日 → EN", title: "Japanese to English" },
  { value: "en-ja", label: "EN → 日", title: "English to Japanese" },
];

const EXAMPLES = ["Where is the nearest train station?", "すみません、これはいくらですか？", "Nice to meet you. I just moved here."];

let nextId = 1;

export default function Home() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [direction, setDirection] = useState<DirectionChoice>("auto");
  const [image, setImage] = useState<{ input: ImageInput; preview: string } | null>(null);
  const [imageError, setImageError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const busy = turns.some((t) => t.status === "pending");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const addImage = useCallback(async (file: File | undefined | null) => {
    if (!file) return;
    setImageError("");
    try {
      setImage(await prepareImage(file));
      inputRef.current?.focus();
    } catch (e) {
      setImageError(e instanceof Error ? e.message : "Couldn't add that image.");
    }
  }, []);

  async function send(override?: string) {
    const value = (override ?? text).trim();
    if ((!value && !image) || busy) return;
    const id = nextId++;
    const sentImage = image;
    const history: HistoryTurn[] = turns
      .filter((t) => t.status === "done" && t.result)
      .map((t) => ({ source: t.result!.source, translation: historyText(t.result!) }));

    setTurns((prev) => [...prev, { id, text: value, imagePreview: sentImage?.preview, status: "pending" }]);
    setText("");
    setImage(null);

    let res: TranslateResponse;
    try {
      const r = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, text: value, image: sentImage?.input, history }),
      });
      res = (await r.json()) as TranslateResponse;
    } catch {
      res = { ok: false, error: "Couldn't reach the server." };
    }
    setTurns((prev) =>
      prev.map((t) =>
        t.id !== id ? t : res.ok ? { ...t, status: "done", result: res.result } : { ...t, status: "error", error: res.error }
      )
    );
  }

  function retry(turn: Turn) {
    if (busy) return;
    setTurns((prev) => prev.filter((t) => t.id !== turn.id));
    setText(turn.text);
    inputRef.current?.focus();
  }

  return (
    <div
      className={`shell${dragging ? " dragging" : ""}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addImage(e.dataTransfer.files[0]);
      }}
    >
      <header className="top">
        <div className="brand">
          <span className="hanko" aria-hidden>訳</span>
          <div>
            <h1>Honyaku <span lang="ja">翻訳</span></h1>
            <p>Japanese ⇄ English, with kana and romaji</p>
          </div>
        </div>
        {turns.length > 0 && (
          <button className="ghost" onClick={() => setTurns([])} disabled={busy}>
            New chat
          </button>
        )}
      </header>

      <main className="log" aria-live="polite">
        {turns.length === 0 && (
          <div className="empty">
            <p className="empty-jp" lang="ja">なんでも訳します</p>
            <p>Type in English or Japanese, or drop in a photo of a sign, menu or screenshot.</p>
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => void send(ex)} lang={/[぀-ヿ一-龯]/.test(ex) ? "ja" : "en"}>
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t) => (
          <section key={t.id} className="turn">
            <div className="you">
              {t.imagePreview && <img src={t.imagePreview} alt="Image you sent" />}
              {t.text && <p>{t.text}</p>}
            </div>
            {t.status === "pending" && (
              <div className="card pending">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
              </div>
            )}
            {t.status === "error" && (
              <div className="card error">
                <p>{t.error}</p>
                <button className="ghost small" onClick={() => retry(t)}>Edit and retry</button>
              </div>
            )}
            {t.status === "done" && t.result && <ResultCard result={t.result} showSource={!!t.imagePreview} />}
          </section>
        ))}
        <div ref={endRef} />
      </main>

      <footer className="composer">
        <div className="dirs" role="radiogroup" aria-label="Direction">
          {DIRECTIONS.map((d) => (
            <button
              key={d.value}
              role="radio"
              aria-checked={direction === d.value}
              title={d.title}
              className={direction === d.value ? "on" : ""}
              onClick={() => setDirection(d.value)}
            >
              {d.label}
            </button>
          ))}
        </div>

        {(image || imageError) && (
          <div className="attach">
            {image && (
              <>
                <img src={image.preview} alt="Attached image" />
                <button className="ghost small" onClick={() => setImage(null)}>Remove</button>
              </>
            )}
            {imageError && <span className="err">{imageError}</span>}
          </div>
        )}

        <div className="row">
          <button className="icon" title="Add an image" aria-label="Add an image" onClick={() => fileRef.current?.click()}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <circle cx="9" cy="10" r="1.8" fill="currentColor" />
              <path d="M4.5 17l5-5 4 4 2.5-2.5L20 17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void addImage(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={MAX_TEXT}
            placeholder="English or 日本語…"
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
              if (file) {
                e.preventDefault();
                void addImage(file);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button className="send" onClick={() => void send()} disabled={busy || (!text.trim() && !image)}>
            訳す
          </button>
        </div>
        <p className="hint">Enter to translate · Shift+Enter for a new line · paste or drop an image</p>
      </footer>

      {dragging && <div className="drop">Drop the image to translate it</div>}
    </div>
  );
}

/** What a past result looks like to the model, so follow-ups can refer to it. */
function historyText(result: Translation): string {
  if (!result.suggestions) return result.translation;
  const list = result.suggestions.map((s, i) => `${i + 1}. ${s.label}\n${s.japanese}\n(${s.english})`);
  return `Suggested replies:\n\n${list.join("\n\n")}`;
}

/** Japanese longer than this shows in Gothic instead of Mincho. */
const LONG_JA = 40;

function ResultCard({ result, showSource }: { result: Translation; showSource: boolean }) {
  const toJa = result.direction === "en-ja";
  if (result.suggestions) {
    return (
      <div className="card">
        <span className="tag">Suggested replies</span>
        {showSource && result.source && (
          <p className="source">
            <span>Text in image</span>
            {result.source}
          </p>
        )}
        <ol className="suggestions">
          {result.suggestions.map((s, i) => (
            <li key={i}>
              <div className="card-head">
                <span className="tag">{s.label}</span>
                <CopyButton text={s.japanese} />
              </div>
              <p className={`translation ja${s.japanese.length > LONG_JA ? " long" : ""}`} lang="ja">{s.japanese}</p>
              <p className="english" lang="en">{s.english}</p>
            </li>
          ))}
        </ol>
        {result.note && <p className="note">{result.note}</p>}
      </div>
    );
  }
  return (
    <div className="card">
      <div className="card-head">
        <span className="tag">{toJa ? "EN → 日本語" : "日本語 → EN"}</span>
        <CopyButton text={result.translation} />
      </div>
      {showSource && result.source && (
        <p className="source" lang={toJa ? "en" : "ja"}>
          <span>Text in image</span>
          {result.source}
        </p>
      )}
      <p className={`translation${toJa ? " ja" : ""}${toJa && result.translation.length > LONG_JA ? " long" : ""}`} lang={toJa ? "ja" : "en"}>
        {result.translation}
      </p>
      {toJa && (result.kana || result.romaji) && (
        <dl className="reading">
          {result.kana && (
            <div>
              <dt>Kana</dt>
              <dd lang="ja">{result.kana}</dd>
            </div>
          )}
          {result.romaji && (
            <div>
              <dt>Romaji</dt>
              <dd className="romaji">{result.romaji}</dd>
            </div>
          )}
        </dl>
      )}
      {result.note && <p className="note">{result.note}</p>}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="ghost small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          /* clipboard blocked; nothing to do */
        }
      }}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
