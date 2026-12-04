# sdlc-rig

An AI SDLC assistant built on [githubnext/rig](https://github.com/githubnext/rig) — typed, schema-validated agents for every stage from idea to release, usable from the terminal, **inside Cursor**, and in **GitHub Actions**.

```
idea ──► stories ──► plan ──► (code) ──► review ─┐
                                         test   ├─► pr (CI gate + PR comment) ──► release
                                         security┘
```

> New here? Start with the step-by-step [beginner guide](docs/sdlc-rig-for-dummies.md).

| Command | What it does | Report |
|---|---|---|
| `sdlc stories "<idea>"` | Epic + INVEST user stories, Given/When/Then criteria, MoSCoW, estimates, open questions | `stories.md/json` |
| `sdlc plan "<feature>"` | Design grounded in the repo tree + key files; tasks with dependencies, risks, rollout, test strategy (reuses `stories.json`) | `plan.md/json` |
| `sdlc review [--base main]` | Code review of the diff with severity, file:line and suggestions | `review.md/json` |
| `sdlc test [--cmd "npm test"]` | Runs tests, explains failures, sketches missing tests | `tests.md/json` |
| `sdlc security [--compliance HIPAA,PCI]` | Secret scan, dependency audit, optional semgrep/gitleaks, OWASP/CWE review, compliance notes | `security.md/json` |
| `sdlc release [--from v1.2.0]` | SemVer bump + user-facing release notes since the last tag | `release.md/json` |
| `sdlc pr --base main` | review + test + security in parallel, one combined report | `pr.md/json` |
| `sdlc init [--tool cursor\|claude\|codex\|all]` | Adds agent commands, rules and MCP config for the chosen tool (default `cursor`), plus the GitHub Actions workflow | — |
| `sdlc mcp` | Serves every stage as MCP tools over stdio, for Claude Code, Cursor and Codex | — |
| `sdlc handoff-check <file...>` | Validates stage handoff files (required fields and the token cap) for the staged flow | — |

Reports go to `.sdlc/reports/` (change with `--out`). `--json` prints JSON; `--fail-on critical|high|medium` exits 1 for CI gating.

## Install

Three ways, pick one:

```bash
# 1. Standalone binary on your PATH (needs Bun to build; the result needs nothing)
./scripts/install.sh              # builds dist/sdlc, copies it to ~/.local/bin, adds that to PATH

# 2. Launcher on your PATH that runs the source with Node 20+
./scripts/install.sh --wrapper

# 3. npm
npm install && npm link           # or per project: npm i -D github:<you>/sdlc-rig, then `npx sdlc`
```

`./scripts/install.sh --uninstall` removes the command and the PATH line. Set `SDLC_INSTALL_DIR` to install somewhere other than `~/.local/bin`.

Try it with no LLM at all: `sdlc review --engine mock`.

### Standalone binaries

`npm run build:binary` builds `dist/sdlc` for your machine with [Bun](https://bun.sh); `npm run build:binary:all` cross-compiles for Linux (x64, arm64), macOS (x64, arm64) and Windows (x64). Each binary is about 60–85 MB and includes the runtime, Rig, the engines and the `init` templates. The Cursor, Codex and Gemini engines still need their own CLIs installed.

On macOS, a binary built on another machine is blocked by Gatekeeper the first time. Building it on the Mac with `./scripts/install.sh` avoids that; otherwise run `xattr -d com.apple.quarantine sdlc && codesign --sign - sdlc`.

## Engines

Pick with `--engine` or `SDLC_ENGINE`; model with `--model` or `SDLC_MODEL`.

| Engine | Auth | Notes |
|---|---|---|
| `cursor` | `agent login` or `CURSOR_API_KEY` | Custom adapter (`src/engines/cursor.ts`) over the Cursor CLI in headless JSON mode. Read-only (no `--force`). Extra flags via `CURSOR_AGENT_ARGS`, binary via `CURSOR_AGENT_BIN` (`cursor-agent` on older installs). |
| `anthropic` | `ANTHROPIC_API_KEY` | Default model `claude-sonnet-5-5`. |
| `codex` | `codex login`, `CODEX_API_KEY` or `OPENAI_API_KEY` | Custom adapter (`src/engines/codex.ts`) over `@openai/codex-sdk`: converts output schemas to OpenAI strict mode and runs read-only. The standalone binary uses a `codex` CLI on PATH; override with `SDLC_CODEX_BIN`. |
| `gemini` | Gemini CLI login | Requires the `gemini` CLI. |
| `copilot` | Copilot SDK server | Rig's native engine. |
| `auto` | — | Rig's own env-based selection. |
| `mock` | — | Schema-valid placeholders, for wiring and tests. |

Pick the engine that matches your client: `cursor` for Cursor, `anthropic` for Claude Code, `codex` for Codex. The Cursor commands pass `--engine cursor`; the Claude Code and Codex commands leave the choice to `SDLC_ENGINE`.

All context (diffs, test output, file tree, scanner output) is gathered deterministically in Node and passed as typed input, so every engine sees the same data — including plain API engines without shell access. Secrets found in the diff are redacted before anything is sent to a model.

## Using it in Cursor

```bash
cd your-project && sdlc init
```

This adds:

- **Slash commands** in `.cursor/commands/`: `/sdlc-stories`, `/sdlc-plan`, `/sdlc-review`, `/sdlc-test`, `/sdlc-security`, `/sdlc-release`, `/sdlc-pr`. Each one has Cursor's agent run the CLI with `--engine cursor`, open the report, and then propose fixes as edits you approve — so Rig produces the structured analysis and Cursor applies the changes.
- **A project rule** `.cursor/rules/sdlc.mdc` describing the workflow.

You need the Cursor CLI installed and logged in (`curl https://cursor.com/install -fsS | bash`, then `agent login`). If headless runs prompt for workspace trust, set `CURSOR_AGENT_ARGS="--trust"`.

`init` also writes `.cursor/mcp.json`, which registers the `sdlc` MCP server (see below).

## Using it in Claude Code

```bash
cd your-project && npx sdlc init --tool claude
```

This adds:

- **Slash skills** in `.claude/skills/` (manual-only, so Claude never runs them on its own): `/sdlc-stories`, `/sdlc-plan`, `/sdlc-review`, `/sdlc-test`, `/sdlc-security`, `/sdlc-release`, `/sdlc-pr`. Text you type after a command is passed in as the input, for example `/sdlc-plan "CSV export for invoices"`. Each command runs the CLI, opens the report, and proposes fixes for your approval.
- **`.claude/sdlc.md`**, the workflow reference. `CLAUDE.md` imports it. If you already have a `CLAUDE.md`, your content stays; only the `sdlc-rig` block is added or updated.
- **`.mcp.json`**, which registers the `sdlc` MCP server. Other servers in the file are kept.
- **The staged flow**: `/sdlc-flow`, eight `sdlc-*` sub-agents in `.claude/agents/`, and the rules in `.claude/sdlc/`. See [Saving tokens](#saving-tokens-model-tiers-and-the-staged-flow).

The sdlc agents call the Anthropic API themselves, so set `ANTHROPIC_API_KEY`. A Claude Code login does not cover this. Set `SDLC_ENGINE=anthropic` to make the choice explicit.

## Using it in Codex

```bash
cd your-project && npx sdlc init --tool codex
```

This adds an `sdlc-rig` block to `AGENTS.md`, which Codex reads for project instructions. It lists the commands to run and when to use them. Your own `AGENTS.md` content is kept.

Set `SDLC_ENGINE=codex` and run `codex login` or set `OPENAI_API_KEY`. Codex has no slash-command template here, so ask for a step in plain words, such as "run the sdlc review and summarize blocker findings". To use the tools rather than the shell, register the MCP server as shown below.

## Saving tokens: model tiers and the staged flow

Two separate features. Both are off until you set them up.

### Model tiers (every client, the CLI and CI)

Each stage runs on a tier, which is a role and not a model name. Set one model per tier and every `sdlc` command uses it:

| Tier | Stages | Pick |
|---|---|---|
| `scout` | `release` | Cheapest, fastest model |
| `analyst` | `stories`, `plan`, `review`, `test`, `inception` | Mid-tier model |
| `auditor` | `security` | Strongest model |

```bash
# .env (or the shell, or repository variables in CI)
SDLC_MODEL_SCOUT=<cheap model id>
SDLC_MODEL_ANALYST=<mid model id>
SDLC_MODEL_AUDITOR=<strongest model id>
```

The ids must be valid for the engine you picked. A tier you leave unset uses `SDLC_MODEL` (or the engine default), so you can start with one. `--model` still overrides every tier for a single run. `sdlc pr` runs review and tests on `analyst` and security on `auditor`, in parallel. The log line shows which models are in use.

### Staged flow with sub-agents (Claude Code)

`/sdlc-flow <spec|tdd|bdd> <task>` runs a task through one sub-agent per stage, each on its own tier (haiku, sonnet or opus):

```
history ─► plan ─► [tests] ─► implement ─► review ─► security ─► docs
```

- **Short handoffs, not transcripts.** Each stage writes a handoff of at most 400 tokens to `.sdlc/work/<task-id>/`, and the next stage reads that and the spec only. `npx sdlc handoff-check <file>` checks the fields and the cap.
- **Three workflows over the same agents.** `spec` (spec-driven), `tdd` (tests first, and they must fail first) and `bdd` (Given/When/Then scenarios you approve, then tests traced to them).
- **You stay in the loop.** The flow stops after the plan, after the scenarios (bdd) and after security, and shows you only the decision and open questions.
- **Escalation by evidence.** A stage that reports low confidence is re-run one tier up. The security stage runs when a changed file matches a sensitive path or the review reports medium or high risk.

Everything is editable per repo in `.claude/sdlc/workflows.md` (tiers, stage order, sensitive paths, checkpoints) and in the `model:` line of each `.claude/agents/sdlc-*.md`. The flow runs on your Claude Code login and does not need `ANTHROPIC_API_KEY`; only the `sdlc` commands do.

## Using it in CI

`sdlc init` also adds `.github/workflows/sdlc.yml`, which on every PR runs `sdlc pr`, posts/updates one PR comment with the report, uploads the reports as an artifact, and fails the check on critical findings or failing tests.

Configure in the repo settings:

- Variable `SDLC_ENGINE` = `anthropic` (default) or `cursor`, optional `SDLC_MODEL`, `SDLC_MODEL_SCOUT` / `SDLC_MODEL_ANALYST` / `SDLC_MODEL_AUDITOR`, `SDLC_COMPLIANCE` (e.g. `HIPAA,SOC 2`).
- Secret `ANTHROPIC_API_KEY` or `CURSOR_API_KEY` to match.

The workflow assumes `sdlc-rig` is a devDependency of the project (`npm i -D github:<you>/sdlc-rig`).

## MCP server (any client)

`sdlc mcp` serves every stage (`sdlc_stories`, `sdlc_plan`, `sdlc_review`, `sdlc_test`, `sdlc_security`, `sdlc_release`, `sdlc_pr`) as MCP tools over stdio. Each tool runs the CLI with `--json`, so the output matches the terminal.

```bash
cd your-project && npm i -D github:<you>/sdlc-rig && npx sdlc init --tool all
```

`init` writes the server entry to `.mcp.json` (Claude Code) and `.cursor/mcp.json` (Cursor), keeping any other servers in those files. For Codex, add this to `~/.codex/config.toml`, since it is a user-level file:

```toml
[mcp_servers.sdlc]
command = "npx"
args = ["sdlc", "mcp"]
```

Notes:

- The `sdlc_test` tool does not accept a test command. An MCP client cannot choose what gets executed; set `SDLC_TEST_CMD` in the project instead.
- Tools can run for minutes. Some clients time out long tool calls, so use the CLI or CI for `sdlc_pr` on large diffs.
- The server runs in the directory the client starts it from, which must be the project root.

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `SDLC_ENGINE`, `SDLC_MODEL` | `auto`, per engine | Engine and model |
| `SDLC_MODEL_SCOUT`, `SDLC_MODEL_ANALYST`, `SDLC_MODEL_AUDITOR` | falls back to `SDLC_MODEL` | Model per tier ([details](#saving-tokens-model-tiers-and-the-staged-flow)) |
| `SDLC_TEST_CMD` | auto-detected (npm / go / pytest) | Test command |
| `SDLC_COMPLIANCE` | empty | Compliance focus for `security` |
| `SDLC_MAX_DIFF_CHARS` | `120000` | Diff truncation limit |
| `SDLC_TIMEOUT_MS` | `300000` | Per-agent timeout |
| `RIG_DEBUG` | — | Rig's JSONL debug logs, e.g. `RIG_DEBUG=agent` |
| `SDLC_NO_DOTENV` | — | `1` disables `.env` loading |
| `SDLC_DOTENV_ALL` | — | `1` loads every `.env` key, not only sdlc ones |

Settings and API keys can also live in the project's `.env` (and `.env.local`, which overrides it). sdlc looks in the current folder and its parents up to the git root, loads only sdlc-related keys (`SDLC_*`, `ANTHROPIC_*`, `OPENAI_*`, `CODEX_*`, `CURSOR_*`, `GEMINI_*`, `COPILOT_*`, `RIG_*`, `GOOGLE_API_KEY`, `GITHUB_TOKEN`) so app settings don't leak into your test run, and never overrides variables already set in the shell. Use `--dotenv <file>` for another file or `--no-dotenv` to skip it.

## Project layout

```
src/
  agents.ts        the six Rig agents (s.* input/output schemas, repair + steering + timeout addons)
  context.ts       git diff/log, file tree, test runner, secret scan, npm audit, semgrep/gitleaks
  render.ts        JSON -> Markdown reports
  engine.ts        engine selection
  tiers.ts         which model tier each stage runs on (SDLC_MODEL_SCOUT/ANALYST/AUDITOR)
  handoff.ts       validates stage handoff files for the staged flow (`sdlc handoff-check`)
  engines/cursor.ts  Rig AgentFactory for the Cursor CLI
  engines/mock.ts    offline engine
  cli.ts           commands, report writing, CI gating
  mcp.ts           MCP server (`sdlc mcp`): one tool per stage, each running the CLI with --json
templates/         files copied by `sdlc init`: .cursor/, .claude/, AGENTS.md, CLAUDE.md, .mcp.json, .github/
test/              node:test suite (runs offline with the mock engine)
```

## Extending

Add a stage by defining another agent in `src/agents.ts`:

```ts
const adr = agent({
  ...common,
  name: "adr",
  instructions: "Write an Architecture Decision Record for the proposed change.",
  input: s.object({ plan: s.string }),
  output: s.object({ title: s.string, context: s.string, decision: s.string, consequences: s.array(s.string) }),
});
```

then a renderer in `render.ts` and a `case` in `cli.ts`.

## Notes

- Rig is pre-1.0 (pinned to `v0.0.8`); its API may change between versions.
- Rig ships TypeScript sources, so the CLI loads through `tsx` (`bin/sdlc.mjs`).
- Findings are model output: verify them before acting, and keep humans on the merge button.

## Development

```bash
npm test          # offline, uses the mock engine and a fake Cursor CLI
npm run typecheck
```
