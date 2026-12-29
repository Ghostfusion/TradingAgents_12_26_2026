// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Cboe CDN adapter: VIX/VIX9D/VIX3M daily closes for the volatility market view. */
import type { DataProvider, MarketView } from "../capabilities.js";
import { DataError } from "../errors.js";
import { fetchText, num } from "./util.js";

const SOURCE = "Cboe";
const DEFAULT_BASE = "https://cdn.cboe.com/api/global/us_indices/daily_prices";

type CsvRow = {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
};

function latestCsv(text: string): CsvRow | null {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return null;
  const values = lines.at(-1)?.split(",");
  if (!values || values.length < 5) return null;
  return {
    date: values[0] ?? "",
    open: num(values[1]),
    high: num(values[2]),
    low: num(values[3]),
    close: num(values[4]),
  };
}

export function cboeProvider(options: { baseUrl?: string; timeoutMs?: number } = {}): DataProvider {
  const base = options.baseUrl ?? DEFAULT_BASE;
  return {
    name: SOURCE,
    capabilities: {
      markets: {
        async view(view): Promise<MarketView> {
          if (view !== "volatility") {
            throw new DataError("unsupported", `Cboe does not serve the ${view} market view.`, {
              source: SOURCE,
            });
          }
          const files: [string, string][] = [
            ["vix", "VIX_History.csv"],
            ["vix9d", "VIX9D_History.csv"],
            ["vix3m", "VIX3M_History.csv"],
          ];
          const rows = await Promise.all(
            files.map(async ([name, file]) => {
              const csv = await fetchText(`${base}/${file}`, {
                source: SOURCE,
                ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
              });
              const latest = latestCsv(csv);
              return latest ? { index: name, ...latest } : null;
            }),
          );
          const present = rows.filter((row): row is NonNullable<typeof row> => row !== null);
          if (!present.length) {
            throw new DataError("no_data", "Cboe returned no volatility history.", { source: SOURCE });
          }
          const vix9d = present.find((row) => row.index === "vix9d")?.close ?? null;
          const vix3m = present.find((row) => row.index === "vix3m")?.close ?? null;
          return {
            rows: present,
            summary: {
              vix9d,
              vix3m,
              term_spread: vix9d !== null && vix3m !== null ? vix3m - vix9d : null,
            },
            missing: [],
            coverage: { requested: 3, measured: present.length, byReason: [] },
            through: present.reduce<string | null>(
              (max, row) => (!max || row.date > max ? row.date : max),
              null,
            ),
            stale: null,
            more: false,
          };
        },
      },
    },
  };
}
