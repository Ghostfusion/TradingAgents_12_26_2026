# Repository Onboarding Report — TradingAgents

> **Status:** Living document. Update this file when architecture, commands, integrations, or constraints change.
> **Last updated:** 2026-12-28
> **Scope:** Source, manifests, documentation, CI, and storage code in this repository. No live provider calls or deployment operations were performed.

## Working agreements

These are binding for any agent working in this repository.

- Never commit or document sensitive information. No API keys, secrets, private keys, wallet material, tokens, passwords, or personal data in code, tests, fixtures, docs, commit messages, or logs. Adapter credentials stay in environment variables. Read credentials from the environment only, and never add an environment variable to a test in a way that makes the test depend on it.
- Always commit and push code after a code change. A code change is not finished when the file is written; it is finished when the change is committed and pushed.
- Fix defects on the spot, unless the owner decides otherwise. When a defect is found in the code being worked on, fix it as part of the same change rather than reporting it and moving on. Defer only when the owner explicitly decides to defer, and record the deferral.
- Never make code changes unless they are defects. Keep the change surface limited to defect fixes. Do not add unrelated features, refactors, renames, abstractions, drive-by cleanups, or speculative improvements. Note unrelated observations instead of changing them.
- Always keep corresponding documentation in sync with code changes. A code change updates the documents and generated artifacts that describe it, in the same change. This includes concept and integration docs, coding-standards guidance, and the generated stubs and docstrings. Maintainer-owned files such as RELEASES.md are updated by maintainers, not by agents.
- Always do an extensive and deep web search before deciding, or when the answer is unknown. When a decision has more than one defensible option, or the answer is not already established by this repository's own code, tests and docs, search the web FIRST — broadly, across several independent sources — and read the PRIMARY source before deciding: the vendor/API documentation, the specification, the issue tracker, or the pinned dependency's own source at the version this repository locks. Confirm that version, because an API that changed after an old forum answer sends you the wrong way, and cross-check any claim the decision rests on against a second independent source. Record what the search established, with its sources, in the change notes (the commit message, or the doc the change touches) whenever it determined the outcome. "Found nothing" is a result: report it, and label the choice an assumption — never present a guess as researched. A search never overrides evidence this repository already holds: for internal behavior the code, tests and stored artifacts are ground truth, and a run you measured outranks anything published.
- Never write git history in any repository other than this one. This project repository is the only place an agent may git add, commit, branch, tag, or push — even when a task runs in another checkout, worktree, or clone. Work that spans another repository produces files there and never produces history: no staging, no commits, no branch or remote created to hold them.
- A file requested outside the project root is a standalone file operation. Create it and stop. Such a file is not part of this repository's history: never stage or commit it, never initialise or configure a repository around it, and never copy it back in to track it. Only an explicit owner instruction changes that.

Repository-level rules that layer on top of the above live in AGENTS.md (hard constraints, naming, "don't touch" list, GitHub collaboration language) and CONTRIBUTING.md (branch model, commit conventions, review flow). Read both before your first change.

## Evidence legend

- **Verified:** Confirmed directly from repository files or commands run during this onboarding.
- **Inferred:** Strongly suggested by the implementation but not independently executed or proven.
- **Unknown:** Not establishable from the available repository.

---

## 1. Executive Summary

**Verified:** TradingAgents is a terminal-first, agentic finance-research application written in TypeScript. It is packaged as the `tradingagents` CLI (version `1.0.4`, Node.js `>=22`) and also ships as single-file Bun-compiled executables for Linux and macOS. It answers finance questions by combining a main LLM agent, four built-in specialist agents, sixteen built-in skills, external market-data tools, and local computation tools.

The core architecture is a modular monolith:

- `src/cli` presents an Ink/React terminal UI and headless CLI.
- `src/engine` owns sessions, turns, delegation, memory, sync, compaction, and restoration.
- `src/agents` implements the model/tool loop and agent/skill loading.
- `src/tools` exposes 19 data tools and 8 compute tools to agents.
- `src/data` routes capability calls to Tauric, Yahoo Finance, and Polymarket.
- `src/models` adapts hosted APIs, ChatGPT sign-in, and OpenAI-compatible servers.
- `src/store` and `src/config` manage local persistable state under `~/.tauric/tradingagents/` (or `TRADINGAGENTS_HOME`).

There is no application database or inbound server API. Persistence is local JSON/JSONL and Markdown; optional session sync copies append-only session files to Tauric when explicitly enabled.

**Verified quality state:** TypeScript type checking passes in this checkout. The lint command fails in this Windows checkout with 197 Biome formatter errors, largely caused by CRLF line endings on files including `.github`, JSON configs, and scripts. The repository declares no unit, integration, or end-to-end test suite and has no test script; CI relies on typecheck, lint, compile, and a smoke script.

---

## 2. Project Purpose and Capabilities

**Verified:** The project describes itself as “TradingAgents: Towards Agentic Finance Research” (`README.md`, `package.json`). It is a research assistant, not an order-execution or brokerage system: no trading, order routing, or portfolio-execution code was found.

Primary capabilities:

| Capability                         | Implementation evidence                                                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Interactive research terminal      | `src/cli/interactive.tsx`, `src/cli/ChatApp.tsx`, `src/cli/main.tsx`                                                         |
| One-shot/headless questions        | `-p`, optional `--json`; `src/headless/run.ts`                                                                               |
| Main agent + specialist delegation | `src/agents/loop.ts`, `src/engine/delegation.ts`                                                                             |
| Built-in agents                    | `equity`, `macro`, `quant`, `risk` in `src/agents/builtin.generated.ts` and `specs/agents/`                                  |
| Built-in skills                    | 16 skills in `specs/skills/` and `src/agents/builtin.generated.ts`                                                           |
| User-defined agents/skills         | Markdown files under `~/.tauric/tradingagents/agents` and `skills`, or shared `~/.agents/skills`                             |
| Market data                        | Tauric API, Yahoo quotes/history, Polymarket prediction odds                                                                 |
| Local computation                  | Returns/risk, beta, portfolio risk/optimization, indicators, DCF, correlation, arithmetic                                    |
| Evidence and citations             | Recorded results with IDs `e1`, `e2`, …; numbered sources `[1]`; `src/tools/evidence-store.ts`, `src/contracts/citations.ts` |
| Session persistence and resume     | Append-only JSONL under `sessions/`; `src/engine/session.ts`                                                                 |
| Optional cloud session sync        | Append-only sync to Tauric when enabled; `src/engine/sync.ts`                                                                |
| Reports                            | PDF and Markdown export; `src/cli/report/pdf.ts`, `src/cli/transcript-export.ts`                                             |
| Self-update                        | GitHub release lookup, checksum validation, executable replacement; `src/cli/self-update.ts`, `src/cli/updates.ts`           |

