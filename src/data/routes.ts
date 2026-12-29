// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The one place that says which providers serve each capability, in order. The paid/keyed
 * market-data services come first, then the free services, then Tauric as the broad fallback, and
 * Yahoo last for the two capabilities it can answer.
 */
import type { Capability } from "./capabilities.js";

export type ProviderName =
  | "eodhd"
  | "moomoo"
  | "finnhub"
  | "alphavantage"
  | "tiingo"
  | "fmp"
  | "fred"
  | "massive"
  | "twelvedata"
  | "stockdata"
  | "newsapi"
  | "benzinga"
  | "adanos"
  | "cboe"
  | "stocktwits"
  | "pdufa"
  | "gdelt"
  | "wikipedia"
  | "tauric"
  | "yahoo"
  | "polymarket";

export const ROUTES: { readonly [Name in Capability]: readonly ProviderName[] } = {
  quotes: [
    "eodhd",
    "moomoo",
    "finnhub",
    "alphavantage",
    "tiingo",
    "twelvedata",
    "stockdata",
    "fmp",
    "tauric",
    "yahoo",
  ],
  priceHistory: [
    "eodhd",
    "moomoo",
    "tiingo",
    "massive",
    "twelvedata",
    "stockdata",
    "alphavantage",
    "fmp",
    "tauric",
    "yahoo",
  ],
  statements: ["moomoo", "alphavantage", "tiingo", "fmp", "twelvedata", "tauric"],
  filings: ["tauric"],
  news: [
    "eodhd",
    "moomoo",
    "benzinga",
    "finnhub",
    "newsapi",
    "gdelt",
    "stocktwits",
    "adanos",
    "pdufa",
    "alphavantage",
    "fmp",
    "stockdata",
    "tauric",
  ],
  profiles: ["moomoo", "finnhub", "alphavantage", "fmp", "twelvedata", "tauric"],
  ownership: ["moomoo", "finnhub", "tauric"],
  corporateActions: ["eodhd", "moomoo", "tauric"],
  syntheses: ["tauric"],
  crossSections: ["tauric"],
  technicals: ["tauric"],
  macroSeries: ["fred", "tauric"],
  instruments: ["eodhd", "moomoo", "finnhub", "adanos", "wikipedia", "tauric"],
  markets: ["cboe", "tauric"],
  predictionMarkets: ["polymarket"],
};
