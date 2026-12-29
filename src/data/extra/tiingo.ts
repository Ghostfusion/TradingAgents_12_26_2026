// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Tiingo adapter: IEX quotes, daily prices and fundamentals statements. */
import type { DailyBars, DataProvider, Quote } from "../capabilities.js";
import { dateOnly, fetchJson, num, plainTicker, queryString, text } from "./util.js";

type Iex = {
  ticker?: string;
  timestamp?: string;
  tngoLast?: number;
  last?: number;
  open?: number;
  high?: number;
  low?: number;
  prevClose?: number;
  volume?: number;
};
type TiingoBar = {
  date?: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  adjOpen?: number;
  adjHigh?: number;
  adjLow?: number;
  adjClose?: number;
  adjVolume?: number;
};
type TiingoStatement = {
  date?: string;
  year?: number;
  quarter?: number;
  statementData?: Record<string, { dataCode?: string; value?: number }[]>;
};
const SOURCE = "Tiingo";
const BASE = "https://api.tiingo.com";

export function tiingoProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined> = {}) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, token: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });
  const quote = async (instrument: string): Promise<Quote> => {
    const rows = await get<Iex[]>(`/iex/${encodeURIComponent(plainTicker(instrument))}`);
    const raw = rows[0];
    if (!raw) return { instrument: { key: instrument }, price: null };
    const price = num(raw.tngoLast ?? raw.last);
    const previous = num(raw.prevClose);
    return {
      instrument: { key: instrument },
      price,
      price_time: text(raw.timestamp),
      session_date: dateOnly(raw.timestamp),
      previous_close: previous,
      change: price !== null && previous !== null ? price - previous : null,
      change_percent: price !== null && previous ? ((price - previous) / previous) * 100 : null,
      day: { open: num(raw.open), high: num(raw.high), low: num(raw.low), volume: num(raw.volume) },
    };
  };

  return {
    name: SOURCE,
    capabilities: {
      quotes: {
        quote,
        async many(instruments) {
          const settled = await Promise.allSettled(instruments.map((instrument) => quote(instrument)));
          return {
            quotes: settled.flatMap((result, index) =>
              result.status === "fulfilled"
                ? [{ instrument: instruments[index] as string, quote: result.value }]
                : [],
            ),
            errors: settled.flatMap((result, index) =>
              result.status === "rejected"
                ? [{ instrument: instruments[index] as string, message: String(result.reason) }]
                : [],
            ),
          };
        },
      },
      priceHistory: {
        async daily(instrument, window): Promise<DailyBars> {
          const rows = await get<TiingoBar[]>(
            `/tiingo/daily/${encodeURIComponent(plainTicker(instrument))}/prices`,
            {
              startDate: window.from,
              endDate: window.to,
              resampleFreq: "daily",
            },
          );
          const bars = rows
            .map((row) => ({
              date: dateOnly(row.date) ?? "",
              open: num(row.adjOpen ?? row.open),
              high: num(row.adjHigh ?? row.high),
              low: num(row.adjLow ?? row.low),
              close: num(row.adjClose ?? row.close),
              volume: num(row.adjVolume ?? row.volume),
              revision:
                (dateOnly(row.date) ?? "") < new Date().toISOString().slice(0, 10)
                  ? ("final" as const)
                  : ("provisional" as const),
            }))
            .filter((bar) => bar.date)
            .sort((a, b) => a.date.localeCompare(b.date));
          return {
            instrument: { key: instrument },
            price_basis: "split and dividend adjusted",
            bars,
            coverage: {
              from: bars[0]?.date ?? null,
              through: bars.at(-1)?.date ?? null,
              complete: true,
              missing_sessions: 0,
            },
            earlier_end: null,
          };
        },
      },
      statements: {
        async statement(symbol, query) {
          const rows = await get<TiingoStatement[]>(
            `/tiingo/fundamentals/${encodeURIComponent(plainTicker(symbol))}/statements`,
          );
          const statementKey =
            query.statement === "income_statement"
              ? "incomeStatement"
              : query.statement === "balance_sheet"
                ? "balanceSheet"
                : "cashFlow";
          const periods = rows.slice(0, query.limit).map((row) => ({
            period_end: dateOnly(row.date) ?? "",
            lines: (row.statementData?.[statementKey] ?? []).map((item) => ({
              line: text(item.dataCode) ?? "",
              value: num(item.value),
              unit: null,
              period_start: null,
            })),
          }));
          return { instrument: { key: symbol }, periods, registrants: [], next_cursor: null };
        },
      },
    },
  };
}