**Inferred:** The primary user is an analyst or developer running localized research in a terminal. Programmatic consumers use `tradingagents -p ... --json` and the documented exit codes.

---

## 3. Technology Stack

**Verified from `package.json`, `tsconfig.json`, and imports:**

| Area                | Technology                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Language            | TypeScript (ESM, `"type": "module"`, target ES2023, strict compiler options)                                                            |
| Runtime requirement | Node.js `>=22` for npm/distribution execution                                                                                           |
| Terminal UI         | Ink 8, React 19, `chalk`, `wrap-ansi`, `string-width`                                                                                   |
| Model integration   | Vercel AI SDK (`ai`, provider adapters), ChatGPT custom auth client, OpenAI-compatible client                                           |
| Provider SDKs       | `@ai-sdk/anthropic`, `@ai-sdk/deepseek`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/openai-compatible`, `@openrouter/ai-sdk-provider` |
| Validation          | Zod 4 for settings/tool contracts; AJV 8 + generated OpenAPI validators for Tauric responses                                            |
| HTTP clients        | Native `fetch`, `openapi-fetch`, `yahoo-finance2`, custom Tauric transport                                                              |
| Content/rendering   | `marked`, PDFKit, custom layout/fonts                                                                                                   |
| Packaging           | npm, Bun 1.4.5 for single-file compilation and scripts                                                                                  |
| Linting/formatting  | Biome 2.6.10                                                                                                                            |
| Other utilities     | `uuid` v7 for session IDs, `semver`, `yaml`                                                                                             |

**Verified constraints:**

- `package.json`: exact dependency versions are pinned (no caret/range syntax).
- `package.json`: `"bin": { "tradingagents": "dist/cli/main.js" }`.
- `tsconfig.json`: strict mode, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`.
- `scripts/compile.ts` compiles `dist/cli/main.js` into one executable and disables `.env`/`bunfig.toml` autoloading.

---

## 4. Repository Directory Structure

**Verified:**

```text
.
├── .github/
│   ├── workflows/              # build, release, npm publishing, pages
│   ├── ISSUE_TEMPLATE/
│   └── dependabot.yml
├── assets/                     # logos, taxonomy diagram, demo GIF
├── docs/                       # install, usage, models, configuration
├── licenses/                   # font licenses
├── scripts/                    # build/compile/release/npm/smoke/install scripts
├── specs/
│   ├── agents/                 # four built-in agent prompt/spec files
│   └── skills/                 # sixteen built-in SKILL.md directories
├── src/
│   ├── agents/                 # agent loop, catalog, skills, prompts, recovery, budget
│   ├── cli/                    # terminal app, args, commands, forms, PDF, themes
│   │   ├── form/
│   │   ├── report/
│   │   └── setup/
│   ├── compute/                # pure calculation/statistics modules
│   ├── config/                 # paths, settings, credentials, limits, env, history
│   ├── contracts/              # shared types, events, limits, errors, citations
│   ├── data/                   # capability contracts, router, providers
│   │   ├── polymarket/
│   │   ├── tauric/
│   │   └── yahoo/
│   ├── engine/                 # Engine, sessions, delegation, memory, sync, restore
│   ├── headless/               # non-interactive output runner
│   ├── models/                 # model providers, catalog, auth, scrubbing
│   ├── store/                  # locks, append log, private/atomic files
│   └── tools/                  # tool contracts, registry, data/compute tools, evidence
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.build.json
├── biome.json
├── README.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE
```

**Important generated or vendored artifacts:**

- `src/data/tauric/openapi.json` and `schema.generated.ts` (large generated files).
- `src/data/tauric/applications.openapi.json` and `applications.schema.generated.ts`.
- `src/agents/builtin.generated.ts` generated from `specs/`.
- `src/models/catalog.generated.json`.
- `src/cli/report/fonts.generated.json`.
- `src/cli/changelog.generated.ts`.

Do not hand-edit generated files; change their sources and regenerate/update the generation workflow when available.

---

## 5. System Architecture

### 5.1 Architectural pattern

**Inferred:** A modular monolith with ports-and-adapters boundaries around external systems. The CLI and headless runner are delivery adapters; the engine/agent loop is the application core; data providers and model clients are external adapters; local stores are persistence adapters.

**Verified dependency direction:**

```mermaid
flowchart TD
  subgraph Delivery
    UI[Ink/React terminal UI]
    CLI[CLI argument parser and commands]
    HL[Headless JSON/answer runner]
  end

  subgraph Application
    ENG[Engine and Session]
    DEL[TurnRuntime and delegation]
    LOOP[runAgent loop]
    MEM[Memory and settlement]
    SYNC[Optional session sync]
  end

  subgraph Tools
    REG[ToolRegistry]
    DATA[Data tools]
    CALC[Compute tools]
    EV[EvidenceStore and citations]
  end

  subgraph Integration
    ROUTER[Capability router]
    TAURIC[Tauric data provider]
    YAHOO[Yahoo provider]
    POLY[Polymarket provider]
    MODEL[Model clients]
    LLM[Hosted models / ChatGPT / compatible servers]
  end

  subgraph Persistence
    STORE[(Local config, sessions, history, memory)]
  end

  UI --> ENG
  CLI --> UI
  CLI --> HL
  HL --> ENG
  ENG --> LOOP
  ENG --> DEL
  ENG --> MEM
  ENG --> SYNC
  DEL --> LOOP
  LOOP --> REG
  REG --> DATA
  REG --> CALC
  REG --> EV
  DATA --> ROUTER
  ROUTER --> TAURIC
  ROUTER --> YAHOO
  ROUTER --> POLY
  LOOP --> MODEL
  MODEL --> LLM
  ENG --> STORE
  SYNC -. opt-in .-> TAURIC
```

### 5.2 Main component responsibilities

