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
  /** Set on turns restored from storage: the image itself isn't saved. */
  hadImage?: boolean;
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

const CHAT_KEY = "honyaku-chat";
/** Oldest turns are dropped past this, to stay well inside the ~5 MB localStorage quota. */
const MAX_SAVED_TURNS = 60;

/** Finished turns from this browser's last visit. Images aren't kept, only a flag that there was one. */
function loadTurns(): Turn[] {
  try {
    const raw = localStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (t): t is Turn =>
          !!t && typeof t.id === "number" && typeof t.text === "string" && t.status === "done" && !!t.result && typeof t.result.translation === "string"
      )
      // Renumber so ids are unique even if an older save has duplicates.
      .map((t, i) => ({ ...t, id: i + 1 }));
  } catch {
    return [];
  }
}

function saveTurns(turns: Turn[]) {
  try {
    const done = turns
      .filter((t) => t.status === "done")
      .slice(-MAX_SAVED_TURNS)
      .map(({ imagePreview, ...t }) => (imagePreview ? { ...t, hadImage: true } : t));
    if (done.length) localStorage.setItem(CHAT_KEY, JSON.stringify(done));
    else localStorage.removeItem(CHAT_KEY);
  } catch {
    /* storage full or blocked: the chat still works, it just won't be kept */
  }
}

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

  const [restored, setRestored] = useState(false);

  const busy = turns.some((t) => t.status === "pending");

  // Load after mount (not in useState) so the server and first client render match.
  useEffect(() => {
    const saved = loadTurns();
    if (saved.length) setTurns((prev) => (prev.length ? prev : saved));
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) saveTurns(turns);
  }, [turns, restored]);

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
    // From the turns themselves, not a module counter: a counter resets on hot reload while the turns stay,
    // and a reused id makes the reply land on every turn with that id.
    const id = turns.reduce((max, t) => Math.max(max, t.id), 0) + 1;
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
        <div className="actions">
          {turns.length > 0 && (
            <button
              className="ghost"
              title="Delete the chat saved in this browser"
              aria-label="Clear saved chat"
              onClick={() => {
                if (window.confirm("Delete the chat saved in this browser? There's no other copy, so it can't be recovered.")) setTurns([]);
              }}
              disabled={busy}
            >
              <span className="wide-only">Clear saved chat</span>
              <span className="narrow-only">Clear</span>
            </button>
          )}
          <ThemeSwitch />
        </div>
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
            <p className="saved-note">Your chat is saved in this browser only. There's no account, so it won't show up on other devices.</p>
          </div>
        )}

        {turns.map((t) => (
          <section key={t.id} className="turn">
            <div className="you">
              {t.imagePreview && <img src={t.imagePreview} alt="Image you sent" />}
              {!t.imagePreview && t.hadImage && <p>[Image not saved]</p>}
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
            {t.status === "done" && t.result && <ResultCard result={t.result} showSource={!!t.imagePreview || !!t.hadImage} />}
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
              <Reading kana={s.kana} romaji={s.romaji} />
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
      {toJa && <Reading kana={result.kana} romaji={result.romaji} />}
      {result.note && <p className="note">{result.note}</p>}
    </div>
  );
}

/** Kana and romaji, folded away under the Japanese. Renders nothing when both are missing. */
function Reading({ kana, romaji }: { kana?: string; romaji?: string }) {
  if (!kana && !romaji) return null;
  return (
    <details className="reading-toggle">
      <summary>{kana && romaji ? "Kana and romaji" : kana ? "Kana" : "Romaji"}</summary>
      <dl className="reading">
        {kana && (
          <div>
            <dt>Kana</dt>
            <dd lang="ja">{kana}</dd>
          </div>
        )}
        {romaji && (
          <div>
            <dt>Romaji</dt>
            <dd className="romaji">{romaji}</dd>
          </div>
        )}
      </dl>
    </details>
  );
}

type Theme = "system" | "light" | "dark";
const THEME_KEY = "honyaku-theme";

const THEMES: { value: Theme; label: string; icon: React.ReactNode }[] = [
  {
    value: "system",
    label: "Match system",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <>
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <path
        d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    ),
  },
];

/** System / light / dark. The choice is saved; the inline script in layout.tsx applies it before paint. */
function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const saved = document.documentElement.dataset.theme;
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    try {
      if (next === "system") {
        delete root.dataset.theme;
        localStorage.removeItem(THEME_KEY);
      } else {
        root.dataset.theme = next;
        localStorage.setItem(THEME_KEY, next);
      }
    } catch {
      /* storage blocked: the choice still applies until reload */
    }
  }

  return (
    <div className="theme" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t.value}
          role="radio"
          aria-checked={theme === t.value}
          aria-label={t.label}
          title={t.label}
          className={theme === t.value ? "on" : ""}
          onClick={() => choose(t.value)}
        >
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden>
            {t.icon}
          </svg>
        </button>
      ))}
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
