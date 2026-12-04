# sdlc-rig workflow

This repository uses `sdlc` (built on githubnext/rig) for SDLC steps. Reports go to `.sdlc/reports/` as Markdown and JSON.

Slash skills (each runs the matching `npx sdlc` command from the repo root): `/sdlc-stories`, `/sdlc-plan`, `/sdlc-review`, `/sdlc-test`, `/sdlc-security`, `/sdlc-inception`, `/sdlc-release`, `/sdlc-pr`. Their descriptions say what each does and which arguments it takes.

The engine comes from `SDLC_ENGINE` in `.env` or the shell (`anthropic` or `codex`). The sdlc agents call the model API directly, so they need `ANTHROPIC_API_KEY` even when you run them from Claude Code.

Treat report findings as suggestions: verify them against the code before changing anything, and ask before applying edits. Never echo secrets from reports or diffs.

## Staged flow with sub-agents (saves tokens)

`/sdlc-flow <spec|tdd|bdd> <task>` runs a task through one sub-agent per stage (`.claude/agents/sdlc-*.md`). Each stage runs on the cheapest model tier that can do it: scout (haiku), analyst (sonnet) or auditor (opus). Stages pass 400-token handoff files in `.sdlc/work/<task-id>/` instead of conversation history, and you pause at the checkpoints.

- Stage order, gates, sensitive paths and escalation: `.claude/sdlc/workflows.md` (edit it for this repo)
- Handoff format: `.claude/sdlc/handoff.md`, checked with `npx sdlc handoff-check <file>`
- The `sdlc` commands above use the same tiers when `SDLC_MODEL_SCOUT`, `SDLC_MODEL_ANALYST` and `SDLC_MODEL_AUDITOR` are set; without them every stage uses `SDLC_MODEL`.
