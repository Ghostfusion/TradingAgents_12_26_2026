// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** FRED adapter: economic series search and observations. */
import type { DataProvider, SeriesMeta, SeriesObservations } from "../capabilities.js";
import { fetchJson, num, queryString, text } from "./util.js";

type FredSeries = {
  id: string;
  title?: string;
  frequency?: string;
  seasonal_adjustment?: string;
  units?: string;
  observation_start?: string;
  observation_end?: string;
};
type FredObservations = {
  observations?: { date: string; value: string; realtime_start?: string }[];
};
const SOURCE = "FRED";
const BASE = "https://api.stlouisfed.org/fred";

export type FredOptions = { apiKey: string; timeoutMs?: number };

export function fredProvider(options: FredOptions): DataProvider {
  const get = <T>(path: string, params: Record<string, string | number | undefined>) =>
    fetchJson<T>(`${BASE}${path}?${queryString({ ...params, api_key: options.apiKey, file_type: "json" })}`, {
      source: SOURCE,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

  const meta = (series: FredSeries): SeriesMeta => ({
    key: series.id,
    name: series.title ?? series.id,
    frequency: text(series.frequency),
    seasonal_adjustment: text(series.seasonal_adjustment),
    unit: { kind: text(series.units) },
    as_published: {
      unit: text(series.units),
      frequency: text(series.frequency),
      seasonal_adjustment: text(series.seasonal_adjustment),
    },
  });

  return {
    name: SOURCE,
    capabilities: {
      macroSeries: {
        async search(query) {
          const answer = await get<{ seriess?: FredSeries[] }>("/series/search", {
            search_text: query,
            limit: 20,
            order_by: "search_rank",
            sort_order: "desc",
          });
          return (answer.seriess ?? []).map(meta);
        },
        async observations(symbol, query): Promise<SeriesObservations> {
          const answer = await get<FredObservations>("/series/observations", {
            series_id: symbol,
            limit: query.limit,
            observation_end: query.end,
            sort_order: "desc",
          });
          const observations = (answer.observations ?? [])
            .map((row) => ({
              value: row.value === "." ? null : num(row.value),
              status: row.value === "." ? "missing" : null,
              known_from: text(row.realtime_start),
              evidence: null,
              period: { kind: "date", start: row.date, label: row.date },
            }))
            .sort((a, b) => a.period.start.localeCompare(b.period.start));
          return {
            series: {
              key: symbol,
              name: symbol,
            },
            coverage: {
              complete_reason: observations.length ? null : "no_observations",
            },
            observations,
          };
        },
      },
    },
  };
}
