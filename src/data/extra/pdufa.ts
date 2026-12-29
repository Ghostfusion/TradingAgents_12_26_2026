// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** pdufa.bio adapter: FDA decisions, trial readouts, advisory committees and conferences. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, plainTicker, queryString, text } from "./util.js";

type PdufaEvent = {
  id?: string;
  ticker?: string;
  company?: string;
  date?: string;
  name?: string;
  type?: string;
  status?: string;
  indication?: string;
  url?: string;
};
const SOURCE = "pdufa.bio";
const DEFAULT_BASE = "https://www.pdufa.bio/api/v1";

export function pdufaProvider(options: { baseUrl?: string; timeoutMs?: number } = {}): DataProvider {
  const base = options.baseUrl ?? DEFAULT_BASE;
  return {
    name: SOURCE,
    capabilities: {
      news: {
        async articles(query) {
          const symbol = query.symbol ? plainTicker(query.symbol) : undefined;
          const answer = await fetchJson<{ data?: PdufaEvent[] }>(
            `${base}/events?${queryString({
              ticker: symbol,
              limit: query.limit,
            })}`,
            { source: SOURCE, ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}) },
          );
          return {
            articles: (answer.data ?? []).slice(0, query.limit).map((event, index) => {
              const subject = event.name ?? event.id ?? `catalyst ${index + 1}`;
              return {
                id: text(event.id) ?? `pdufa:${event.ticker ?? ""}:${event.date ?? ""}:${index}`,
                title: `${event.type ?? "FDA catalyst"}: ${subject}${event.ticker ? ` (${event.ticker})` : ""}`,
                publisher: SOURCE,
                url: text(event.url),
                published_at: text(event.date),
                time_kind: "event",
                annotations: {
                  summary:
                    [event.company, event.indication, event.status].filter(Boolean).join(" — ") || null,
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
