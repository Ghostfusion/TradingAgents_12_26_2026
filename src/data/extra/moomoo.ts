// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Moomoo provider over the local OpenD gateway. The official Python SDK (`futu-api`) owns the
 * protocol; this adapter runs a small local bridge and translates OpenD records into the data
 * contracts. OpenD must already be running (or be configured with a remembered login).
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { Capability, DailyBars, DataProvider, News, Quote, QuoteBatch } from "../capabilities.js";
import { DataError } from "../errors.js";
import { dateOnly, moomooCode, num, plainTicker, text } from "./util.js";

const SOURCE = "Moomoo";
const PYTHON = `
import sys, os, json, math
from futu import *
req = json.loads(sys.stdin.read())
action = req["action"]
args = req.get("args") or {}
def clean(o):
    if isinstance(o, float):
        if math.isnan(o) or math.isinf(o):
            return None
        return o
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items() if not str(k).startswith("_")}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        try:
            return clean(o.item())
        except Exception:
            return str(o)
    return o
def rows(df):
    try:
        return clean(df.to_dict("records"))
    except Exception:
        return clean(df)
def run():
    ctx = OpenQuoteContext(host=os.environ.get("MOOMOO_HOST", "127.0.0.1"), port=int(os.environ.get("MOOMOO_PORT", "11111")))
    try:
        if action == "snapshot":
            ret, data = ctx.get_market_snapshot(args["codes"])
            if ret != RET_OK: return {"error": str(data)}
            return {"rows": rows(data)}
        if action == "history":
            out = []
            page = None
            while True:
                ret, data, page = ctx.request_history_kline(args["code"], start=args.get("start"), end=args.get("end"), ktype=KLType.K_DAY, autype=AuType.QFQ, max_count=1000, page_req_key=page)
                if ret != RET_OK: return {"error": str(data)}
                out.extend(rows(data))
                if page is None: break
            return {"rows": out}
        if action == "profile":
            ret, profile = ctx.get_company_profile(args["code"])
            if ret != RET_OK: return {"error": str(profile)}
            ret2, snap = ctx.get_market_snapshot([args["code"]])
            return {"profile": rows(profile), "snapshot": rows(snap) if ret2 == RET_OK else []}
        if action == "analyst":
            ret, data = ctx.get_research_analyst_consensus(args["code"])
            if ret != RET_OK: return {"error": str(data)}
            return {"data": clean(data)}
        if action == "financials":
            ret, data = ctx.get_financials_statements(args["code"], statement_type=args.get("statement_type"), financial_type=args.get("financial_type"), num=args.get("num"))
            if ret != RET_OK: return {"error": str(data)}
            return {"data": clean(data)}
        if action == "dividends":
            ret, data = ctx.get_corporate_actions_dividends(args["code"])
            if ret != RET_OK: return {"error": str(data)}
            return {"data": clean(data)}
        if action == "splits":
            ret, data = ctx.get_corporate_actions_stock_splits(args["code"])
            if ret != RET_OK: return {"error": str(data)}
            return {"data": clean(data)}
        if action == "insiders":
            ret, data = ctx.get_insider_trade_list(args["code"])
            if ret != RET_OK: return {"error": str(data)}
            return {"rows": rows(data)}
        if action == "news":
            ret, data = ctx.get_search_news(args["keyword"], max_count=args.get("limit", 10))
            if ret != RET_OK: return {"error": str(data)}
            return {"rows": rows(data)}
        if action == "search":
            ret, data = ctx.get_search_quote(args["keyword"], max_count=args.get("limit", 10))
            if ret != RET_OK: return {"error": str(data)}
            return {"rows": rows(data)}
        return {"error": "unknown action"}
    finally:
        ctx.close()
print("__MOOMOO_JSON__" + json.dumps(run(), default=str, allow_nan=False))
`;

export type MoomooOptions = {
  host?: string;
  port?: number;
  autostart?: boolean;
  account?: string;
  openDPath?: string;
  timeoutMs?: number;
};

