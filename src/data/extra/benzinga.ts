// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Benzinga news adapter. The API key is sent as the bare Authorization value per Benzinga docs. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type BenzingaArticle = {
  id?: number;
  title?: string;
  teaser?: string;
  url?: string;
  createdAt?: string;
  updatedAt?: string;
  author?: string;
  stocks?: { name?: string }[];
};
const SOURCE = "Benzinga";
const BASE = "https://api.benzinga.com/api/v2";

export function benzingaProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          const answer = await fetchJson<BenzingaArticle[] | { data?: BenzingaArticle[] }>(
            `${BASE}/news?${queryString({
              symbols: query.symbol ? plainTicker(query.symbol) : undefined,
              pageSize: query.limit,
              page: query.cursor ? Number(query.cursor) : 1,
              dateFrom: query.since,
              dateTo: query.until,
            })}`,
            {
              source: SOURCE,
              init: {
                headers: {
                  Authorization: options.apiKey,
                  Accept: "application/json",
                },
              },
              ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
            },
          );
          const rows = Array.isArray(answer) ? answer : (answer.data ?? []);
          return {
            articles: rows.slice(0, query.limit).map((item, index) => ({
              id: item.id ? String(item.id) : (text(item.url) ?? `benzinga:${index}`),
              title: text(item.title),
              publisher: text(item.author) ?? SOURCE,
              url: text(item.url),
              published_at: text(item.createdAt ?? item.updatedAt),
              time_kind: "publication",
              annotations: { summary: text(item.teaser) },
            })),
            next_cursor: null,
          };
        },
      },
    },
  };
}