| Component       | Responsibility                                                                                                | Key files                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| CLI entry       | Parse commands/flags, resolve paths/config/model, choose interactive vs headless, start sessions and setup    | `src/cli/main.tsx`, `src/cli/args.ts`                                                                         |
| Interactive UI  | Render transcript, input, commands, forms, status, source lines, exports                                      | `src/cli/ChatApp.tsx`, `src/cli/Transcript.tsx`, `src/cli/interactive.tsx`                                    |
| Headless runner | Convert `Engine.ask` events to answer text or JSONL and return documented exit codes                          | `src/headless/run.ts`                                                                                         |
| Engine          | Run a turn, track history/usage/caps, emit events, invoke main agent                                          | `src/engine/engine.ts`                                                                                        |
| Session         | Append events/results, commit turns, lock files, restore state, coordinate sync/model switches                | `src/engine/session.ts`                                                                                       |
| Delegation      | Add `run_agent`, `use_skill`, `update_plan`, `ask_user`; enforce agent-run limits and shared data-call limits | `src/engine/delegation.ts`                                                                                    |
| Agent loop      | Stream model output, validate tool calls, run them, recover from model failures, enforce caps                 | `src/agents/loop.ts`, `src/agents/recovery.ts`                                                                |
| Tool registry   | Check arguments against Zod schemas, execute, bound outputs, convert failures into model-readable results     | `src/tools/registry.ts`, `src/tools/tool.ts`                                                                  |
| Data routing    | Select provider by capability and fall back on recoverable `DataError` kinds                                  | `src/data/routes.ts`, `src/data/router.ts`                                                                    |
| Providers       | Translate external APIs into normalized capability objects                                                    | `src/data/*/provider.ts`                                                                                      |
| Model adapters  | Create streaming model clients for eight provider modes; normalize reasoning/replay and errors                | `src/models/providers.ts`, `src/models/hosted.ts`, `src/models/chatgpt.ts`, `src/models/openai-compatible.ts` |
| Compute         | Local statistics/valuation calculations from referenced evidence                                              | `src/compute/*`                                                                                               |
| Store/config    | Atomic/private files, append logs, locks, settings, credentials, history                                      | `src/store/*`, `src/config/*`                                                                                 |

### 5.3 Data flow

**Verified:** A normal question follows this path:

1. `main` parses arguments and resolves `Paths` under `~/.tauric/tradingagents` or `TRADINGAGENTS_HOME`.
2. Settings are resolved from flags, environment, and `config.json`, with credentials from environment or `credentials.json`.
3. Model route is selected and a context-window probe/fallback is resolved.
4. An interactive `Session` or headless run creates/restores an `Engine`.
5. `Engine.ask()` creates a turn event stream and invokes the main agent.
6. The main agent calls data tools, compute tools, specialist agents, skills, planning, and optionally `ask_user`.
7. Data tools call `route(providers)`; the router tries capability providers in order and records provenance/source metadata.
8. Tool results are recorded in the `EvidenceStore`, bounded for the model, and referenced as `eN`.
9. Final answer is emitted with citation numbers and a `Sources:` block.
10. On turn completion, the session appends a commit entry; sync may upload newly committed bytes if enabled.

---

## 6. Major Modules and Responsibilities

### 6.1 `src/agents`

- `runAgent` in `loop.ts` is the central model/tool loop.
- `AgentSpec` defines system prompt, allowed tools, caps, sampling, and context limits.
- `cacheKeyOf` identifies prompt-cache keys for main/sub-agent runs.
- `answerOf` selects the answer after the last research call; bookkeeping calls do not replace a substantive answer.
- `recovery.ts` retries safe model failures, compacts context, and regenerates truncated unseen responses.
- `catalog.ts`, `agent-file.ts`, `builtin.generated.ts`, and `skill-*` load built-in and user Markdown agents/skills.
- User skills are read from `~/.tauric/tradingagents/skills`, shared `~/.agents/skills`, and built-ins, first match wins.
- Skill `scripts/` are not executed; only text resources are read (**Verified** by docs and skill loader).

### 6.2 `src/engine`

- `Engine` is the turn orchestrator and sole owner of session mutation while busy.
- `Session` is the durable append-only wrapper; `ask()` records events whether or not the UI consumes them.
- `TurnRuntime` implements delegation and shared limits.
- `memory.ts` persists notes, decisions, outcomes, and lessons; decisions can be settled from later price data.
- `sync.ts` uploads exact session-file bytes after commits; it detects divergence and pauses instead of overwriting.
- `compaction.ts` summarizes conversation history when context is constrained.
- `restore.ts` restores replay state and conversation state from commits.

### 6.3 `src/data`

- `capabilities.ts` is the normalized contract layer.
- `routes.ts` declares provider order by capability:
  - quotes and price history: `tauric` → `yahoo`
  - most fundamentals/filings/news/macro/markets: `tauric`
  - prediction markets: `polymarket`
- `router.ts` implements fallback, batch partial-completion, source metadata, and `KeyFix` hints.
- `request-scope.ts` deduplicates identical reads within one turn using `AsyncLocalStorage`.
- `bounded.ts` caps response-body downloads.
- `tauric/transport.ts` adds bearer auth, retry handling, response validation against pinned OpenAPI schemas, and API-version adaptation.
- `tauric/v2.ts` maps Tauric API 2.x responses into the expected 3.0.0 shape.

### 6.4 `src/tools`

- `registry.ts` validates tool arguments and ensures failures do not throw out of the agent loop.
- `data/catalog` tools (19): `quote`, `price_history`, `statements`, `filings`, `filing_section`, `news`, `article`, `profile`, `estimates`, `comps`, `ownership`, `corporate_actions`, `technicals`, `macro_series`, `find_instrument`, `markets`, `tauric_view`, `screen`, `prediction_markets`.
- `computeTools()` (8): `calc`, `correlation`, `returnsRisk`, `beta`, `portfolioRisk`, `optimizePortfolio`, `indicators`, `dcf`.
- `evidence-store.ts` records accepted tool results under sequential IDs, keeps large/local-only payloads beside the session, and supports citations/references.
- `references.ts` resolves references like `e7.closes` for compute tools.

### 6.5 `src/models`

- `providers.ts` registers Tauric, ChatGPT, OpenAI, Anthropic, Google, DeepSeek, OpenRouter, and OpenAI-compatible servers.
- `hosted.ts` wraps hosted provider APIs and maps provider-specific errors (401 guidance, model lists, etc.).
- `chatgpt.ts` / `chatgpt-auth.ts` implement ChatGPT-plan OAuth sign-in with a localhost callback and token refresh.
- `openai-compatible.ts` supports vLLM/Ollama/LM Studio-style servers, including thinking-mode sampling and context-window settings.
- `scrub.ts` removes known secrets from model error messages.
- `catalog.ts` and generated catalog JSON provide model metadata and reasoning-level fitting.

