---
id: 0005
title: sdlc-rig becomes a context harness kit
status: accepted
date: 2026-12-15
---
# 0005. sdlc-rig becomes a context harness kit

## Context
Stages produce reports in gitignored `.sdlc/reports/`, so nothing durable survives a session, and every stage calls its own model even inside Claude Code or Codex. 2026 research (ETH Zurich and a 288-run ablation on AGENTS.md, OpenAI's harness engineering write-up, Anthropic's long-running harness and context engineering posts, ACE) points to committed repo context, short entry files, mechanical checks and a feedback loop as the levers. Full reasoning: the 2026-12-15 redesign doc in the project files.

## Decision
Refactor, not rewrite. sdlc-rig provides four layers:
1. **Scaffold**: `sdlc init` creates a thin `AGENTS.md` map, `.context/` (architecture, decisions, specs, plans with `tasks.json`, progress, learnings) and `scripts/verify`.
2. **Check**: deterministic `sdlc check`, `sdlc status` and `sdlc index`, run from hooks and CI.
3. **Think**: skills run by the host agent's own model. Rig engines remain for headless CI.
4. **Learn**: `sdlc capture` proposes ADRs, learnings or checks after a merge; a scheduled job flags stale docs.

This repo adopts the layout first (phase 1), by hand, before any of it is built.

## Consequences
Stage outputs move into committed files, so reviews of `.context/` changes become part of normal PRs. The IDE path no longer needs an API key once phase 3 lands.
