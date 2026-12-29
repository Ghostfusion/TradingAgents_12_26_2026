// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * EODHD adapter. The basic subscription serves real-time quotes, EOD bars, dividends/splits,
 * ticker-scoped news and the exchange symbol list. The paid fundamentals endpoint is intentionally
 * not called unless the key has access; its failure falls through to the other providers.
 */
import type {
  ArticleDetail,
  Capability,
  DailyBars,
  DataProvider,
  Instrument,
  InstrumentMatch,
  News,
  Quote,
  QuoteBatch,
} from "../capabilities.js";
import { DataError } from "../errors.js";
import { dateOnly, eodhdSymbol, fetchJson, num, plainTicker, queryString, text } from "./util.js";

type EodhdQuote = {
  code?: string;
  timestamp?: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  previousClose?: number;
  change?: number;
  change_p?: number;
};
type EodhdBar = {
  date?: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  adjusted_close?: number;
  volume?: number;
};
type EodhdNews = {
  date?: string;
  title?: string;
  content?: string;
  link?: string;
  source?: string;
  sentiment?: { polarity?: number };
  symbols?: string[];
};
type EodhdDividend = {
  date?: string;
  value?: number;
  unadjustedValue?: number;
  currency?: string;
};
type EodhdSplit = { date?: string; split?: string };
type EodhdInstrument = {
  Code?: string;
  Name?: string;
  Exchange?: string;
  Currency?: string;
  Type?: string;
};

type Article = {
  id: string;
  title: string | null;
  publisher: string | null;
  url: string | null;
  published_at: string | null;
  time_kind: string | null;
  annotations: { summary: string | null; sentiment: string | null };
};

type CorporateActionRow = {
  ex_date: string;
  action_type: string;
  value: number | null;
  unit: string | null;
  revised: boolean;
};

export type EodhdOptions = {
  apiKey: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
};
const SOURCE = "EODHD";
const BASE = "https://eodhd.com/api";

function asInstrument(code: string): Instrument {
  return { key: code, name: null };
}

function quoteOf(raw: EodhdQuote, instrument: string): Quote {
  const price = num(raw.close);
  const previous = num(raw.previousClose);
  return {
    instrument: asInstrument(instrument),
    price,
    price_time: raw.timestamp ? new Date(raw.timestamp * 1000).toISOString() : null,
    session_date: raw.timestamp ? new Date(raw.timestamp * 1000).toISOString().slice(0, 10) : null,
    previous_close: previous,
    change: num(raw.change),
    change_percent: num(raw.change_p),
    day: {
      open: num(raw.open),
      high: num(raw.high),
      low: num(raw.low),
      volume: num(raw.volume),
    },
    market_cap: null,
  };
}