type MoomooResult = {
  rows?: Record<string, unknown>[];
  profile?: Record<string, unknown>[];
  snapshot?: Record<string, unknown>[];
  data?: unknown;
  error?: string;
};

function runPython(
  options: MoomooOptions,
  action: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<MoomooResult> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  return new Promise((resolve, reject) => {
    const child = spawn("python", ["-c", PYTHON], {
      env: {
        ...process.env,
        MOOMOO_HOST: options.host ?? "127.0.0.1",
        MOOMOO_PORT: String(options.port ?? 11111),
      },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    const abort = () => child.kill();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => {
      child.kill();
      reject(new DataError("unavailable", "Moomoo OpenD did not answer in time.", { source: SOURCE }));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(
        new DataError("unavailable", `Moomoo OpenD bridge failed: ${error.message}`, { source: SOURCE }),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (signal?.aborted) return reject(signal.reason);
      try {
        const marker = "__MOOMOO_JSON__";
        const at = stdout.lastIndexOf(marker);
        if (at < 0) throw new Error("missing bridge marker");
        const jsonLine = stdout.slice(at + marker.length).split(/\r?\n/, 1)[0] ?? "{}";
        const parsed = JSON.parse(jsonLine) as MoomooResult;
        if ("error" in parsed && parsed.error) {
          const message = String(parsed.error);
          const kind = /connect|connect|timeout|connection/i.test(message) ? "unavailable" : "no_data";
          reject(new DataError(kind, message, { source: SOURCE }));
        } else resolve(parsed);
      } catch {
        reject(
          new DataError(
            "unavailable",
            `${SOURCE} bridge answered unexpectedly (${code}). ${stderr.slice(-200)}`,
            { source: SOURCE },
          ),
        );
      }
    });
    child.stdin.end(JSON.stringify({ action, args }));
  });
}

async function withAutostart<T>(options: MoomooOptions, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!options.autostart || !options.openDPath || !existsSync(options.openDPath)) throw error;
    const child = spawn(
      options.openDPath,
      ["-login_account", options.account ?? "", "-login_by_remember", "1", "-lang", "en", "-console", "0"],
      { detached: true, stdio: "ignore", windowsHide: true },
    );
    child.unref();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return work();
  }
}

function snapshotQuote(row: Record<string, unknown>, instrument: string): Quote {
  const price = num(row.last_price);
  const previous = num(row.prev_close_price);
  const change = price !== null && previous !== null ? price - previous : null;
  return {
    instrument: { key: instrument, name: text(row.name) },
    price,
    price_time: text(row.update_time),
    session_date: dateOnly(row.update_time),
    previous_close: previous,
    change,
    change_percent: change !== null && previous ? (change / previous) * 100 : null,
    day: {
      open: num(row.open_price),
      high: num(row.high_price),
      low: num(row.low_price),
      volume: num(row.volume),
    },
    range_52w: {
      low: num(row.lowest52weeks_price),
      high: num(row.highest52weeks_price),
    },
    market_cap: num(row.total_market_val),
  };
}

function profileOf(
  rows: Record<string, unknown>[],
  snapshot: Record<string, unknown>[],
): Record<string, unknown> {
  const fields = Object.fromEntries(rows.map((row) => [String(row.name ?? ""), row.value]));
  const snap = snapshot[0] ?? {};
  return {
    instrument: { key: text(fields.Symbol), name: text(fields["Company Name"]) },
    sector: null,
    industry: null,
    country: text(fields.Country),
    website: text(fields.Website),
    description: text(fields.Description),
    employees: num(fields.Employees),
    market_cap: num(snap.total_market_val),
    pe_ratio: num(snap.pe_ratio),
    forward_pe: num(snap.pe_ttm_ratio),
    price_to_book: num(snap.pb_ratio),
    dividend_yield: num(snap.dividend_ratio_ttm),
    shares_outstanding: num(snap.issued_shares),
    float_shares: num(snap.outstanding_shares),
  };
}

