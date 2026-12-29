// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Wikipedia adapter for the point-in-time S&P 500 constituent list. */
import type { DataProvider } from "../capabilities.js";
import { fetchJson, queryString, text } from "./util.js";

const SOURCE = "Wikipedia";
const DEFAULT_URL = "https://en.wikipedia.org/w/api.php";

type ParseAnswer = { parse?: { wikitext?: { "*": string } } };

export function wikipediaProvider(options: { apiUrl?: string; timeoutMs?: number } = {}): DataProvider {
  const apiUrl = options.apiUrl ?? DEFAULT_URL;
  let rows: Promise<{ symbol: string; name: string }[]> | undefined;
  const load = () => {
    rows ??= (async () => {
      const answer = await fetchJson<ParseAnswer>(
        `${apiUrl}?${queryString({
          action: "parse",
          page: "List of S&P 500 companies",
          prop: "wikitext",
          format: "json",
        })}`,
        { source: SOURCE, ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}) },
      );
      const wikitext = answer.parse?.wikitext?.["*"] ?? "";
      const found: { symbol: string; name: string }[] = [];
      const pattern = /\|\|\s*\{\{[^|}]*Symbol\|([A-Z0-9.]+)\}\}\s*\n\|\|\s*\[\[([^\]|]+)/g;
      for (const match of wikitext.matchAll(pattern)) {
        if (!match[1]) continue;
        found.push({ symbol: match[1], name: text(match[2]) ?? match[1] });
      }
      return found;
    })();
    return rows;
  };
  return {
    name: SOURCE,
    capabilities: {
      instruments: {
        async search(query) {
          const needle = query.trim().toLowerCase();
          return (await load())
            .filter(
              (item) =>
                !needle ||
                item.symbol.toLowerCase().includes(needle) ||
                item.name.toLowerCase().includes(needle),
            )
            .slice(0, 10)
            .map((item) => ({
              key: item.symbol,
              name: item.name,
              type: "stock",
              serves: ["quotes", "priceHistory", "instruments"],
            }));
        },
      },
    },
  };
}