### 6.6 `src/cli` and `src/headless`

- `main.tsx` is the composition root and command dispatcher.
- Subcommands: `key`, `sessions`, `sessions delete`, `sync`, `update`, `login chatgpt`, `logout chatgpt`.
- Interactive commands include `/help`, `/status`, `/new`, `/resume`, `/model`, `/login`, `/agents`, `/skills`, `/export`, `/copy`, `/changelog`, `/exit`.
- `runHeadless` returns exit codes `0` (answered), `1` (failed), `2` (usage/no model), `3` (cap reached, partial answer possible), `130` (cancelled).

### 6.7 `src/store` and `src/config`

- `store/private-file.ts`: owner-only reads/writes, no-follow symlink handling, atomic temp-file rename; POSIX checks UID and permissions; Windows skips mode/owner checks.
- `store/log.ts`: append-only log reader/writer with damaged-log detection.
- `store/lock.ts`: process lock for sessions.
- `config/settings.ts`: Zod validation and layered resolution.
- `config/credentials.ts`: validates key names, never prints values, stores in `credentials.json`.
- `config/paths.ts`: path layout.
- `config/limits.ts`: user-facing limits parsed from settings/flags.

---

## 7. Application Execution Lifecycle

**Verified** sequence for an interactive or headless run:

```mermaid
sequenceDiagram
  participant U as User
  participant C as CLI main
  participant S as Settings/Paths
  participant E as Session/Engine
  participant A as Main agent
  participant T as Tools/Providers
  participant M as Model API
  participant D as Local store

  U->>C: tradingagents [flags/command]
  C->>C: parse args, validate command
  C->>S: resolve paths, load config/credentials
  S-->>C: settings, model route, limits
  alt first run/no model
    C->>U: setup flow
  end
  C->>E: open/new session
  E->>D: restore or create JSONL session
  U->>E: question (or -p)
  E->>A: ask(question)
  loop model/tool steps
    A->>M: stream request with tool schemas
    M-->>A: text/reasoning/tool calls
    A->>T: execute allowed tool calls
    T-->>A: bounded result + evidence ID
    A->>D: record evidence and events
  end
  A-->>E: final answer + usage
  E->>D: append turn commit
  E-->>U: stream events / final answer / sources
```

**Initialization details:**

- Commands that do not need a model (`--help`, `--version`, `key`, `sessions`, etc.) bypass model setup.
- Interactive mode requires TTYs; `-p` is the supported non-interactive path.
- `loadCatalog` loads user/built-in agents and skills; invalid entries produce notices rather than crashing the session.
- If no model is usable, a first-run interactive setup is offered; headless mode stops with usage/help.
- A resumed session runs on its saved route unless `--model` overrides it; changing model builds a new engine and clears provider replay data if the replay key changes.
- Update checking runs in the background only for interactive sessions by default; update installation requires user confirmation unless `autoUpdate` is enabled for self-managed installs.

---

## 8. Core Business Logic

### 8.1 Research orchestration

- The main agent owns planning and decides when to invoke specialists.
- Specialists start fresh with their own system prompt and allowed tool subset; they receive a brief, not the whole parent conversation.
- The main agent and specialists share a turn-level data-call semaphore (`CALLS.turnDataCalls = 6`) and a configurable `subagentsPerQuestion` limit.
- Tool results are stored as evidence; a specialist report is itself recorded and can be passed whole to another specialist by evidence ID.
- All tools are passed to the model with JSON schemas; the registry is the enforcement boundary for allowed names and argument validation.
- Many tools are read-only externally; there is no shell tool and no arbitrary code execution tool.

### 8.2 Citation and provenance

- Every accepted tool result gets an evidence record with tool name, arguments, provenance, source, and preview.
- The model cites results as `[n]`; the final answer includes a numbered source list (tool, input, provider/source, as-of date).
- Large payloads can be local-only; a synced session then carries the record/preview but not the full external payload.
- Compute tools can reference prior evidence IDs, allowing exact calculations over fetched series without re-fetching.

### 8.3 Limits and recovery

- Defaults are in `src/contracts/limits.ts`: request timeouts, model retry/backoff, context compaction, tool concurrency, result size, per-turn data calls, evidence caps, sync caps.
- User-facing limits are configurable via `config.json` or `--limit`.
- Reaching a step/time/token cap still allows a final answer from gathered research; headless exit code is `3`.
- Model failures are classified; safe failures are retried with backoff, context overflow can trigger compaction, and auth/configuration errors stop with actionable messages.

### 8.4 Session state

- A session is one append-only JSONL file.
- Events show what the user saw (finished text, not hidden reasoning).
- A completed turn is represented by a commit entry containing the conversation delta, runs, status, and token accounting.
- Resume rebuilds conversation history from commits; an interrupted turn is visible but not continued.
- Model switches and replay keys are recorded so provider-specific replay data is not sent to a different endpoint/model.

---

## 9. Database and Data Architecture

### 9.1 Technology

**Verified:** No SQL or document database is used. Persistence is file-based:

| Path                                  | Content                                                       | Format                    |
| ------------------------------------- | ------------------------------------------------------------- | ------------------------- |
| `~/.tauric/tradingagents/config.json` | model, reasoning, provider settings, limits, sync, autoUpdate | JSON                      |
| `credentials.json`                    | API keys and optional compatible-server endpoint binding      | JSON, owner-only on POSIX |
| `chatgpt-auth.json`                   | ChatGPT OAuth tokens/account state                            | JSON, owner-only on POSIX |
| `history.jsonl`                       | last 100 terminal questions                                   | JSONL, not synced         |
| `sessions/<uuid>.jsonl`               | session events, turn commits, model changes, evidence records | append-only JSONL         |
| `sessions/<uuid>.local`               | local-only evidence payloads for that session                 | file-per-record store     |
| `sessions/deleting.json`              | pending remote deletions                                      | JSON                      |
| `memory/`                             | notes, decisions, outcomes, lessons                           | append-only files         |
| `agents/`, `skills/`                  | user-defined agents and skills                                | Markdown                  |
| `update-check.json`, `state.json`     | update state and version-news state                           | JSON                      |

