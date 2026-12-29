# Data providers

TradingAgents can use several market-data and news services in addition to Tauric. All are optional: a provider without a credential is skipped, and the next provider in the chain is tried. The final fallback for quotes and price history is Yahoo; Tauric is the broad fallback for the capabilities it serves.

## `.env` loading

The CLI reads provider variables from a `.env` file in the working directory when they are not already defined in the process environment. New values are loaded at startup, with process environment variables taking precedence.

Application settings (`TRADINGAGENTS_*`) are deliberately not loaded from `.env`. Continue to set those through the shell environment, the CLI flags, or `config.json`.

OpenRouter can be selected from `.env` with:

```dotenv
LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=...
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL_NAME=deepseek/deepseek-v4.1-flash-1214
```

`LLM_PROVIDER` and `OPENROUTER_MODEL_NAME` are combined as `openrouter/<model>`. `OPENROUTER_BASE_URL` is accepted for compatibility with OpenAI-compatible OpenRouter configurations; the built-in OpenRouter route uses its standard endpoint.

## Provider map

| Provider      | Environment variables                                                                            | Capabilities                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| EODHD         | `EODHD_API_KEY`                                                                                  | Quotes, daily price history, news, dividends/splits, instrument search                                                                          |
| Moomoo OpenD  | `MOOMOO_HOST`, `MOOMOO_PORT`, optional `MOOMOO_AUTOSTART`, `MOOMOO_ACCOUNT`, `MOOMOO_OPEND_PATH` | Quotes, daily price history, profiles, analyst consensus, financial statements, news, insider transactions, dividends/splits, instrument search |
| Finnhub       | `FINNHUB_API_KEY`                                                                                | Quotes, profiles, company news, insider transactions, instrument search                                                                         |
| Alpha Vantage | `ALPHAVANTAGE_API_KEY`                                                                           | Quotes, daily price history, profiles, news sentiment, financial statements                                                                     |
| Tiingo        | `TIINGO_API_KEY`                                                                                 | Quotes, daily price history, financial statements                                                                                               |
| FMP           | `FMP_API_KEY`                                                                                    | Quotes, daily price history, profiles, financial statements, news                                                                               |
| FRED          | `FRED_API_KEY`                                                                                   | Macro series search and observations                                                                                                            |
| Massive       | `MASSIVE_API_KEY`                                                                                | Adjusted daily price history                                                                                                                    |
| Twelve Data   | `TWELVEDATA_API_KEY`                                                                             | Quotes, daily price history, profiles, financial statements                                                                                     |
| StockData.org | `STOCKDATA_API_KEY`                                                                              | Quotes, daily price history, news                                                                                                               |
| NewsAPI       | `NEWSAPI_API_KEY`                                                                                | News articles                                                                                                                                   |
| Benzinga      | `BENZINGA_API_KEY`                                                                               | News articles                                                                                                                                   |
| Adanos        | `ADANOS_API_KEY`                                                                                 | Stock news sentiment and instrument search                                                                                                      |
| Cboe          | `CBOE_BASE_URL`                                                                                  | VIX/VIX9D/VIX3M volatility view                                                                                                                 |
| StockTwits    | `STOCKTWITS_BASE_URL`, optional `STOCKTWITS_ACCESS_TOKEN`                                        | Symbol discussion stream and sentiment labels                                                                                                   |
| pdufa.bio     | `PDUFA_BASE_URL`                                                                                 | FDA decisions and clinical trial catalyst news                                                                                                  |
| GDELT         | `GDELT_BASE_URL`                                                                                 | Broad news article search                                                                                                                       |
| Wikipedia     | `WIKIPEDIA_API_URL`                                                                              | Point-in-time S&P 500 constituent search                                                                                                        |
| Tauric        | `TAURIC_API_KEY`                                                                                 | Broad fallback for statements, filings, news, profiles, ownership, corporate actions, macro, instruments, markets, technicals and research      |
| Yahoo         | none                                                                                             | Last-resort quotes and daily price history                                                                                                      |
| Polymarket    | none                                                                                             | Prediction-market odds                                                                                                                          |

Optional `PUBLIC_SOURCE_TIMEOUT_S` sets the default HTTP timeout for the keyless and token-based adapters.

## Routing order

The order is defined in `src/data/routes.ts`. The keyed services come first, then public sources, then Tauric, then Yahoo.

| Capability         | Order                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Quotes             | EODHD, Moomoo, Finnhub, Alpha Vantage, Tiingo, Twelve Data, StockData, FMP, Tauric, Yahoo                              |
| Price history      | EODHD, Moomoo, Tiingo, Massive, Twelve Data, StockData, Alpha Vantage, FMP, Tauric, Yahoo                              |
| Statements         | Moomoo, Alpha Vantage, Tiingo, FMP, Twelve Data, Tauric                                                                |
| Filings            | Tauric                                                                                                                 |
| News               | EODHD, Moomoo, Benzinga, Finnhub, NewsAPI, GDELT, StockTwits, Adanos, pdufa.bio, Alpha Vantage, FMP, StockData, Tauric |
| Profiles           | Moomoo, Finnhub, Alpha Vantage, FMP, Twelve Data, Tauric                                                               |
| Ownership          | Moomoo, Finnhub, Tauric                                                                                                |
| Corporate actions  | EODHD, Moomoo, Tauric                                                                                                  |
| Macro series       | FRED, Tauric                                                                                                           |
| Instruments        | EODHD, Moomoo, Finnhub, Adanos, Wikipedia, Tauric                                                                      |
| Markets            | Cboe, Tauric                                                                                                           |
| Prediction markets | Polymarket                                                                                                             |

If a provider has no credential, does not implement the requested method, returns an auth/quota/rate-limit/availability error, or cannot answer for that instrument, the router continues to the next provider. A provider that answers with no data ends the chain, because that is an answer about the market rather than a transport failure.

## Moomoo OpenD

Moomoo uses the local OpenD gateway, not a public REST endpoint. Install and log in to OpenD once (with “remember password” enabled), then configure:

```dotenv
MOOMOO_HOST=172.19.208.1
MOOMOO_PORT=11111
MOOMOO_AUTOSTART=true
MOOMOO_ACCOUNT=...
MOOMOO_OPEND_PATH=C:\path\to\moomoo_OpenD.exe
```

The adapter invokes the official Python SDK (`futu-api`) through a local bridge. Install it in the active Python environment:

```bash
pip install futu-api
```

If `MOOMOO_AUTOSTART=true`, a connection failure starts OpenD with `-login_account=... -login_by_remember 1` and retries once. The password is never read or stored by TradingAgents.

## Safety notes

- Provider credentials are read from environment variables (or the ignored `.env` file), never committed.
- Known provider keys are included in the model-error scrubbing list.
- Do not set `TRADINGAGENTS_HOME` or other application settings in `.env`; their documented precedence is CLI flags, environment, then `config.json`.
