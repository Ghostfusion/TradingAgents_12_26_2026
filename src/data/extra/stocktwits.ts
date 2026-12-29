// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** StockTwits public symbol stream adapter: social posts with optional bullish/bearish labels. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type StockTwitsMessage = {
  id?: number;
  body?: string;
  created_at?: string;
  user?: { username?: string };
  entities?: { sentiment?: { basic?: string } };
};
const SOURCE = "StockTwits";
const DEFAULT_BASE = "https://api.stocktwits.com/api/2";

export function stockTwitsProvider(
  options: { baseUrl?: string; accessToken?: string; timeoutMs?: number } = {},
): DataProvider {
  const base = options.baseUrl ?? DEFAULT_BASE;
  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          if (!query.symbol) {
            return { articles: [], next_cursor: null };
          }
          const symbol = plainTicker(query.symbol);
          const answer = await fetchJson<{ messages?: StockTwitsMessage[] }>(
            `${base}/streams/symbol/${encodeURIComponent(symbol)}.json?${queryString({
              access_token: options.accessToken,
              limit: query.limit,
              max_id: query.cursor,
            })}`,
            { source: SOURCE, ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}) },
          );
          return {
            articles: (answer.messages ?? []).map((message) => {
              const sentiment = message.entities?.sentiment?.basic?.toLowerCase() ?? null;
              const body = text(message.body) ?? "";
              return {
                id: `stocktwits:${message.id ?? Math.random().toString(36).slice(2)}`,
                title: body.slice(0, 200) || `$${symbol} discussion`,
                publisher: message.user?.username ? `StockTwits/@${message.user.username}` : SOURCE,
                url: `https://stocktwits.com/symbol/${encodeURIComponent(symbol)}`,
                published_at: text(message.created_at),
                time_kind: "publication",
                annotations: {
                  summary: body.slice(0, 600),
                  sentiment,
                },
              };
            }),
            next_cursor: null,
          };
        },
      },
    },
  };
}