export function moomooProvider(options: MoomooOptions = {}): DataProvider {
  const call = <T extends MoomooResult>(
    action: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ) => withAutostart(options, () => runPython(options, action, args, signal)) as Promise<T>;

  const quote = async (instrument: string): Promise<Quote> => {
    const result = await call("snapshot", { codes: [moomooCode(instrument)] });
    const row = result.rows?.[0];
    if (!row)
      throw new DataError("no_data", `${SOURCE} has no quote for ${plainTicker(instrument)}.`, {
        source: SOURCE,
      });
    return snapshotQuote(row, instrument);
  };

  const history = async (instrument: string, window: { from: string; to: string }): Promise<DailyBars> => {
    const result = await call("history", {
      code: moomooCode(instrument),
      start: window.from,
      end: window.to,
    });
    const bars = (result.rows ?? [])
      .map((row) => ({
        date: dateOnly(row.time_key) ?? "",
        open: num(row.open),
        high: num(row.high),
        low: num(row.low),
        close: num(row.close),
        volume: num(row.volume),
        revision:
          (dateOnly(row.time_key) ?? "") < new Date().toISOString().slice(0, 10)
            ? ("final" as const)
            : ("provisional" as const),
      }))
      .filter((bar) => bar.date)
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      instrument: { key: moomooCode(instrument) },
      price_basis: "forward adjusted (QFQ)",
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

  const profile = async (instrument: string) => {
    const result = await call("profile", { code: moomooCode(instrument) });
    return profileOf(result.profile ?? [], result.snapshot ?? []);
  };

  const analyst = async (instrument: string) => {
    const result = await call("analyst", { code: moomooCode(instrument) });
    const raw = (result.data ?? {}) as Record<string, unknown>;
    return {
      rating: raw.rating,
      price_targets: {
        high: raw.highest,
        average: raw.average,
        low: raw.lowest,
      },
      distribution: {
        buy: raw.buy,
        hold: raw.hold,
        sell: raw.sell,
      },
      analysts: raw.total,
      updated_at: raw.update_time_str,
    };
  };

  const statement = async (
    symbol: string,
    query: {
      statement: "income_statement" | "balance_sheet" | "cash_flow";
      periodType: "quarterly" | "annual";
      limit: number;
      cursor?: string;
    },
  ) => {
    const statementType =
      query.statement === "income_statement" ? 1 : query.statement === "balance_sheet" ? 2 : 3;
    const result = await call("financials", {
      code: moomooCode(symbol),
      statement_type: statementType,
      financial_type: query.periodType === "annual" ? 7 : 10,
      num: query.limit,
    });
    const raw = (result.data ?? {}) as { report_list?: Record<string, unknown>[]; next_key?: string };
    const periods = (raw.report_list ?? []).map((report) => ({
      period_end: text(report.date_time_str) ?? "",
      lines: ((report.item_list as Record<string, unknown>[] | undefined) ?? []).map((item) => ({
        line: text(item.display_name) ?? "",
        value: num(item.data),
        unit: text(report.currency_code),
        period_start: null,
        field_states: null,
        sources: null,
      })),
    }));
    return {
      instrument: { key: symbol },
      periods,
      registrants: [],
      next_cursor: raw.next_key && raw.next_key !== "-1" ? raw.next_key : null,
    };
  };

  const news = async (query: Parameters<News["articles"]>[0]) => {
    const result = await call("news", {
      keyword: query.symbol ? plainTicker(query.symbol) : (query.query ?? "markets"),
      limit: query.limit,
    });
    return {
      articles: (result.rows ?? []).map((row, index) => ({
        id: text(row.url) ?? `moomoo:${index}`,
        title: text(row.title),
        publisher: text(row.source) ?? SOURCE,
        url: text(row.url),
        published_at: text(row.publish_time),
        time_kind: "publication",
        annotations: null,
      })),
      next_cursor: null,
    };
  };

  const insiders = async (symbol: string) => {
    const result = await call("insiders", { code: moomooCode(symbol) });
    return {
      instrument: { key: symbol },
      filings: [],
      coverage: null,
      data: (result.rows ?? []).map((row) => {
        const shares = num(row.trade_shares);
        return {
          accession: `moomoo:${String(row.holder_id ?? "")}:${String(row.min_trade_date_str ?? "")}`,
          transaction_date: text(row.min_trade_date_str),
          code: text(row.transaction_type),
          shares,
          security_title: text(row.security_description),
          price: num(row.max_price ?? row.min_price),
          acquired_disposed: shares !== null && shares < 0 ? "disposed" : "acquired",
          owned_following: num(row.security_holder_quantity),
        };
      }),
      next_cursor: null,
    };
  };

  const actions = async (symbol: string) => {
    const [dividends, splits] = await Promise.all([
      call("dividends", { code: moomooCode(symbol) }),
      call("splits", { code: moomooCode(symbol) }),
    ]);
    const d = (dividends.data ?? {}) as { dividend_list?: Record<string, unknown>[] };
    const s = (splits.data ?? {}) as { split_list?: Record<string, unknown>[] };
    const rows = [
      ...(d.dividend_list ?? []).flatMap((row) => {
        const match = /([0-9.]+)\s+([A-Z]{3})/i.exec(String(row.statement ?? ""));
        const ex = dateOnly(row.ex_date);
        return ex
          ? [
              {
                ex_date: ex,
                action_type: "dividend",
                value: match ? Number(match[1]) : null,
                unit: match ? `currency per share (${match[2]})` : null,
                revised: false,
              },
            ]
          : [];
      }),
      ...(s.split_list ?? []).flatMap((row) => {
        const rate = /([0-9.]+)\s*[→-]\s*([0-9.]+)/.exec(String(row.rate ?? ""));
        const ex = dateOnly(row.dir_deci_pub_date_str);
        return ex
          ? [
              {
                ex_date: ex,
                action_type: "split",
                value: rate ? Number(rate[2]) / Number(rate[1]) : null,
                unit: "ratio",
                revised: false,
              },
            ]
          : [];
      }),
    ].sort((a, b) => b.ex_date.localeCompare(a.ex_date));
    return {
      instrument: { key: symbol },
      actions: rows,
      through: rows[0]?.ex_date ?? null,
      stale: false,
    };
  };

  const search = async (query: string) => {
    const result = await call("search", { keyword: query, limit: 10 });
    return (result.rows ?? []).map((row) => {
      const code = text(row.code) ?? "";
      return {
        key: code.replace(/^[A-Z]{2}\./, ""),
        name: text(row.name),
        type: text(row.sec_type)?.toLowerCase() ?? null,
        serves: ["quotes", "priceHistory", "profiles", "statements", "news"] as Capability[],
      };
    });
  };

  return {
    name: SOURCE,
    capabilities: {
      quotes: {
        quote,
        async many(instruments): Promise<QuoteBatch> {
          const result = await call("snapshot", { codes: instruments.map(moomooCode) });
          const byCode = new Map((result.rows ?? []).map((row) => [String(row.code ?? ""), row]));
          return {
            quotes: instruments.flatMap((instrument) => {
              const row = byCode.get(moomooCode(instrument));
              return row ? [{ instrument, quote: snapshotQuote(row, instrument) }] : [];
            }),
            errors: instruments
              .filter((instrument) => !byCode.has(moomooCode(instrument)))
              .map((instrument) => ({ instrument, message: "no snapshot" })),
          };
        },
      },
      priceHistory: { daily: history },
      profiles: { profile, analyst },
      statements: { statement },
      news: { articles: news },
      ownership: { transactions: insiders },
      corporateActions: { list: actions },
      instruments: { search },
    },
  };
}
