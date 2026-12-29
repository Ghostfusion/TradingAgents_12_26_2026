// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Massive (Polygon-compatible) adapter for adjusted daily aggregate bars. */
import type { DailyBars, DataProvider } from "../capabilities.js";
import { dateOnly, fetchJson, num, plainTicker, queryString } from "./util.js";

type Aggregate = { t?: number; o?: number; h?: number; l?: number; c?: number; v?: number };
const SOURCE = "Massive";
const BASE = "https://api.massive.com";

export function massiveProvider(options: { apiKey: string; timeoutMs?: number }): DataProvider {
  return {
    name: SOURCE,
    capabilities: {
      priceHistory: {
        async daily(instrument, window): Promise<DailyBars> {
          const answer = await fetchJson<{ results?: Aggregate[] }>(
            `${BASE}/v2/aggs/ticker/${encodeURIComponent(plainTicker(instrument))}/range/1/day/${window.from}/${window.to}?${queryString(
              {
                adjusted: "true",
                sort: "asc",
                limit: 5000,
                apiKey: options.apiKey,
              },
            )}`,
            {
              source: SOURCE,
              ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
            },
          );
          const bars = (answer.results ?? [])
            .map((row) => {
              const date = row.t ? (dateOnly(new Date(row.t).toISOString()) ?? "") : "";
              return {
                date,
                open: num(row.o),
                high: num(row.h),
                low: num(row.l),
                close: num(row.c),
                volume: num(row.v),
                revision:
                  date < new Date().toISOString().slice(0, 10)
                    ? ("final" as const)
                    : ("provisional" as const),
              };
            })
            .filter((bar) => bar.date)
            .sort((a, b) => a.date.localeCompare(b.date));
          return {
            instrument: { key: instrument },
            price_basis: "adjusted",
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
    },
  };
}
