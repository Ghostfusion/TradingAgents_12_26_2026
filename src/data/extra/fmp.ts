// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Financial Modeling Prep (stable) adapter. The key is rate-limited, so this is a fallback source. */
import type { DailyBars, DataProvider, Quote } from "../capabilities.js";
import { dateOnly, fetchJson, num, plainTicker, queryString, text } from "./util.js";

type FmpQuote = {
  symbol?: string;
  name?: string;
  price?: number;
  change?: number;
  changePercentage?: number;
  dayLow?: number;
  dayHigh?: number;
  open?: number;
  previousClose?: number;
  volume?: number;
  marketCap?: number;
};
type FmpHistory = {
  date?: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  adjClose?: number;
  volume?: number;
};
type FmpNews = {
  symbol?: string;
  publishedDate?: string;
  publisher?: string;
  title?: string;
  image?: string;
  site?: string;
  text?: string;
  url?: string;
};
const SOURCE = "FMP";
const BASE = "https://financialmodelingprep.com/stable";

export function fmpProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, apikey: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });
  const quote = async (instrument: string): Promise<Quote> => {
    const rows = await get<FmpQuote[]>("/quote", { symbol: plainTicker(instrument) });
    const raw = rows[0];
    if (!raw) return { instrument: { key: instrument }, price: null };
    return {
      instrument: { key: instrument, name: text(raw.name) },
      price: num(raw.price),
      change: num(raw.change),
      change_percent: num(raw.changePercentage),
      previous_close: num(raw.previousClose),
      day: { open: num(raw.open), high: num(raw.dayHigh), low: num(raw.dayLow), volume: num(raw.volume) },
      market_cap: num(raw.marketCap),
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
          const answer = await get<FmpHistory[] | { historical?: FmpHistory[] }>(
            "/historical-price-eod/full",
            {
              symbol: plainTicker(instrument),
              from: window.from,
              to: window.to,
            },
          );
          const rows = Array.isArray(answer) ? answer : (answer.historical ?? []);
          const bars = rows
            .map((row) => ({
              date: dateOnly(row.date) ?? "",
              open: num(row.open),
              high: num(row.high),
              low: num(row.low),
              close: num(row.adjClose ?? row.close),
              volume: num(row.volume),
              revision:
                (dateOnly(row.date) ?? "") < new Date().toISOString().slice(0, 10)
                  ? ("final" as const)
                  : ("provisional" as const),
            }))
            .filter((bar) => bar.date)
            .sort((a, b) => a.date.localeCompare(b.date));
          return {
            instrument: { key: instrument },
            price_basis: "adjusted",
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
          const rows = await get<Record<string, unknown>[]>("/profile", {
            symbol: plainTicker(instrument),
          });
          const raw = rows[0] ?? {};
          return {
            instrument: { key: instrument, name: text(raw.companyName) },
            sector: text(raw.sector),
            industry: text(raw.industry),
            country: text(raw.country),
            financial_currency: text(raw.currency),
            market_cap: num(raw.marketCap),
            pe_ratio: num(raw.peRatio),
            price_to_book: num(raw.priceToBookRatio),
            price_to_sales: num(raw.priceToSalesRatio),
            profit_margin: num(raw.netProfitMargin),
            beta: num(raw.beta),
            website: text(raw.website),
            description: text(raw.description),
            employees: num(raw.fullTimeEmployees),
          };
        },
      },
      statements: {
        async statement(symbol, query) {
          const path =
            query.statement === "income_statement"
              ? "/income-statement"
              : query.statement === "balance_sheet"
                ? "/balance-sheet-statement"
                : "/cash-flow-statement";
          const rows = await get<Record<string, unknown>[]>(path, {
            symbol: plainTicker(symbol),
            period: query.periodType,
            limit: query.limit,
          });
          const periods = rows.slice(0, query.limit).map((row) => ({
            period_end: text(row.date) ?? "",
            lines: Object.entries(row)
              .filter(([name]) => name !== "date" && name !== "symbol" && name !== "reportedCurrency")
              .map(([line, value]) => ({
                line,
                value: num(value),
                unit: text(row.reportedCurrency),
                period_start: null,
              })),
          }));
          return { instrument: { key: symbol }, periods, registrants: [], next_cursor: null };
        },
      },
      news: {
        async articles(query) {
          const rows = await get<FmpNews[]>("/news/stock", {
            symbols: query.symbol ? plainTicker(query.symbol) : undefined,
            limit: query.limit,
            from: query.since,
            to: query.until,
          });
          return {
            articles: rows.slice(0, query.limit).map((item, index) => ({
              id: text(item.url) ?? `fmp:${index}`,
              title: text(item.title),
              publisher: text(item.publisher),
              url: text(item.url),
              published_at: text(item.publishedDate),
              time_kind: "publication",
              annotations: { summary: text(item.text?.slice(0, 600)) },
            })),
            next_cursor: null,
          };
        },
      },
    },
  };
}
