// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Alpha Vantage adapter: quotes, daily bars, profile, financial statements and news sentiment. */
import type { DailyBars, DataProvider, Quote } from "../capabilities.js";
import { DataError } from "../errors.js";
import { dateOnly, fetchJson, num, plainTicker, queryString, text } from "./util.js";

const SOURCE = "Alpha Vantage";
const BASE = "https://www.alphavantage.co/query";

function check(answer: Record<string, unknown>): void {
  const problem = answer.Note ?? answer.Information ?? answer["Error Message"];
  if (typeof problem === "string") {
    throw new DataError(
      /rate|frequency|call/i.test(problem) ? "rate_limited" : "unavailable",
      `${SOURCE}: ${problem}`,
      {
        source: SOURCE,
      },
    );
  }
}

function timeSeries(rows: Record<string, Record<string, string>>): DailyBars["bars"] {
  return Object.entries(rows)
    .map(([date, row]) => ({
      date,
      open: num(row["1. open"]),
      high: num(row["2. high"]),
      low: num(row["3. low"]),
      close: num(row["4. close"]),
      volume: num(row["5. volume"]),
      revision: date < new Date().toISOString().slice(0, 10) ? ("final" as const) : ("provisional" as const),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function alphaVantageProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  const get = <T extends Record<string, unknown>>(params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}?${queryString({ ...params, apikey: options.apiKey })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });
  const quote = async (instrument: string): Promise<Quote> => {
    const answer = await get<Record<string, unknown>>({
      function: "GLOBAL_QUOTE",
      symbol: plainTicker(instrument),
    });
    check(answer);
    const row = (answer["Global Quote"] ?? {}) as Record<string, string>;
    return {
      instrument: { key: instrument },
      price: num(row["05. price"]),
      price_time: text(row["07. latest trading day"]),
      session_date: text(row["07. latest trading day"]),
      previous_close: num(row["08. previous close"]),
      change: num(row["09. change"]),
      change_percent: num(String(row["10. change percent"] ?? "").replace("%", "")),
      day: {
        open: num(row["02. open"]),
        high: num(row["03. high"]),
        low: num(row["04. low"]),
        volume: num(row["06. volume"]),
      },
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
          const answer = await get<Record<string, unknown>>({
            function: "TIME_SERIES_DAILY",
            symbol: plainTicker(instrument),
            outputsize: "full",
            datatype: "json",
          });
          check(answer);
          const raw = (answer["Time Series (Daily)"] ?? {}) as Record<string, Record<string, string>>;
          const bars = timeSeries(raw).filter((bar) => bar.date >= window.from && bar.date <= window.to);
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
      profiles: {
        async profile(instrument) {
          const answer = await get<Record<string, unknown>>({
            function: "OVERVIEW",
            symbol: plainTicker(instrument),
          });
          check(answer);
          return {
            instrument: { key: instrument, name: text(answer.Name) },
            sector: text(answer.Sector),
            industry: text(answer.Industry),
            country: text(answer.Country),
            financial_currency: text(answer.Currency),
            market_cap: num(answer.MarketCapitalization),
            pe_ratio: num(answer.PERatio),
            forward_pe: num(answer.ForwardPE),
            price_to_book: num(answer.PriceToBookRatio),
            price_to_sales: num(answer.PriceToSalesRatioTTM),
            profit_margin: num(answer.ProfitMargin),
            operating_margin: num(answer.OperatingMarginTTM),
            return_on_assets: num(answer.ReturnOnAssetsTTM),
            return_on_equity: num(answer.ReturnOnEquityTTM),
            revenue_growth: num(answer.RevenueGrowthYOY),
            earnings_growth: num(answer.EarningsGrowth),
            dividend_yield: num(answer.DividendYield),
            beta: num(answer.Beta),
            shares_outstanding: num(answer.SharesOutstanding),
            website: text(answer.OfficialSite),
            description: text(answer.Description),
            employees: num(answer.FullTimeEmployees),
          };
        },
      },
      news: {
        async articles(query) {
          const answer = await get<Record<string, unknown>>({
            function: "NEWS_SENTIMENT",
            tickers: query.symbol ? plainTicker(query.symbol) : undefined,
            topics: query.topic,
            time_from: query.since ? `${query.since.replaceAll("-", "")}T0000` : undefined,
            time_to: query.until ? `${query.until.replaceAll("-", "")}T2359` : undefined,
            limit: Math.min(50, query.limit),
          });
          check(answer);
          const feed = (answer.feed ?? []) as Record<string, unknown>[];
          return {
            articles: feed.map((article, index) => ({
              id: text(article.url) ?? `alphavantage:${index}`,
              title: text(article.title),
              publisher: text(article.source),
              url: text(article.url),
              published_at: text(article.time_published),
              time_kind: "publication",
              annotations: {
                summary: text(article.summary),
                sentiment: text(article.overall_sentiment_label)?.toLowerCase() ?? null,
              },
            })),
            next_cursor: null,
          };
        },
      },
      statements: {
        async statement(symbol, query) {
          const fn =
            query.statement === "income_statement"
              ? "INCOME_STATEMENT"
              : query.statement === "balance_sheet"
                ? "BALANCE_SHEET"
                : "CASH_FLOW";
          const answer = await get<Record<string, unknown>>({ function: fn, symbol: plainTicker(symbol) });
          check(answer);
          const key = query.periodType === "annual" ? "annualReports" : "quarterlyReports";
          const reports = (answer[key] ?? []) as Record<string, string>[];
          const periods = reports.slice(0, query.limit).map((report) => {
            const periodEnd = dateOnly(report.fiscalDateEnding) ?? "";
            const lines = Object.entries(report)
              .filter(([name]) => !["fiscalDateEnding", "reportedCurrency"].includes(name))
              .map(([line, value]) => ({
                line,
                value: num(value),
                unit: text(report.reportedCurrency),
                period_start: null,
              }));
            return { period_end: periodEnd, lines };
          });
          return { instrument: { key: symbol }, periods, registrants: [], next_cursor: null };
        },
      },
    },
  };
}
