// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Shared helpers for optional data-source adapters. */
import { DataError, type DataErrorDetails, type DataErrorKind } from "../errors.js";
import { parseInstrument } from "../instrument-key.js";

export const EXTRA_TIMEOUT_MS = 30_000;

type RequestOptions = {
  source: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  init?: RequestInit;
};

const errorKind = (status: number): DataErrorKind => {
  if (status === 401 || status === 403) return "rejected";
  if (status === 429) return "rate_limited";
  if (status === 404) return "no_data";
  if (status === 400 || status === 422) return "invalid";
  return "unavailable";
};

async function responseError(response: Response, source: string): Promise<DataError> {
  let detail = "";
  try {
    detail = (await response.text()).slice(0, 240).replace(/\s+/g, " ").trim();
  } catch {
    // no body
  }
  const details: DataErrorDetails = { source, status: response.status };
  return new DataError(
    errorKind(response.status),
    `${source} answered ${response.status}${detail ? `: ${detail}` : ""}`,
    details,
  );
}

/** GET/POST a JSON API, mapping HTTP and transport failures to the project's DataError. */
export async function fetchJson<T>(url: string, options: RequestOptions): Promise<T> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), options.timeoutMs ?? EXTRA_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout.signal]) : timeout.signal;
  try {
    const response = await fetch(url, { ...options.init, signal });
    if (!response.ok) throw await responseError(response, options.source);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof DataError) throw error;
    if (options.signal?.aborted) throw options.signal.reason ?? error;
    throw new DataError(
      "unavailable",
      `${options.source} could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      { source: options.source },
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch text (CSV files) with the same error mapping. */
export async function fetchText(url: string, options: RequestOptions): Promise<string> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), options.timeoutMs ?? EXTRA_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout.signal]) : timeout.signal;
  try {
    const response = await fetch(url, { ...options.init, signal });
    if (!response.ok) throw await responseError(response, options.source);
    return await response.text();
  } catch (error) {
    if (error instanceof DataError) throw error;
    if (options.signal?.aborted) throw options.signal.reason ?? error;
    throw new DataError(
      "unavailable",
      `${options.source} could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      { source: options.source },
    );
  } finally {
    clearTimeout(timer);
  }
}

export function queryString(params: Record<string, string | number | undefined | null>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  return query.toString();
}

/** The bare ticker from a project instrument key. */
export function plainTicker(instrument: string): string {
  const parsed = parseInstrument(instrument);
  const parts = parsed.id.split(":");
  return (parts.at(-1) ?? parsed.id).trim();
}

/** EODHD uses an exchange suffix such as AAPL.US; bare tickers default to US listings. */
export function eodhdSymbol(instrument: string): string {
  const id = plainTicker(instrument);
  if (/^[A-Z][A-Z0-9-]{0,9}$/.test(id)) return `${id}.US`;
  return id;
}

/** Moomoo identifies listings as US.AAPL, HK.00700, etc. */
export function moomooCode(instrument: string): string {
  const id = plainTicker(instrument);
  if (/^(US|HK|SH|SZ|SG|JP|AU|MY|CA)\./i.test(id)) return id.toUpperCase();
  return `US.${id}`;
}

export function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replaceAll(",", ""));
  return Number.isFinite(n) ? n : null;
}

export function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? s : null;
}

export function unixIso(value: unknown): string | null {
  const n = num(value);
  if (n === null) return null;
  const ms = n > 10_000_000_000 ? n : n * 1000;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function dateOnly(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (match) return match[1] ?? null;
  const date = new Date(s);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export function cleanNumber<T>(value: T): T {
  if (typeof value === "number" && !Number.isFinite(value)) return null as T;
  return value;
}
