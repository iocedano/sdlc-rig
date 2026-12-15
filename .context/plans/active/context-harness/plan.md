---
name: context-harness
description: Turn sdlc-rig into a context harness kit, in six phases. Decision 0005.
status: in-progress
started: 2026-12-15
---
# Plan: context harness kit

## Why
Agents working in a repo do better with committed, short, checkable context than with throwaway reports and long instruction files. See `decisions/0005-context-harness-kit.md`.

## Approach
Each phase is one PR and useful on its own. Dogfood on this repo first, then build tooling, then ship it through `sdlc init`. Task status and the check for each task are in `tasks.json`; update the status there when a phase merges.

## Phases
- **P0 Baseline**: run 3 to 5 real tasks with Claude Code on this repo; record pass or fail, turns, tokens and corrections in `baseline.md` here.
- **P1 Dogfood the layout**: this repo gets `AGENTS.md` as a map, `.context/` and `scripts/verify`, all by hand.
- **P2 `sdlc check` and `sdlc status`**: deterministic checks with fix-it messages; a Claude Code stop hook and CI run them.
- **P3 Stages write context**: `plan` writes `plans/active/<slug>/` with `tasks.json`; `stories --spec` writes a spec; `plan` reads architecture, conventions and accepted decisions.
- **P4 `sdlc init` scaffolds it**: templates for the layout for Claude, Codex and Cursor, plus a stop hook; stage prompts move into skill references so the host agent can plan without an API key; try it on one other repo.
- **P5 Close the loop**: `sdlc capture` after merge, a weekly stale-docs workflow, and a re-run of the P0 tasks to compare.

## Out of scope
Tier routing, workflow YAML and token metering (`decisions/0006-shelve-tiers-and-workflow-yaml.md`).