`TRADINGAGENTS_HOME` (absolute path) relocates the entire tree.

### 9.2 Data entry, transformation, and consumption

1. User questions enter via CLI or session resume.
2. Data tools call normalized capability methods.
3. Providers fetch from Tauric/Yahoo/Polymarket, validate responses, and map them into domain types.
4. Tool results are bounded, rendered, and stored in `EvidenceStore`.
5. Evidence rows are appended to the session file before the turn commit.
6. Compute tools consume referenced evidence values.
7. Final answers and sources are shown in the UI or headless output.
8. Session bytes are optionally synced to Tauric after commits.

### 9.3 Integrity and consistency mechanisms

- Session files are append-only and restore only committed turns.
- Session locks prevent concurrent writers to the same session.
- Append logs detect malformed/damaged lines.
- Config and credential writes use atomic temp-file rename with owner-only permissions on POSIX.
- Sync verifies remote offsets and pauses on divergence; it does not overwrite a differing remote copy.
- Remote deletion is tracked as pending until confirmed.

### 9.4 Risks

- No encryption at rest for settings, sessions, memory, or transcripts.
- POSIX private-file checks are explicitly skipped on Windows (`src/store/private-file.ts`).
- Config rewrites are atomic but the code comment notes two concurrent writers can lose one update unless callers hold a lock.
- Sync intentionally copies session content (including questions, answers, tool arguments/results, and recalled memory) when enabled; users must understand the privacy boundary.

---

## 10. External Integrations and Dependencies

**Verified actual usage:**

