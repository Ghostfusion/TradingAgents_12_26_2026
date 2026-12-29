// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** GDELT DOC 2.0 adapter: broad news article search. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type GdeltArticle = {
  url?: string;
  title?: string;
  seendate?: string;
  domain?: string;
  language?: string;
};
const SOURCE = "GDELT";
const DEFAULT_BASE = "https://api.gdeltproject.org/api/v2/doc/doc";

function seenIso(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z` : value;
}

export function gdeltProvider(options: { baseUrl?: string; timeoutMs?: number } = {}): DataProvider {
  const base = options.baseUrl ?? DEFAULT_BASE;
  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          const q = query.query ?? (query.symbol ? plainTicker(query.symbol) : "stock market");
          const answer = await fetchJson<{ articles?: GdeltArticle[] }>(
            `${base}?${queryString({
              query: q,
              mode: "artlist",
              format: "json",
              maxrecords: Math.min(250, Math.max(1, query.limit)),
              sort: "DateDesc",
              startdatetime: query.since ? `${query.since.replaceAll("-", "")}000000` : undefined,
              enddatetime: query.until ? `${query.until.replaceAll("-", "")}235959` : undefined,
            })}`,
            { source: SOURCE, ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}) },
          );
          return {
            articles: (answer.articles ?? []).map((article, index) => ({
              id: text(article.url) ?? `gdelt:${seenIso(article.seendate) ?? index}`,
              title: text(article.title),
              publisher: text(article.domain),
              url: text(article.url),
              published_at: seenIso(article.seendate),
              time_kind: "publication",
              annotations: null,
            })),
            next_cursor: null,
          };
        },
      },
    },
  };
}