function hashId(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function articleId(item: EodhdNews, index: number): string {
  return `eodhd:${hashId(item.link ?? `${item.date ?? "unknown"}:${item.title ?? index}`)}`;
}

function newsOf(item: EodhdNews, index: number): Article {
  const polarity = num(item.sentiment?.polarity);
  const sentiment =
    polarity === null ? null : polarity > 0.2 ? "bullish" : polarity < -0.2 ? "bearish" : "neutral";
  const id = articleId(item, index);
  return {
    id,
    title: text(item.title),
    publisher: text(item.source) ?? SOURCE,
    url: text(item.link),
    published_at: text(item.date),
    time_kind: "publication",
    annotations: {
      summary: item.content ? text(item.content.slice(0, 600)) : null,
      sentiment,
    },
  };
}

export function eodhdProvider(options: EodhdOptions): DataProvider {
  const source = SOURCE;
  const token = options.apiKey;
  const timeoutMs = options.timeoutMs;
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, api_token: token, fmt: "json" })}`, {
      source,
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
    });
  const articlesById = new Map<string, EodhdNews>();

  let symbols: Promise<EodhdInstrument[]> | undefined;
  const loadSymbols = () => {
    symbols ??= get<EodhdInstrument[]>("/exchange-symbol-list/US", {});
    return symbols;
  };

  const quote = async (instrument: string): Promise<Quote> => {
    const raw = await get<EodhdQuote>(`/real-time/${encodeURIComponent(eodhdSymbol(instrument))}`, {});
    const answer = Array.isArray(raw) ? raw[0] : raw;
    if (!answer || num(answer.close) === null) {
      throw new DataError("no_data", `${SOURCE} has no quote for ${plainTicker(instrument)}.`, {
        source,
      });
    }
    return quoteOf(answer, instrument);
  };

  const daily = async (instrument: string, window: { from: string; to: string }): Promise<DailyBars> => {
    const rows = await get<EodhdBar[]>(`/eod/${encodeURIComponent(eodhdSymbol(instrument))}`, {
      from: window.from,
      to: window.to,
    });
    const bars = rows
      .map((row) => ({
        date: dateOnly(row.date) ?? "",
        open: num(row.open),
        high: num(row.high),
        low: num(row.low),
        close: num(row.adjusted_close ?? row.close),
        volume: num(row.volume),
        revision:
          (dateOnly(row.date) ?? "") < new Date().toISOString().slice(0, 10)
            ? ("final" as const)
            : ("provisional" as const),
      }))
      .filter((bar) => bar.date)
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      instrument: asInstrument(instrument),
      price_basis: "adjusted close when available",
      bars,
      coverage: {
        from: bars[0]?.date ?? null,
        through: bars.at(-1)?.date ?? null,
        complete: true,
        missing_sessions: 0,
      },
      earlier_end: null,
    };
  };

  const corporateActions = async (instrument: string) => {
    const sym = encodeURIComponent(eodhdSymbol(instrument));
    const [dividends, splits] = await Promise.allSettled([
      get<EodhdDividend[]>(`/div/${sym}`, {}),
      get<EodhdSplit[]>(`/splits/${sym}`, {}),
    ]);
    if (dividends.status === "rejected" && splits.status === "rejected") throw dividends.reason;
    const actions: CorporateActionRow[] = [
      ...(dividends.status === "fulfilled"
        ? dividends.value.map((item) => ({
            ex_date: dateOnly(item.date) ?? "",
            action_type: "dividend",
            value: num(item.value ?? item.unadjustedValue),
            unit: "currency per share",
            revised: false,
          }))
        : []),
      ...(splits.status === "fulfilled"
        ? splits.value.map((item) => {
            const [to, from] = String(item.split ?? "")
              .split("/")
              .map(Number);
            return {
              ex_date: dateOnly(item.date) ?? "",
              action_type: "split",
              value: to && from ? to / from : null,
              unit: "ratio",
              revised: false,
            };
          })
        : []),
    ].filter((action) => action.ex_date);
    return {
      instrument: asInstrument(instrument),
      actions: actions.sort((a, b) => b.ex_date.localeCompare(a.ex_date)),
      through: actions.reduce<string | null>(
        (max, action) => (!max || action.ex_date > max ? action.ex_date : max),
        null,
      ),
      stale: false,
    };
  };

  const articles = async (query: Parameters<News["articles"]>[0]) => {
    const rows = await get<EodhdNews[]>("/news", {
      s: query.symbol ? eodhdSymbol(query.symbol) : undefined,
      from: query.since,
      to: query.until,
      limit: query.limit,
      offset: query.cursor ? Number(query.cursor) : undefined,
    });
    const page = rows.slice(0, query.limit);
    for (const [index, item] of page.entries()) {
      articlesById.set(articleId(item, index), item);
    }
    return {
      articles: page.map(newsOf),
      next_cursor: rows.length >= query.limit ? String((Number(query.cursor ?? 0) || 0) + query.limit) : null,
    };
  };

  const article = async (id: string): Promise<ArticleDetail> => {
    const item = articlesById.get(id);
    if (!item) {
      throw new DataError("no_data", `${SOURCE} has no article with id ${id}; list news first.`, {
        source,
      });
    }
    const base = newsOf(item, 0);
    const content = text(item.content) ?? "";
    return {
      ...base,
      available_at: text(item.date),
      word_count: content ? content.split(/\s+/).filter(Boolean).length : null,
      topics: [],
      instruments: item.symbols ?? [],
      events: [],
      figures: [],
      quotations: [],
    };
  };

  const search: NonNullable<NonNullable<DataProvider["capabilities"]["instruments"]>["search"]> = async (
    query,
    kind,
  ) => {
    const all = await loadSymbols();
    const needle = query.trim().toLowerCase();
    const matches: InstrumentMatch[] = all
      .filter((item) => {
        const code = String(item.Code ?? "").toLowerCase();
        const name = String(item.Name ?? "").toLowerCase();
        const match = !needle || code.includes(needle) || name.includes(needle);
        const type = String(item.Type ?? "").toLowerCase();
        const typeMatch = !kind || type.includes(kind.toLowerCase());
        return match && typeMatch;
      })
      .slice(0, 10)
      .map((item) => ({
        key: String(item.Code ?? ""),
        name: text(item.Name),
        type: text(item.Type)?.toLowerCase() ?? null,
        serves: ["quotes", "priceHistory", "news", "corporateActions", "instruments"] as Capability[],
      }));
    return matches;
  };

  return {
    name: source,
    capabilities: {
      quotes: {
        quote,
        async many(instruments): Promise<QuoteBatch> {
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
      priceHistory: { daily },
      news: { articles, article },
      corporateActions: { list: corporateActions },
      instruments: { search },
    },
  };
}