| Integration                                   | Purpose                                                                                        | Auth                                                                  | Implementation                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------- |
| Tauric data API (`https://api.tauric.ai`)     | Market data, fundamentals, filings, news, macro, instruments, syntheses, markets, session sync | `Authorization: Bearer <TAURIC_API_KEY>`                              | `src/data/tauric/*`, `src/engine/sync.ts`             |
| Tauric model API (`https://api.tauric.ai/v1`) | Hosted LLM route                                                                               | API key                                                               | `src/models/hosted.ts`                                |
| OpenAI                                        | Hosted model route                                                                             | `OPENAI_API_KEY`                                                      | `src/models/hosted.ts`                                |
| Anthropic                                     | Hosted model route                                                                             | `ANTHROPIC_API_KEY`                                                   | `src/models/hosted.ts`                                |
| Google Gemini                                 | Hosted model route                                                                             | `GEMINI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, or `GOOGLE_API_KEY` | `src/models/hosted.ts`                                |
| DeepSeek                                      | Hosted model route                                                                             | `DEEPSEEK_API_KEY`                                                    | `src/models/hosted.ts`                                |
| OpenRouter                                    | Hosted model route                                                                             | `OPENROUTER_API_KEY`                                                  | `src/models/hosted.ts`                                |
| OpenAI-compatible servers                     | Self-hosted models (vLLM, Ollama, LM Studio)                                                   | Optional `TRADINGAGENTS_MODEL_API_KEY` / stored key bound to endpoint | `src/models/openai-compatible.ts`                     |
| ChatGPT plan                                  | Signed-in ChatGPT usage                                                                        | OAuth sign-in and local token storage                                 | `src/models/chatgpt-auth.ts`, `src/models/chatgpt.ts` |
| Yahoo Finance                                 | Quotes and daily price history fallback                                                        | None in this integration                                              | `src/data/yahoo/provider.ts` via `yahoo-finance2`     |
| Polymarket Gamma API                          | Prediction-market search/odds                                                                  | None in this integration                                              | `src/data/polymarket/client.ts`                       |
| GitHub Releases API                           | Update check                                                                                   | None                                                                  | `src/cli/updates.ts`, `src/config/release.ts`         |
| npm registry                                  | Distribution/update path for npm installs                                                      | None at runtime                                                       | workflows and `src/cli/self-update.ts`                |

**Provider order / optionality:**

- Tauric is the primary data provider and is required for fundamentals, filings, news, macro, instruments, markets, and syntheses.
- Yahoo is a fallback only for quotes and price history.
- Polymarket is the only prediction-market provider.
- Without a Tauric key, many capabilities are unavailable with an explanatory message; Yahoo/Polymarket and local compute still work.
- Models are configurable; no single model provider is structurally required, but a usable model route is required to answer questions.

**Security/transport behavior:**

- Tauric keys are scrubbed from returned error text (`transport.ts`).
- Model clients scrub known secrets from model error messages (`models/scrub.ts`).
- Provider responses are bounded and Tauric responses are validated against pinned OpenAPI schemas.
- Updates require HTTPS and verify release checksums in the update path.

---

## 11. API and Interface Overview

### 11.1 Inbound interfaces

There is no HTTP server or public application API in this repository. The interfaces are:

1. **Terminal interactive UI**
2. **CLI flags and subcommands**
3. **Headless JSONL events / final answer**
4. **Model tool-calling JSON schemas**
5. **External provider REST APIs**

### 11.2 CLI commands and flags

**Verified from `src/cli/args.ts` and `src/cli/main.tsx`:**

| Interface                                  | Meaning                                                  |
| ------------------------------------------ | -------------------------------------------------------- |
| `tradingagents`                            | Start interactive session                                |
| `tradingagents -p "question"`              | Answer one question non-interactively                    |
| `tradingagents -p "..." --json`            | Emit JSONL events, including sources on `turn.completed` |
| `--model provider/id`                      | Override model route                                     |
| `--reasoning level`                        | Override reasoning level                                 |
| `--limit key=value`                        | Set a question or agent limit                            |
| `--continue`, `--resume <id>`              | Continue latest or resume a session                      |
| `--version`, `--help`                      | Version/help                                             |
| `key <provider>`                           | Store an API key                                         |
| `sessions`, `sessions delete <id> [--yes]` | List or delete sessions                                  |
| `sync on                                   | off                                                      | status` | Toggle/show session sync |
| `login chatgpt`, `logout chatgpt`          | ChatGPT sign-in/out                                      |
| `update`                                   | Self-update where supported                              |

**Exit codes (verified):** `0` answered; `1` failed; `2` usage/no model; `3` stopped at a cap with possible partial answer; `130` cancelled.

### 11.3 Event protocol

- `EventEnvelope` is defined in `src/contracts/events.ts`.
- Events carry version, sequence, timestamp, session, turn, optional run/parent, and typed event payload.
- Headless `--json` writes one JSON object per line; human output is the default.
- Session files persist event envelopes plus commit/model/evidence entries.

### 11.4 Agent/tool interface

- Tool definitions use Zod input/output schemas (`defineTool`).
- Model-facing tool specs are converted from Zod to JSON Schema.
- Calls are validated against the tool contract; unknown tools, invalid arguments, tool failures, refusals, and data errors become structured model-readable outcomes.
- Data failures retain semantic kinds (`not_configured`, `quota`, `rate_limited`, `unavailable`, `unsupported`, `no_data`, `invalid`, etc.) so the model is not told that an outage is “no data.”

---

## 12. Testing and Quality Assessment

### 12.1 What exists

| Check                  | Result / evidence                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests             | **Verified absent** — no test files or test framework in `package.json`                                                                                                          |
| Integration tests      | **Verified absent**                                                                                                                                                              |
| End-to-end tests       | **Verified absent**                                                                                                                                                              |
| Coverage configuration | **Verified absent**                                                                                                                                                              |
| Static type check      | **Executed:** `npm run typecheck` passed                                                                                                                                         |
| Lint                   | **Executed:** `npm run lint` failed in this Windows checkout with 197 Biome formatter errors (line-ending mismatch across many files, including `.github`, configs, and scripts) |
| Build                  | Not run during onboarding to avoid modifying/generated `dist`; CI runs `npm run compile`                                                                                         |
| Smoke validation       | **Inspected, not executed:** `scripts/smoke.sh` tests version/help and one headless question against a local stub OpenAI-compatible server                                       |
| CI                     | **Verified:** `.github/workflows/build.yml` runs install, typecheck, lint, compile, and smoke on every branch push                                                               |
| Release CI             | **Verified:** release workflow builds four platform executables, signs/checksums, runs smoke on each platform, and drafts a GitHub release                                       |
| npm publish CI         | **Verified:** published releases generate and publish per-platform packages after checksum verification                                                                          |

### 12.2 Current quality characterization

- **Strength:** Strong compile-time typing and strict TypeScript settings; runtime schemas on settings and tool inputs; Tauric response validation; bounded downloads/outputs.
- **Strength:** Defensive handling of model/provider failures, secret scrubbing, cancellation, timeouts, size limits, and session recovery.
- **Gap:** No automated regression suite. High-risk behavior currently relies on manual testing and a narrow smoke test.
- **Gap:** The only smoke check uses a stub model and does not exercise live data providers, provider fallbacks, most tool calculations, PDF generation, sync, memory, or interactive UI.
- **Observed environment issue:** `npm run lint` failure is likely a Windows checkout line-ending problem rather than a logic defect; it should be resolved with repository line-ending policy or reformatting, not by disabling Biome.

### 12.3 Testing recommendation

For future changes, the smallest high-value tests should cover:

1. Data router fallback and provider-result mapping.
2. Tool argument validation, rejection, and failure-to-model-text behavior.
3. Engine caps, cancellation, and commit/session restore.
4. Compute functions against deterministic fixture series.
5. Sync offset/divergence behavior with a fake remote.
6. CLI exit codes and JSONL event shape with a stub provider.

---

## 13. Development and Deployment Guide

### 13.1 Local prerequisites

**Verified:**

- Node.js `>=22`.
- npm (lockfile present: `package-lock.json`).
- Bun `1.4.5` is installed as a dev dependency for compiling/scripts.
- No database or migration step is required.

### 13.2 Install dependencies

```bash
npm ci
```

CI uses:

```bash
npm run ci:install
```

`ci:install` installs with `--ignore-scripts`, then runs Bun's install script so the Bun executable is available. Prefer the repository's command in CI contexts.

### 13.3 Build

```bash
npm run build       # tsc -p tsconfig.build.json -> dist/
npm run compile     # build + Bun single-file compilation
```

Compiled executable default: `dist-bin/tradingagents` (unless an output path is passed).

### 13.4 Run locally

```bash
node dist/cli/main.js
node dist/cli/main.js --version
node dist/cli/main.js -p "Summarize AAPL's latest quarter"
node dist/cli/main.js -p "..." --json
```

If using a compiled binary:

```bash
./dist-bin/tradingagents
```

**Inferred:** A developer can also run through package tooling after build; the source entrypoint is `src/cli/main.tsx`.

### 13.5 Typecheck, lint, format

```bash
npm run typecheck
npm run lint
npm run format
```

`format` writes files; avoid running it during discovery-only work. In this Windows checkout, line endings triggered lint failures; verify `git config core.autocrlf` and repository settings before making broad formatting changes.

### 13.6 Configuration

The settings directory is `~/.tauric/tradingagents/` by default or the absolute path in `TRADINGAGENTS_HOME`.

Important environment variables (**names only; values must not be committed or printed**):

- `TRADINGAGENTS_HOME` — relocates the entire config/data directory (absolute path).
- `TRADINGAGENTS_MODEL` — model as `provider/id`.
- `TRADINGAGENTS_BASE_URL` — OpenAI-compatible server URL.
- `TRADINGAGENTS_MODEL_API_KEY` — OpenAI-compatible server key.
- `TRADINGAGENTS_SYNC` — `on` or `off`.
- `TRADINGAGENTS_NO_UPDATE_CHECK` — disable update checking.
- `TAURIC_API_KEY` — Tauric data/model key.
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` (and Google aliases), `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`.

Settings precedence is documented as command line > environment > `config.json`.

### 13.7 Test/smoke commands

- There is no `npm test` script.
- The only runnable repository smoke check is `sh scripts/smoke.sh <executable> <scratch-dir>`, after a compile/build. It starts a local stub HTTP server and expects `"The smoke answer."`.
- CI command: `sh scripts/smoke.sh dist-bin/tradingagents "$RUNNER_TEMP/smoke"`.

### 13.8 Deployment and release process

**Verified from workflows:**

- Branch pushes trigger `.github/workflows/build.yml`: Node 22, install, typecheck, lint, compile, smoke.
- Version tags `v*` trigger `.github/workflows/release.yml`:
  - verify package version equals tag without `v`;
  - extract release notes from `CHANGELOG.md`;
  - build Linux x64/arm64 and macOS x64/arm64 executables with Bun;
  - re-sign macOS binaries ad hoc if needed;
  - produce `SHA256SUMS`;
  - smoke-test each platform;
  - create a **draft** GitHub release with assets and notes.
