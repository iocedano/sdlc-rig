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
| `sdlc stories "<idea>"` | Epic + INVEST user stories, Given/When/Then criteria, MoSCoW, estimates, open questions. `--spec` also saves a draft spec to `.context/specs/` | `stories.md/json` |
| `sdlc plan "<feature>"` | Design grounded in the repo tree + key files; tasks with dependencies, risks, rollout, test strategy (reuses `stories.json`). Reads `.context/` architecture, conventions and accepted decisions, and saves a draft plan with `tasks.json` to `.context/plans/active/<slug>/` when `.context/` exists | `plan.md/json` |
| `sdlc review [--base main]` | Code review of the diff with severity, file:line and suggestions | `review.md/json` |
| `sdlc test [--cmd "npm test"]` | Runs tests, explains failures, sketches missing tests | `tests.md/json` |
| `sdlc security [--compliance HIPAA,PCI]` | Secret scan, dependency audit, optional semgrep/gitleaks, OWASP/CWE review, compliance notes | `security.md/json` |
| `sdlc release [--from v1.2.0]` | SemVer bump + user-facing release notes since the last tag | `release.md/json` |
| `sdlc pr --base main` | review + test + security in parallel, one combined report | `pr.md/json` |
| `sdlc capture [--base main]` | After a change: proposes learnings, decisions and checks from the diff, commits and the last `review.json`. When `.context/` exists, appends new learnings and writes decisions as `proposed` ADRs | `capture.md/json` |
| `sdlc init [--tool cursor\|claude\|codex\|all]` | Adds agent commands, rules and MCP config for the chosen tool (default `cursor`), the GitHub Actions workflow, and for every tool the project context: `AGENTS.md`, `.context/` and `scripts/verify` (see below) | — |
| `sdlc check` | Checks `AGENTS.md` and `.context/` without a model: length budget, broken links and paths, ADR headers, `tasks.json`, index. Exits 1 with a fix for each problem. `--hook` runs it as a Claude Code Stop hook; `--stale` also warns about docs whose described paths changed in 10+ commits since they were edited | — |
| `sdlc status` | Active plans in `.context/plans/active/`, the next task, and the last `progress.md` entry | — |
| `sdlc mcp` | Serves every stage as MCP tools over stdio, for Claude Code, Cursor and Codex | — |

Commands and templates run `npx --no sdlc`, which uses the copy installed in the project (or globally) and refuses to download anything. A plain `npx sdlc` would install an unrelated npm package called `sdlc` when sdlc-rig is missing.

Reports go to `.sdlc/reports/` (change with `--out`). `--json` prints JSON; `--fail-on critical|high|medium` exits 1 for CI gating.

## Install

Three ways, pick one:

```bash
# 1. Standalone binary on your PATH (needs Bun to build; the result needs nothing)
./scripts/install.sh              # builds dist/sdlc, copies it to ~/.local/bin, adds that to PATH

# 2. Launcher on your PATH that runs the source with Node 20+
./scripts/install.sh --wrapper

# 3. npm
npm install && npm link           # or per project: npm i -D github:<you>/sdlc-rig, then `npx --no sdlc`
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
cd your-project && npm i -D github:<you>/sdlc-rig && npx --no sdlc init --tool claude
```

This adds:

- **The `sdlc` skill** in `.claude/skills/sdlc/`. Claude loads it only when you ask for an SDLC stage ("review my changes"), or you call it as `/sdlc <stage> [input]`, for example `/sdlc plan "CSV export for invoices"`. For plans and specs, Claude does the work itself following `planning.md` and `specs.md` (the same rules the sdlc agents use) and writes them into `.context/`, so no API key is needed. Other stages run through the MCP tools; Claude reads the report and proposes fixes for your approval. `stages.md` beside it lists each stage's inputs and report.
- **Two subagents** in `.claude/agents/`: `sdlc-verifier` checks report findings against the code before you act on them, and `inception` does a deeper read-only onboarding pass.
- **`.claude/settings.json`** permissions: the sdlc stages that don't run code are allowed without a prompt, `git push`, `git tag` and `npm publish` always ask, and Claude's file tools can't read `.env` files. Two **hooks**: at session start `sdlc status --hook` tells Claude the active plan, next task and last session; on stop `sdlc check --hook` sends Claude back once to fix any `.context/` problems. Your own settings, rules and hooks are kept.
- **`CLAUDE.md`**, a two-line pointer to the skill. If you already have a `CLAUDE.md`, your content stays; only the `sdlc-rig` block is added or updated.
- **`.mcp.json`**, which registers the `sdlc` MCP server. Other servers in the file are kept.

