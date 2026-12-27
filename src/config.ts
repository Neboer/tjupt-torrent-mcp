import { readFileSync } from "node:fs";

export interface AppConfig {
  baseUrl: string;
  cookie: string | null;
  apiKey: string | null;
  passkey: string | null;
  userAgent: string;
  minDelayMs: number;
  timeoutMs: number;
}

const DEFAULT_BASE_URL = "https://tjupt.org";
const DEFAULT_USER_AGENT = "tjupt-torrent-mcp/1.0";
const DEFAULT_MIN_DELAY_MS = 1200;
const DEFAULT_TIMEOUT_MS = 20000;

function clean(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readTokenFile(pathValue: string | undefined): string | null {
  const filePath = clean(pathValue);
  if (!filePath) return null;
  try {
    return clean(readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function normalizeBaseUrl(value: string | undefined): string {
  const raw = clean(value);
  if (!raw) return DEFAULT_BASE_URL;
  const withoutTrailingSlash = raw.replace(/\/+$/, "");
  return withoutTrailingSlash.length > 0 ? withoutTrailingSlash : DEFAULT_BASE_URL;
}

function parseIntegerEnv(
  value: string | undefined,
  fallback: number,
  min: number,
): number {
  const raw = clean(value);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

export function loadConfig(): AppConfig {
  const env = process.env;
  const cookie =
    clean(env.TJUPT_COOKIE) ?? readTokenFile(env.TJUPT_TOKEN_FILE);

  return {
    baseUrl: normalizeBaseUrl(env.TJUPT_BASE_URL),
    cookie,
    apiKey: clean(env.TJUPT_API_KEY),
    passkey: clean(env.TJUPT_PASSKEY),
    userAgent: clean(env.TJUPT_USER_AGENT) ?? DEFAULT_USER_AGENT,
    minDelayMs: parseIntegerEnv(
      env.TJUPT_MIN_DELAY_MS,
      DEFAULT_MIN_DELAY_MS,
      0,
    ),
    timeoutMs: parseIntegerEnv(env.TJUPT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 1),
  };
}