- Publishing the release triggers `.github/workflows/npm.yml`:
  - download release assets and verify checksums;
  - create per-platform npm packages and the umbrella `@tauric/tradingagents` package;
  - publish platform packages first, then the wrapper, with `latest` for stable versions and `next` for prereleases.
- `scripts/install.sh` installs a release binary after checksum verification, requires HTTPS or `file://` for test releases, refuses root, and places the binary in `TRADINGAGENTS_INSTALL_DIR` or `~/.local/bin`.

### 13.9 Versioning

- Current package version: `1.0.4`.
- Changelog is maintained manually in `CHANGELOG.md`.
- Release tags are `v<version>` and are validated against `package.json`.
- No separate semantic-version library usage was found in runtime code beyond `semver` dependency and update checks; version compatibility enforcement should be treated as release-process driven.

---

## 14. Security Considerations

### 14.1 Verified controls

- Stored API keys are read/written through `readPrivate`/`writePrivate`; POSIX files must be owner-owned and mode `0600`-equivalent, and symlinks are refused.
- Credentials parsing never prints key values; errors name fields.
- Known secrets are scrubbed from Tauric and model error messages.
- Provider HTTP calls have timeouts and response-size limits.
- No shell tool exists; skill scripts are not executed.
- Session writes use locks and append semantics; config writes are atomic.
- Sync is opt-in and uses Tauric bearer auth; remote session deletion is verified/pending-aware.
- GitHub update downloads require HTTPS and checksum validation.
- The compiled executable disables `.env` and `bunfig.toml` autoloading, reducing accidental config injection from the working directory.

### 14.2 Boundaries and cautions

- **No encryption at rest.** API keys, OAuth tokens, session transcripts, memory, and questions are stored as local files.
- **Windows behavior is weaker.** `private-file.ts` explicitly skips POSIX UID/mode checks on Windows; local filesystem ACLs are the only protection there.
- **Optional cloud sync is a broad data boundary.** When turned on, synced sessions include questions, answers, tool arguments/results, agent work, and recalled memory (subject to local-only evidence limits). This is documented behavior but should be considered before enabling sync.
- **External content enters model context.** Fetched news, filings, and web/provider data are untrusted content; prompts include separation instructions, but prompt-injection risk cannot be eliminated solely by client code.
- **No tenant isolation or authentication surface.** This is a local CLI, not a multi-user service. Do not expose it as a shared service without adding authentication, per-user storage, and network controls.

---

## 15. Technical Debt and Known Risks

| Category          | Finding                                                                                     | Evidence                                                                                                                | Impact                                                                                          | Severity                        | Suggested remediation                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Testing           | No automated unit/integration/e2e tests; only a narrow smoke script                         | `package.json`, repository file scan, `.github/workflows/build.yml`                                                     | Regressions can reach providers, UI, persistence, or compute paths unnoticed                    | High                            | Add focused Vitest/node tests for data adapters, tools, session restore, router fallback, and CLI event contracts        |
| Security          | Windows skips owner/mode enforcement for private files                                      | `src/store/private-file.ts`                                                                                             | Credentials and transcripts may be readable by other local users if ACLs/permissions are broad  | High on shared Windows machines | Use Windows ACLs/DPAPI or explicitly document/mitigate Windows storage permissions                                       |
| Operations        | `npm run lint` fails on this Windows checkout (197 formatter diagnostics, largely CRLF)     | Executed command output                                                                                                 | Local developers cannot trust lint gate; risk of noisy commits or inconsistent formatting       | Medium                          | Add `.gitattributes` for line endings and normalize repository files; avoid broad accidental reformatting without review |
| Privacy           | Sessions, memory, history, and credentials are unencrypted at rest                          | `src/config/paths.ts`, `src/store/*`, `src/engine/session.ts`                                                           | Local account compromise exposes research history and provider keys                             | Medium                          | Document security posture; consider OS keychain for credentials and optional encrypted session storage                   |
| Architecture      | Very large UI/state modules                                                                 | `src/cli/ChatApp.tsx` (1,025 lines), `Transcript.tsx` (1,136), `transcript-state.ts` (1,158), `engine/session.ts` (826) | Higher review cost and higher chance of state/UI synchronization regressions                    | Medium                          | Keep changes scoped; extract pure reducers/selectors only when a concrete change requires it                             |
| Reliability       | No automated live-provider contract tests                                                   | No tests; OpenAPI validation only covers response shape                                                                 | API drift or provider behavior changes may go undetected until runtime                          | Medium                          | Add fixture-based adapter tests and opt-in live contract checks                                                          |
| Dependencies      | Exact dependency pins reduce drift but require deliberate upgrades                          | `package.json`                                                                                                          | Security patches require manual dependency updates; no audit result was collected here          | Medium / Unknown current CVEs   | Run `npm audit` in CI or a scheduled job; establish a dependency-update cadence                                          |
| Data integrity    | Concurrent config writers may lose one update (documented in code)                          | `src/store/private-file.ts` comment                                                                                     | Concurrent settings changes can be overwritten                                                  | Low                             | Serialize config writes with a lock if concurrent commands become common                                                 |
| API compatibility | Tauric compatibility is pinned to generated OpenAPI docs with an API 2.x compatibility shim | `src/data/tauric/transport.ts`, `v2.ts`, generated schemas                                                              | Upstream API changes can require regeneration and compatibility work                            | Low–Medium                      | Keep schema generation and version-adaptation tests current; fail loudly on unknown schema drift                         |
| Documentation     | Some claims are shipped docs rather than test assertions                                    | `docs/*`, README                                                                                                        | Docs may drift from behavior; e.g. provider/install behavior should be verified at release time | Low                             | Treat CI and integration tests as source of truth; update docs in the same change as behavior changes                    |

**Unknown:** current dependency vulnerability counts (no audit was run); live provider availability/rate-limit behavior; Windows installer/executable support beyond development use; actual production usage/telemetry.

---

## 16. Important Files and Entry Points

### Start here

