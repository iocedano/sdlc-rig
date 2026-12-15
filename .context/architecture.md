---
name: architecture
description: Module map, data flow and boundaries of sdlc-rig. Read before changing src/ or templates/.
updated: 2026-12-15
---
# Architecture

sdlc-rig is one TypeScript CLI. Every stage follows the same path: gather context in Node, call one typed Rig agent, render the result.

```text
user / CI / MCP client
        │
  src/cli.ts ─────────── parses args, loads .env (src/dotenv.ts), runs a stage or init
        │
  src/context.ts ─────── git diff, file tree, key files, test run, npm audit, scanners,
        │                secret scan + redaction. No model involved.
  src/agents/<stage>.ts ─ Rig agent: instructions + input schema + output schema
        │
  src/engine.ts ──────── picks the engine: anthropic | codex | cursor | gemini | copilot | mock
        │                (src/engines/ holds our adapters for cursor, codex, mock)
  src/render.ts ──────── JSON result -> Markdown report in .sdlc/reports/ (gitignored)
```

`src/inception.ts` is the one stage with its own module: it runs deterministic repo checks and lets the model add judgment on top.

`src/context-docs.ts` connects stages to `.context/`: `plan` reads architecture, conventions and accepted decisions as key files, and writes a draft `plans/active/<slug>/` (plan.md + tasks.json) when `.context/` exists; `stories --spec` writes `specs/<slug>.md`. Both add a line to the index and refuse to overwrite without `--force`.

`src/check.ts` backs `sdlc check` and `sdlc status`. They read `AGENTS.md` and `.context/` only and never call a model.

## Entry points

| Entry | What it is |
| --- | --- |
| `bin/sdlc.mjs` | npm bin; loads `src/cli.ts` through tsx |
| `src/mcp.ts` | `sdlc mcp`: each stage as an MCP tool. Runs the CLI as a child process with `--json`, so it adds no logic. `TOOLS` here is the single list of stages |
| `scripts/build-binary.ts` | Bun standalone binary; embeds `templates/` into `src/embedded-templates.ts` at build time |
| `.github/workflows/sdlc.yml` | Runs `sdlc pr` on pull requests |

## `sdlc init` and templates

`templates/` holds what `sdlc init --tool cursor|claude|codex|all` copies into a project. `AGENTS.md`, `CLAUDE.md`, `.codex/config.toml`, `.mcp.json` and `.claude/settings.json` are merged, not overwritten, using `<!-- sdlc:start -->` / `<!-- sdlc:end -->` markers or JSON merge (`src/cli.ts`, `mergeManagedBlock` and friends). Stage tables inside templates are generated from `TOOLS` by `scripts/sync-templates.ts`.

## Boundaries

- Agents never get shell or write access. Engines run read-only; all inputs are gathered by `src/context.ts`.
- Secrets are redacted before any text reaches a model, and the test command runs without sdlc's API keys.
- A repo's `.env` cannot set keys that choose binaries, flags or endpoints (`src/dotenv.ts`).
- The model output is schema-validated by Rig; reports are derived only from that output.

## Direction

The plan in `.context/plans/active/context-harness/` moves stage outputs from throwaway reports into committed `.context/` files and lets the host agent (Claude Code, Codex, Cursor) do the reasoning in the IDE. See `decisions/0005-context-harness-kit.md`.
