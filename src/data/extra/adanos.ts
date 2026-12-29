// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Adanos adapter: stock news sentiment and top mentions. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type AdanosMention = {
  text_snippet?: string;
  created_utc?: string;
  sentiment_label?: string;
  sentiment_score?: number;
  source?: string;
};
type AdanosStock = {
  found?: boolean;
  top_mentions?: AdanosMention[];
};
type AdanosSearch = {
  results?: { ticker?: string; name?: string; type?: string; exchange?: string; sector?: string }[];
};
const SOURCE = "Adanos";
const BASE = "https://api.adanos.com";

export function adanosProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const headers = { "X-API-Key": options.apiKey };
  const request = <T>(path: string, params: Record<string, string | number | undefined> = {}) =>
    fetchJson<T>(`${BASE}${path}${queryString(params) ? `?${queryString(params)}` : ""}`, {
      source: SOURCE,
      init: { headers },
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          if (!query.symbol) return { articles: [], next_cursor: null };
          const symbol = plainTicker(query.symbol);
          const answer = await request<AdanosStock>(`/news/stocks/v1/stock/${encodeURIComponent(symbol)}`);
          if (!answer.found) return { articles: [], next_cursor: null };
          const articles = (answer.top_mentions ?? []).map((mention, index) => {
            const snippet = text(mention.text_snippet) ?? "";
            const title = snippet.split(/\r?\n/)[0]?.slice(0, 240) ?? `${symbol} sentiment mention`;
            return {
              id: `adanos:${symbol}:${mention.created_utc ?? index}:${mention.source ?? ""}`,
              title,
              publisher: text(mention.source) ?? SOURCE,
              url: null,
              published_at: text(mention.created_utc),
              time_kind: "publication",
              annotations: {
                summary: snippet.slice(0, 600),
                sentiment: text(mention.sentiment_label),
              },
            };
          });
          return { articles, next_cursor: null };
        },
      },
      instruments: {
        async search(query) {
          const answer = await request<AdanosSearch>("/news/stocks/v1/search", {
            q: query,
            limit: 10,
          });
          return (answer.results ?? []).map((item) => ({
            key: item.ticker ?? "",
            name: text(item.name),
            type: text(item.type)?.toLowerCase() ?? null,
            serves: ["news", "instruments"],
          }));
        },
      },
    },
  };
}
