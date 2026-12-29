// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** NewsAPI adapter for market and company headlines. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type NewsApiArticle = {
  source?: { name?: string };
  author?: string;
  title?: string;
  description?: string;
  url?: string;
  publishedAt?: string;
  content?: string;
};
const SOURCE = "NewsAPI";
const BASE = "https://newsapi.org/v2";

export function newsApiProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          const q = query.query ?? (query.symbol ? plainTicker(query.symbol) : undefined);
          const pageSize = Math.min(100, Math.max(1, query.limit));
          const answer = await fetchJson<{ status: string; articles?: NewsApiArticle[] }>(
            `${BASE}/everything?${queryString({
              q: q ?? "stock market",
              from: query.since,
              to: query.until,
              pageSize,
              page: query.cursor ? Number(query.cursor) : 1,
              sortBy: "publishedAt",
              language: "en",
            })}`,
            {
              source: SOURCE,
              init: { headers: { "X-Api-Key": options.apiKey } },
              ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
            },
          );
          return {
            articles: (answer.articles ?? []).map((article) => ({
              id: text(article.url) ?? `${article.publishedAt ?? ""}:${article.title ?? ""}`,
              title: text(article.title),
              publisher: text(article.source?.name),
              url: text(article.url),
              published_at: text(article.publishedAt),
              time_kind: "publication",
              annotations: { summary: text(article.description) },
            })),
            next_cursor: null,
          };
        },
      },
    },
  };
}
