import fs from "fs";
import os from "os";
import path from "path";

export type SupportSeverity = "info" | "warning" | "error";

export interface SupportLogEntry {
  timestamp: string;
  source: string;
  message: string;
  severity: SupportSeverity;
  context?: Record<string, unknown>;
}

const MAX_ENTRIES = 300;
const entries: SupportLogEntry[] = [];
const LOG_DIR = path.join(os.homedir(), "AppData", "Local", "GlowLogic", "logs");
const LOG_FILE = path.join(LOG_DIR, "support.log");

function sanitizeContext(context?: Record<string, unknown>) {
  if (!context) return undefined;
  return Object.fromEntries(
    Object.entries(context).map(([key, value]) => {
      if (key.toLowerCase().includes("key") || key.toLowerCase().includes("token")) {
        return [key, "[masked]"];
      }
      return [key, value];
    }),
  );
}

const MAX_LOG_BYTES = 5 * 1024 * 1024;
let currentLogBytes: number | null = null;

function rotateIfNeeded(incomingBytes: number) {
  if (currentLogBytes === null) {
    try {
      currentLogBytes = fs.statSync(LOG_FILE).size;
    } catch {
      currentLogBytes = 0;
    }
  }
  if (currentLogBytes + incomingBytes <= MAX_LOG_BYTES) return;
  try {
    // Keep a single previous generation so the log can never grow unbounded.
    fs.renameSync(LOG_FILE, `${LOG_FILE}.1`);
  } catch {}
  currentLogBytes = 0;
}

function appendToFile(entry: SupportLogEntry) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const line = `${JSON.stringify(entry)}\n`;
    const bytes = Buffer.byteLength(line, "utf8");
    rotateIfNeeded(bytes);
    currentLogBytes = (currentLogBytes ?? 0) + bytes;
    // Async write: logging must not block the event loop that drives DMX output.
    fs.appendFile(LOG_FILE, line, "utf8", () => {});
  } catch {
    // Support logging must never affect live DMX output.
  }
}

export function addSupportLog(
  source: string,
  message: string,
  severity: SupportSeverity = "info",
  context?: Record<string, unknown>,
) {
  const entry: SupportLogEntry = {
    timestamp: new Date().toISOString(),
    source,
    message,
    severity,
    context: sanitizeContext(context),
  };
  entries.unshift(entry);
  if (entries.length > MAX_ENTRIES) entries.pop();
  appendToFile(entry);
}

export function getSupportLogs(limit = 100): SupportLogEntry[] {
  return entries.slice(0, Math.max(1, Math.min(limit, MAX_ENTRIES)));
}

export function clearSupportLogs() {
  entries.length = 0;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.writeFileSync(LOG_FILE, "", "utf8");
    currentLogBytes = 0;
  } catch {}
}

export function getSupportLogPath() {
  return LOG_FILE;
}
