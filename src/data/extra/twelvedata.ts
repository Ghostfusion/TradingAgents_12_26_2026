// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Twelve Data adapter: quotes, daily bars, profiles and financial statements. */
import type { DailyBars, DataProvider, Quote } from "../capabilities.js";
import { fetchJson, num, plainTicker, queryString, text } from "./util.js";

type TwelveQuote = {
  symbol?: string;
  name?: string;
  exchange?: string;
  currency?: string;
  datetime?: string;
  timestamp?: number;
  open?: string;
  high?: string;
  low?: string;
  close?: string;
  volume?: string;
  previous_close?: string;
  change?: string;
  percent_change?: string;
  fifty_two_week?: { low?: string; high?: string };
};
const SOURCE = "Twelve Data";
const BASE = "https://api.twelvedata.com";

export function twelveDataProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, apikey: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

  const quote = async (instrument: string): Promise<Quote> => {
    const raw = await get<TwelveQuote>("/quote", { symbol: plainTicker(instrument) });
    const price = num(raw.close);
    const previous = num(raw.previous_close);
    return {
      instrument: { key: instrument, name: text(raw.name) },
      price,
      price_time: text(raw.datetime),
      session_date: text(raw.datetime)?.slice(0, 10) ?? null,
      previous_close: previous,
      change: num(raw.change),
      change_percent: num(raw.percent_change),
      day: { open: num(raw.open), high: num(raw.high), low: num(raw.low), volume: num(raw.volume) },
      range_52w: { low: num(raw.fifty_two_week?.low), high: num(raw.fifty_two_week?.high) },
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
          const answer = await get<{ values?: Record<string, string>[] }>("/time_series", {
            symbol: plainTicker(instrument),
            interval: "1day",
            start_date: window.from,
            end_date: window.to,
            outputsize: 5000,
          });
          const bars = (answer.values ?? [])
            .map((row) => ({
              date: text(row.datetime) ?? "",
              open: num(row.open),
              high: num(row.high),
              low: num(row.low),
              close: num(row.close),
              volume: num(row.volume),
              revision:
                (text(row.datetime) ?? "") < new Date().toISOString().slice(0, 10)
                  ? ("final" as const)
                  : ("provisional" as const),
            }))
            .filter((bar) => bar.date)
            .sort((a, b) => a.date.localeCompare(b.date));
          return {
            instrument: { key: instrument },
            price_basis: "unadjusted",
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
      profiles: {
        async profile(instrument) {
          const raw = await get<Record<string, unknown>>("/profile", { symbol: plainTicker(instrument) });
          return {
            instrument: { key: instrument, name: text(raw.name) },
            sector: text(raw.sector),
            industry: text(raw.industry),
            country: text(raw.country),
            financial_currency: text(raw.currency),
            website: text(raw.website),
            description: text(raw.description),
            employees: num(raw.employees),
            market_cap: num(raw.market_cap),
          };
        },
      },
      statements: {
        async statement(symbol, query) {
          const endpoint =
            query.statement === "income_statement"
              ? "/income_statement"
              : query.statement === "balance_sheet"
                ? "/balance_sheet"
                : "/cash_flow";
          const key =
            query.statement === "income_statement"
              ? "income_statement"
              : query.statement === "balance_sheet"
                ? "balance_sheet"
                : "cash_flow";
          const answer = await get<Record<string, unknown>>(endpoint, {
            symbol: plainTicker(symbol),
            period: query.periodType === "annual" ? "annual" : "quarterly",
            outputsize: query.limit,
          });
          const reports = (answer[key] ?? []) as Record<string, unknown>[];
          const periods = reports.slice(0, query.limit).map((report) => ({
            period_end: text(report.fiscal_date) ?? "",
            lines: Object.entries(report)
              .filter(([name]) => !["fiscal_date", "currency"].includes(name))
              .map(([line, value]) => ({
                line,
                value: num(value),
                unit: text(report.currency),
                period_start: null,
              })),
          }));
          return { instrument: { key: symbol }, periods, registrants: [], next_cursor: null };
        },
      },
    },
  };
}