| File                            | Why it matters                                                            |
| ------------------------------- | ------------------------------------------------------------------------- |
| `src/cli/main.tsx`              | CLI bootstrap, command dispatch, settings/session/UI/headless composition |
| `src/cli/args.ts`               | Exact CLI grammar, flags, subcommands, usage validation                   |
| `src/cli/ChatApp.tsx`           | Interactive UI state and command handling                                 |
| `src/headless/run.ts`           | Non-interactive answer/JSONL behavior and exit codes                      |
| `src/engine/engine.ts`          | Turn lifecycle, event stream, history, caps, cancellation                 |
| `src/engine/session.ts`         | Durable session format, append/commit/restore, sync/model switch          |
| `src/engine/delegation.ts`      | `run_agent`, skills, plan tool, shared call limits                        |
| `src/agents/loop.ts`            | Model step/tool loop and answer extraction                                |
| `src/tools/catalog.ts`          | Exhaustive data/compute tool list                                         |
| `src/tools/registry.ts`         | Tool validation, execution, bounded output, failure conversion            |
| `src/data/routes.ts`            | Provider routing order                                                    |
| `src/data/router.ts`            | Fallback and batching semantics                                           |
| `src/data/capabilities.ts`      | Normalized data interfaces and result types                               |
| `src/data/tauric/transport.ts`  | Tauric auth, retries, OpenAPI validation                                  |
| `src/models/providers.ts`       | Provider registry and route construction                                  |
| `src/config/settings.ts`        | Settings precedence, validation, persistence                              |
| `src/config/paths.ts`           | Storage layout and `TRADINGAGENTS_HOME`                                   |
| `src/store/private-file.ts`     | Secret file protections and atomic writes                                 |
| `src/contracts/limits.ts`       | Engineering bounds and runtime limits                                     |
| `src/contracts/events.ts`       | Event envelope and protocol types                                         |
| `package.json`                  | Scripts, dependencies, runtime constraints                                |
| `.github/workflows/build.yml`   | Branch CI contract                                                        |
| `.github/workflows/release.yml` | Release build/verification contract                                       |
| `scripts/smoke.sh`              | Current executable smoke check                                            |

### Files to handle carefully

- `src/data/tauric/schema.generated.ts`, `applications.schema.generated.ts`, and their OpenAPI JSON sources: regenerate, do not patch casually.
- `src/agents/builtin.generated.ts`: generated from `specs/`; edit specs/source workflow instead.
- `src/engine/session.ts`, `src/engine/sync.ts`, `src/store/log.ts`: persistence and sync invariants; changes affect resume, deletion, and data integrity.
- `src/cli/main.tsx`, `src/engine/factory.ts`: composition root; changes affect all commands and startup paths.
- `src/tools/evidence-store.ts`, `src/tools/references.ts`: citation IDs and compute references depend on this contract.
- Provider transport/schema validation: changes can silently alter fallback/error semantics.

---

## 17. Recommended Areas for Future Investigation

1. **Test strategy:** Add a minimal test harness and prioritize data router, session restore, sync divergence, tool validation, and CLI exit codes.
2. **Windows support:** Confirm intended Windows support level. If supported, define secure credential storage and line-ending policy; if not, document development-only status.
3. **Privacy/sync:** Audit the exact synced payload boundary, local-only evidence behavior, and deletion semantics against user expectations.
4. **Dependency maintenance:** Run `npm audit` and review the exact-version update process; check Bun/Node compatibility for release tooling.
5. **Provider resilience:** Add fake-provider contract tests for Tauric 2.x/3.x adaptation, rate limits, pagination, schema drift, and Yahoo fallback.
6. **Compute correctness:** Add deterministic fixtures for returns, drawdown, VaR/expected shortfall, correlation edge cases, DCF, and optimizer constraints.
7. **UI state complexity:** When touching `ChatApp`, `Transcript`, or `transcript-state`, consider extracting pure state transitions with focused tests before expanding behavior.
8. **Documentation freshness:** Verify `README`, `docs/usage`, `docs/models`, and `docs/configuration` against the exact current CLI behavior during release preparation.

---

## 18. Glossary of Important Project-Specific Terms

| Term                     | Meaning                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Agent**                | A configured research role with its own system prompt, allowed tools, step limit, and tier. Built-ins: equity, macro, quant, risk. |
| **Skill**                | A Markdown research method (`SKILL.md` plus optional references/assets) loaded by the main agent. Sixteen built-ins.               |
| **Turn**                 | One user question and the full agent/delegation work to answer it.                                                                 |
| **Run**                  | One agent execution within a turn; the main agent has one run and specialists have additional runs.                                |
| **Evidence / result ID** | A recorded tool result (`e1`, `e2`, …) used for citations and compute references.                                                  |
| **Source**               | Provenance metadata for a result: tool, arguments, data provider, and as-of date.                                                  |
| **Capability**           | A normalized data contract such as `quotes`, `priceHistory`, `filings`, or `predictionMarkets`.                                    |
| **Provider**             | An adapter implementing one or more capabilities: Tauric, Yahoo, Polymarket.                                                       |
| **Route**                | The selected model/provider/model-id/reasoning tuple used for a run.                                                               |
| **Replay data**          | Provider-specific opaque reasoning or tool-call payload that must be returned to the same endpoint/model.                          |
| **EvidenceStore**        | Session-scoped store of accepted tool results and payloads.                                                                        |
| **Local-only payload**   | Large or non-syncable evidence data retained beside the local session, not copied by sync.                                         |
| **Session sync**         | Optional append-only copy of local session bytes to the Tauric account.                                                            |
| **Settlement**           | Evaluating a recorded decision/rating against later price data.                                                                    |
| **Plan mode**            | Interactive mode where the agent proposes a research plan before execution.                                                        |
| **Headless mode**        | `tradingagents -p` execution with no terminal UI; supports `--json`.                                                               |
| **Cap**                  | A configured limit on time, steps, or tokens; reaching it may produce a partial final answer.                                      |
| **Limits layer**         | Layered resolution of user-facing limits from CLI flags, config, and defaults.                                                     |

---

## Onboarding Validation Log

**Executed during this onboarding:**

| Command              | Result                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`  | Passed                                                                                                                          |
| `npm run lint`       | Failed with 197 Biome formatter diagnostics in this Windows checkout; mostly line-ending/formatting differences; not auto-fixed |
| `git status --short` | Showed only pre-existing untracked `.idea/`; no project files changed before creating this document                             |
| `find`/`rg` scans    | Confirmed no test suite, no database code, and mapped data/model/persistence boundaries                                         |

**Not executed:** live provider requests, deployment, package publication, update installation, or destructive storage operations.

**Maintenance note:** Update the “Last updated” date and validation log whenever this document is revised. Keep findings labeled Verified/Inferred/Unknown.