The MCP tools call the Anthropic API themselves, so set `ANTHROPIC_API_KEY` for review, tests, security and release. A Claude Code login does not cover this. Set `SDLC_ENGINE=anthropic` to make the choice explicit.

## Using it in Codex

```bash
cd your-project && npm i -D github:<you>/sdlc-rig && npx --no sdlc init --tool codex
```

This installs the same flow as the Claude Code templates, in the formats Codex reads:

- **The `sdlc` skill** in `.agents/skills/sdlc/`, the shared [Agent Skills](https://developers.openai.com/codex/skills) folder. Codex loads it when you ask for an SDLC stage, or you call it as `$sdlc <stage>`. `stages.md` beside it is the same stage table the Claude skill uses.
- **`.codex/config.toml`** registers the `sdlc` MCP server for this project, with a 10-minute tool timeout, and asks before `sdlc_test` and `sdlc_pr`, which run your test command. Codex reads a project config only once you trust the project. Your own settings are kept; only the `# sdlc:start` ... `# sdlc:end` block is added or updated.
- **Two custom agents** in `.codex/agents/`: `sdlc_verifier` checks report findings against the code, and `sdlc_inception` does a deeper read-only onboarding pass. They set a reasoning effort but no model, so they use your account's default.
- **`AGENTS.md`**: see below.

Set `SDLC_ENGINE=codex` and run `codex login` or set `OPENAI_API_KEY`.

## Project context (every tool)

Whatever `--tool` you pick, `sdlc init` scaffolds the context that coding agents read and that `sdlc check` keeps consistent:

- **`AGENTS.md`**: a short map for Codex, Cursor and Claude Code. Your own content is kept; only the `sdlc-rig` block is added or updated.
- **`.context/`**: `README.md` (index), `architecture.md` and `conventions.md` to fill in, `progress.md` (session log), `learnings.md`, and `decisions/_template.md`. `sdlc plan` adds `plans/active/<slug>/` and `sdlc stories --spec` adds `specs/<slug>.md`.
- **`scripts/verify`**: your definition of done. It runs the detected test command and `sdlc check`; add lint and typecheck.
- **`.github/workflows/sdlc-context.yml`**: runs `sdlc check --stale` on PRs and weekly. No model, no secrets.

These are your files: `init` creates them once and never replaces them, even with `--force`. Commit them.

## Using it in CI

`sdlc init` also adds `.github/workflows/sdlc.yml`, which on every PR runs `sdlc pr`, posts/updates one PR comment with the report, uploads the reports as an artifact, and fails the check on critical findings or failing tests.

Configure in the repo settings:

- Variable `SDLC_ENGINE` = `anthropic` (default) or `cursor`, optional `SDLC_MODEL`, `SDLC_COMPLIANCE` (e.g. `HIPAA,SOC 2`).
- Secret `ANTHROPIC_API_KEY` or `CURSOR_API_KEY` to match.

The workflow assumes `sdlc-rig` is a devDependency of the project (`npm i -D github:<you>/sdlc-rig`).

The check is the pre-merge stop. The slash commands only ask your agent to wait for approval, and nothing enforces that, so make the `sdlc` check required in the branch protection rules for your default branch. Otherwise a PR with critical findings can still be merged.

## MCP server (any client)

`sdlc mcp` serves every stage (`sdlc_stories`, `sdlc_plan`, `sdlc_review`, `sdlc_test`, `sdlc_security`, `sdlc_release`, `sdlc_inception`, `sdlc_pr`) as MCP tools over stdio. Each tool runs the CLI with `--json`, so the output matches the terminal.

```bash
cd your-project && npm i -D github:<you>/sdlc-rig && npx --no sdlc init --tool all
```

`init` writes the server entry to `.mcp.json` (Claude Code), `.cursor/mcp.json` (Cursor) and `.codex/config.toml` (Codex), keeping any other servers in those files.

Notes:

- The `sdlc_test` tool does not accept a test command. An MCP client cannot choose what gets executed; set `SDLC_TEST_CMD` in the project instead.
- Tools can run for minutes. Some clients time out long tool calls, so use the CLI or CI for `sdlc_pr` on large diffs.
- The server runs in the directory the client starts it from, which must be the project root.

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `SDLC_ENGINE`, `SDLC_MODEL` | `auto`, per engine | Engine and model |
| `SDLC_TEST_CMD` | auto-detected (npm / go / pytest) | Test command |
| `SDLC_COMPLIANCE` | empty | Compliance focus for `security` |
| `SDLC_MAX_DIFF_CHARS` | `120000` | Diff truncation limit |
| `SDLC_TIMEOUT_MS` | `300000` | Per-agent timeout |
| `RIG_DEBUG` | — | Rig's JSONL debug logs, e.g. `RIG_DEBUG=agent` |
| `SDLC_NO_DOTENV` | — | `1` disables `.env` loading |
| `SDLC_DOTENV_ALL` | — | `1` loads every `.env` key, not only sdlc ones. Only honored from the shell |

Settings and API keys can also live in the project's `.env` (and `.env.local`, which overrides it). sdlc looks in the current folder and its parents up to the git root, loads only sdlc-related keys (`SDLC_*`, `ANTHROPIC_*`, `OPENAI_*`, `CODEX_*`, `CURSOR_*`, `GEMINI_*`, `COPILOT_*`, `RIG_*`, `GOOGLE_API_KEY`, `GITHUB_TOKEN`) so app settings don't leak into your test run, and never overrides variables already set in the shell. Keys that pick binaries, flags or endpoints (`*_BIN`, `*_ARGS`, `*_BASE_URL`, `*_API_URL`, `*_ENDPOINT`, `*_HOST`, `NODE_OPTIONS`, `PATH`, `SDLC_DOTENV_ALL`) are never read from a `.env` file, so a cloned repo can't send your API key elsewhere or swap the CLI that runs; set those in your shell. Your test command runs without the sdlc API keys in its environment. Use `--dotenv <file>` for another file or `--no-dotenv` to skip it.

## Project layout

```
src/
  agents.ts        the six Rig agents (s.* input/output schemas, repair + steering + timeout addons)
  context.ts       git diff/log, file tree, test runner, secret scan, npm audit, semgrep/gitleaks
  render.ts        JSON -> Markdown reports
  engine.ts        engine selection
  engines/cursor.ts  Rig AgentFactory for the Cursor CLI
  engines/mock.ts    offline engine
  cli.ts           commands, report writing, CI gating
  mcp.ts           MCP server (`sdlc mcp`): one tool per stage, each running the CLI with --json
templates/         files copied by `sdlc init`: .cursor/, .claude/, .agents/, .codex/, .context/, scripts/verify, AGENTS.md, CLAUDE.md, .mcp.json, .github/
scripts/sync-templates.ts  writes the stage table from src/mcp.ts into the templates (`npm run templates`)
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

then a renderer in `render.ts`, a `case` in `cli.ts`, and an entry in `TOOLS` in `src/mcp.ts`. Run `npm run templates` to add the stage to the Claude, Codex and Cursor stage tables; a test fails until you do.

## Notes

- Rig is pre-1.0 (pinned to `v0.0.8`); its API may change between versions.
- Rig ships TypeScript sources, so the CLI loads through `tsx` (`bin/sdlc.mjs`).
- Findings are model output: verify them before acting, and keep humans on the merge button.

## Development

```bash
npm test          # offline, uses the mock engine and a fake Cursor CLI
npm run typecheck
```
