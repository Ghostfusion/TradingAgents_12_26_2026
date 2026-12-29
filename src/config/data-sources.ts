// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Credentials and endpoints for the optional market-data/news providers. Everything here comes from
 * the process environment (including values loaded from `.env`), never from a committed file.
 */
export type DataSourceSettings = {
  eodhdKey?: string;
  finnhubKey?: string;
  alphaVantageKey?: string;
  tiingoKey?: string;
  fmpKey?: string;
  fredKey?: string;
  massiveKey?: string;
  twelveDataKey?: string;
  stockDataKey?: string;
  newsApiKey?: string;
  benzingaKey?: string;
  adanosKey?: string;
  stocktwitsToken?: string;
  stocktwitsBaseUrl?: string;
  pdufaBaseUrl?: string;
  gdeltBaseUrl?: string;
  wikipediaApiUrl?: string;
  cboeBaseUrl?: string;
  moomooHost?: string;
  moomooPort?: number;
  moomooAutostart?: boolean;
  moomooAccount?: string;
  moomooOpenDPath?: string;
  publicSourceTimeoutMs?: number;
};

const value = (env: NodeJS.ProcessEnv, name: string): string | undefined => {
  const v = env[name];
  if (v === undefined || v.trim() === "") return undefined;
  return v.trim();
};

/** Resolve the optional data-source settings from the environment. */
export function loadDataSources(env: NodeJS.ProcessEnv = process.env): DataSourceSettings {
  const settings: DataSourceSettings = {};
  const strings: [keyof DataSourceSettings, string][] = [
    ["eodhdKey", "EODHD_API_KEY"],
    ["finnhubKey", "FINNHUB_API_KEY"],
    ["alphaVantageKey", "ALPHAVANTAGE_API_KEY"],
    ["tiingoKey", "TIINGO_API_KEY"],
    ["fmpKey", "FMP_API_KEY"],
    ["fredKey", "FRED_API_KEY"],
    ["massiveKey", "MASSIVE_API_KEY"],
    ["twelveDataKey", "TWELVEDATA_API_KEY"],
    ["stockDataKey", "STOCKDATA_API_KEY"],
    ["newsApiKey", "NEWSAPI_API_KEY"],
    ["benzingaKey", "BENZINGA_API_KEY"],
    ["adanosKey", "ADANOS_API_KEY"],
    ["stocktwitsToken", "STOCKTWITS_ACCESS_TOKEN"],
    ["stocktwitsBaseUrl", "STOCKTWITS_BASE_URL"],
    ["pdufaBaseUrl", "PDUFA_BASE_URL"],
    ["gdeltBaseUrl", "GDELT_BASE_URL"],
    ["wikipediaApiUrl", "WIKIPEDIA_API_URL"],
    ["cboeBaseUrl", "CBOE_BASE_URL"],
    ["moomooHost", "MOOMOO_HOST"],
    ["moomooAccount", "MOOMOO_ACCOUNT"],
    ["moomooOpenDPath", "MOOMOO_OPEND_PATH"],
  ];
  for (const [key, variable] of strings) {
    const v = value(env, variable);
    if (v) (settings as Record<string, unknown>)[key] = v;
  }
  const port = Number(value(env, "MOOMOO_PORT") ?? 11111);
  if (Number.isFinite(port) && port > 0) settings.moomooPort = port;
  if (value(env, "MOOMOO_AUTOSTART")?.toLowerCase() === "true") settings.moomooAutostart = true;
  const timeout = Number(value(env, "PUBLIC_SOURCE_TIMEOUT_S") ?? 25);
  if (Number.isFinite(timeout) && timeout > 0) settings.publicSourceTimeoutMs = timeout * 1000;
  return settings;
}

/** Every provider credential, for keeping them out of model-facing error text. */
export function dataSourceSecrets(settings: DataSourceSettings): string[] {
  return [
    settings.eodhdKey,
    settings.finnhubKey,
    settings.alphaVantageKey,
    settings.tiingoKey,
    settings.fmpKey,
    settings.fredKey,
    settings.massiveKey,
    settings.twelveDataKey,
    settings.stockDataKey,
    settings.newsApiKey,
    settings.benzingaKey,
    settings.adanosKey,
    settings.stocktwitsToken,
  ].filter((value): value is string => Boolean(value));
}
