// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Loads provider credentials from a local `.env` file without overriding variables already set by
 * the process. Application settings (`TRADINGAGENTS_*`) are deliberately not loaded here: they keep
 * their documented command-line/environment/config precedence and the release smoke check's
 * guarantees.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Variables an application setting owns; a `.env` file must not change these implicitly. */
const RESERVED = /^TRADINGAGENTS_/;

/** Read `.env` from the working directory, setting only variables that are not already defined. */
export function loadDotEnv(env: NodeJS.ProcessEnv = process.env, file = ".env"): void {
  const path = resolve(file);
  if (!existsSync(path)) return;
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, name, rawValue] = match;
    if (!name || rawValue === undefined || RESERVED.test(name)) continue;
    if (env[name] !== undefined) continue;
    let value = rawValue.trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[name] = value;
  }
}
