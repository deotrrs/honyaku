/**
 * Server only. Translates through the Claude Code CLI (`claude -p`), so it runs on your Claude Code login
 * (Pro/Max plan) instead of an API key.
 *
 * A plain `claude -p` sends Claude Code's whole context with every request (its system prompt, tool
 * definitions, CLAUDE.md, skills, MCP servers): about 40k input tokens for one short sentence. The flags
 * below swap all of that for Honyaku's own system prompt, which brings a request down to about 1.2k tokens.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BackendError, EFFORT, MODEL, type TranslateCall } from "./backend";
import { SYSTEM_PROMPT, TRANSLATION_SCHEMA } from "./prompt";

/** CLAUDE_BIN: full path to the CLI, only needed when `claude` isn't on the server's PATH. */
const CLAUDE_BIN = process.env.CLAUDE_BIN?.trim() || "claude";
const TIMEOUT_MS = 120_000;
/** An empty folder to run in, so no CLAUDE.md or project settings get picked up. */
const WORK_DIR = path.join(os.tmpdir(), "honyaku-claude");

interface CliResult {
  type: "result";
  subtype?: string;
  is_error?: boolean;
  result?: string;
  errors?: string[];
  structured_output?: unknown;
}

function args(): string[] {
  const a = [
    "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--model", MODEL,
    "--system-prompt", SYSTEM_PROMPT, // replaces Claude Code's own system prompt
    "--json-schema", JSON.stringify(TRANSLATION_SCHEMA),
    "--tools", "", // no built-in tools
    "--strict-mcp-config", // no MCP servers
    "--disable-slash-commands", // no skills or commands
    "--setting-sources", "", // no user, project or local settings
    "--no-session-persistence", // keep translations out of ~/.claude/projects
  ];
  if (EFFORT) a.push("--effort", EFFORT);
  return a;
}

/** The CLI takes one user message, so earlier turns go in as text. */
function userText(call: TranslateCall): string {
  if (!call.history.length) return call.prompt;
  const earlier = call.history.map((t) => `User: ${t.source}\nYou: ${t.translation}`).join("\n\n");
  return `Earlier in this chat:\n\n${earlier}\n\n---\n\n${call.prompt}`;
}

export function translateWithCli(call: TranslateCall): Promise<unknown> {
  fs.mkdirSync(WORK_DIR, { recursive: true });

  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  // With a key in the environment the CLI would bill the API instead of using your login.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;

  const content: object[] = [];
  if (call.image) {
    content.push({ type: "image", source: { type: "base64", media_type: call.image.mediaType, data: call.image.data } });
  }
  content.push({ type: "text", text: userText(call) });
  const message = JSON.stringify({ type: "user", message: { role: "user", content } });

  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const proc = spawn(/*turbopackIgnore: true*/ CLAUDE_BIN, args(), { cwd: WORK_DIR, env, stdio: ["pipe", "pipe", "pipe"] });
    const timer = setTimeout(() => {
      proc.kill();
      done(() => reject(new BackendError(504, "Claude Code took too long. Try again.")));
    }, TIMEOUT_MS);

    let buffer = "";
    let stderr = "";
    let result: CliResult | undefined;

    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("{")) continue;
        try {
          const msg = JSON.parse(line) as { type?: string };
          if (msg.type === "result") result = msg as CliResult;
        } catch {
          // not a JSON line: ignore
        }
      }
    });
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk: string) => {
      if (stderr.length < 4000) stderr += chunk;
    });
    proc.stdin.on("error", () => {}); // the CLI may exit before reading stdin; "close" reports why

    proc.on("error", (err: NodeJS.ErrnoException) => {
      done(() =>
        reject(
          new BackendError(
            500,
            err.code === "ENOENT"
              ? `Claude Code CLI not found ("${CLAUDE_BIN}"). Install it, or set CLAUDE_BIN in .env.local to its full path (run: which claude).`
              : `Could not start Claude Code: ${err.message}`,
          ),
        ),
      );
    });

    proc.on("close", (code) => {
      done(() => {
        if (!result) {
          reject(new BackendError(502, stderr.trim() || `Claude Code exited with code ${code}.`));
        } else if (result.is_error || result.subtype !== "success") {
          const why = result.result?.trim() || result.errors?.join(" ").trim();
          reject(new BackendError(502, why || "Claude Code could not finish the translation."));
        } else if (!result.structured_output || typeof result.structured_output !== "object") {
          reject(new BackendError(502, "No translation came back. Try again."));
        } else {
          resolve(result.structured_output);
        }
      });
    });

    proc.stdin.end(message + "\n");
  });
}
