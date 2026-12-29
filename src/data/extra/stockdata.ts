// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** StockData.org adapter: quotes, EOD bars and news. */
import type { DailyBars, DataProvider, Quote } from "../capabilities.js";
import { dateOnly, fetchJson, num, plainTicker, queryString, text } from "./util.js";

type StockDataQuote = {
  ticker?: string;
  name?: string;
  currency?: string;
  price?: number;
  day_high?: number;
  day_low?: number;
  day_open?: number;
  previous_close?: number;
  market_cap?: number;
  exchange_long?: string;
};
type StockDataBar = {
  date?: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
};
type StockDataNews = {
  uuid?: string;
  title?: string;
  description?: string;
  source?: string;
  url?: string;
  published_at?: string;
};
const SOURCE = "StockData";
const BASE = "https://api.stockdata.org/v1";

export function stockDataProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, api_token: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

  const quote = async (instrument: string): Promise<Quote> => {
    const answer = await get<{ data?: StockDataQuote[] }>("/data/quote", {
      symbols: plainTicker(instrument),
    });
    const raw = answer.data?.[0];
    if (!raw) return { instrument: { key: instrument }, price: null };
    const price = num(raw.price);
    const previous = num(raw.previous_close);
    return {
      instrument: { key: instrument, name: text(raw.name) },
      price,
      previous_close: previous,
      change: price !== null && previous !== null ? price - previous : null,
      change_percent: price !== null && previous ? ((price - previous) / previous) * 100 : null,
      day: { open: num(raw.day_open), high: num(raw.day_high), low: num(raw.day_low) },
      market_cap: num(raw.market_cap),
    };
  };

  return {
    name: SOURCE,
    capabilities: {
      quotes: {
        quote,
        async many(instruments) {
          const answer = await get<{ data?: StockDataQuote[] }>("/data/quote", {
            symbols: instruments.map(plainTicker).join(","),
          });
          const byTicker = new Map(
            (answer.data ?? []).map((row) => [String(row.ticker ?? "").toUpperCase(), row]),
          );
          const rows = instruments.flatMap((instrument) => {
            const raw = byTicker.get(plainTicker(instrument).toUpperCase());
            if (!raw) return [];
            const price = num(raw.price);
            const previous = num(raw.previous_close);
            return [
              {
                instrument,
                quote: {
                  instrument: { key: instrument, name: text(raw.name) },
                  price,
                  previous_close: previous,
                  change: price !== null && previous !== null ? price - previous : null,
                  change_percent: price !== null && previous ? ((price - previous) / previous) * 100 : null,
                  day: { open: num(raw.day_open), high: num(raw.day_high), low: num(raw.day_low) },
                  market_cap: num(raw.market_cap),
                },
              },
            ];
          });
          return {
            quotes: rows,
            errors: instruments
              .filter((instrument) => !byTicker.has(plainTicker(instrument).toUpperCase()))
              .map((instrument) => ({ instrument, message: "no quote" })),
          };
        },
      },
      priceHistory: {
        async daily(instrument, window): Promise<DailyBars> {
          const answer = await get<{ data?: StockDataBar[] }>("/data/eod", {
            symbols: plainTicker(instrument),
            date_from: window.from,
            date_to: window.to,
          });
          const bars = (answer.data ?? [])
            .map((row) => ({
              date: dateOnly(row.date) ?? "",
              open: num(row.open),
              high: num(row.high),
              low: num(row.low),
              close: num(row.close),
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
      news: {
        async articles(query) {
          const answer = await get<{ data?: StockDataNews[] }>("/news/all", {
            symbols: query.symbol ? plainTicker(query.symbol) : undefined,
            search: query.query,
            limit: query.limit,
            page: query.cursor ? Number(query.cursor) : 1,
          });
          return {
            articles: (answer.data ?? []).map((item, index) => ({
              id: text(item.uuid) ?? text(item.url) ?? `stockdata:${index}`,
              title: text(item.title),
              publisher: text(item.source),
              url: text(item.url),
              published_at: text(item.published_at),
              time_kind: "publication",
              annotations: { summary: text(item.description) },
            })),
            next_cursor: null,
          };
        },
      },
    },
  };
}
