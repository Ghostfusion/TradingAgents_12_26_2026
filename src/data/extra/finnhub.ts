// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Finnhub adapter: quotes, profiles, company news, insider trades and instrument search. */
import type { DataProvider, Quote } from "../capabilities.js";
import { fetchJson, num, plainTicker, queryString, text, unixIso } from "./util.js";

type FinnhubQuote = {
  c?: number;
  d?: number;
  dp?: number;
  h?: number;
  l?: number;
  o?: number;
  pc?: number;
  t?: number;
};
type FinnhubProfile = {
  ticker?: string;
  name?: string;
  country?: string;
  currency?: string;
  exchange?: string;
  finnhubIndustry?: string;
  marketCapitalization?: number;
  shareOutstanding?: number;
  weburl?: string;
};
type FinnhubNews = {
  id?: number;
  headline?: string;
  datetime?: number;
  source?: string;
  url?: string;
  summary?: string;
};
type FinnhubInsider = {
  name?: string;
  share?: number;
  change?: number;
  filingDate?: string;
  transactionDate?: string;
  transactionCode?: string;
  transactionPrice?: number;
  id?: string;
};
const SOURCE = "Finnhub";
const BASE = "https://finnhub.io/api/v1";

export function finnhubProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, token: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });
  const quote = async (instrument: string): Promise<Quote> => {
    const raw = await get<FinnhubQuote>("/quote", { symbol: plainTicker(instrument) });
    const price = num(raw.c);
    const previous = num(raw.pc);
    return {
      instrument: { key: instrument },
      price,
      price_time: unixIso(raw.t),
      session_date: unixIso(raw.t)?.slice(0, 10) ?? null,
      previous_close: previous,
      change: num(raw.d),
      change_percent: num(raw.dp),
      day: { open: num(raw.o), high: num(raw.h), low: num(raw.l) },
      market_cap: null,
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
      profiles: {
        async profile(instrument) {
          const raw = await get<FinnhubProfile>("/stock/profile2", { symbol: plainTicker(instrument) });
          return {
            instrument: { key: instrument, name: text(raw.name) },
            country: text(raw.country),
            financial_currency: text(raw.currency),
            industry: text(raw.finnhubIndustry),
            market_cap:
              num(raw.marketCapitalization) === null
                ? null
                : (num(raw.marketCapitalization) as number) * 1_000_000,
            shares_outstanding:
              num(raw.shareOutstanding) === null ? null : (num(raw.shareOutstanding) as number) * 1_000_000,
            website: text(raw.weburl),
          };
        },
      },
      news: {
        async articles(query) {
          if (!query.symbol) return { articles: [], next_cursor: null };
          const until = query.until ?? new Date().toISOString().slice(0, 10);
          const since = query.since ?? new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
          const rows = await get<FinnhubNews[]>("/company-news", {
            symbol: plainTicker(query.symbol),
            from: since,
            to: until,
          });
          return {
            articles: rows.slice(0, query.limit).map((item, index) => ({
              id: item.id ? String(item.id) : (item.url ?? `finnhub:${index}`),
              title: text(item.headline),
              publisher: text(item.source),
              url: text(item.url),
              published_at: unixIso(item.datetime),
              time_kind: "publication",
              annotations: { summary: text(item.summary) },
            })),
            next_cursor: null,
          };
        },
      },
      ownership: {
        async transactions(symbol) {
          const answer = await get<{ data?: FinnhubInsider[] }>("/stock/insider-transactions", {
            symbol: plainTicker(symbol),
          });
          const rows = answer.data ?? [];
          return {
            instrument: { key: symbol },
            filings: rows.flatMap((item) =>
              item.id ? [{ accession: item.id, form: "Form 4", accepted_at: text(item.filingDate) }] : [],
            ),
            coverage: null,
            data: rows.map((item) => ({
              accession: item.id ?? "",
              transaction_date: text(item.transactionDate),
              code: text(item.transactionCode),
              shares: num(item.change),
              price: num(item.transactionPrice),
              acquired_disposed: (num(item.change) ?? 0) < 0 ? "disposed" : "acquired",
            })),
            next_cursor: null,
          };
        },
      },
      instruments: {
        async search(query) {
          const answer = await get<{ result?: { symbol?: string; description?: string; type?: string }[] }>(
            "/search",
            {
              q: query,
            },
          );
          return (answer.result ?? []).slice(0, 10).map((item) => ({
            key: item.symbol ?? "",
            name: text(item.description),
            type: text(item.type)?.toLowerCase() ?? null,
            serves: ["quotes", "profiles", "news", "ownership", "instruments"],
          }));
        },
      },
    },
  };
}
