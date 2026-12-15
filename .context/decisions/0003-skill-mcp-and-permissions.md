---
id: 0003
title: One sdlc skill over MCP tools, with permissions instead of prose
status: accepted
date: 2026-12-08
---
# 0003. One sdlc skill over MCP tools, with permissions instead of prose

## Context
The Claude Code templates loaded the whole workflow on every turn, repeated the stage list in five places, passed user text into shell strings, and stated safety rules only in prose (templates review, 2026-12-08).

## Decision
- One `sdlc` skill (Claude in `.claude/skills/sdlc/`, shared in `.agents/skills/sdlc/` for Codex) replaces per-stage commands. `CLAUDE.md` and `AGENTS.md` blocks are short pointers.
- Stages run through the typed `sdlc_*` MCP tools; `npx --no sdlc` is the fallback.
- `.claude/settings.json` allows non-executing tools, asks on push, tag and publish, and denies reading `.env*`.
- Stage tables in templates are generated from `TOOLS` in `src/mcp.ts`; a test fails on drift (PR 8).

## Consequences
Less context per turn and one place to change a stage. The 8 Cursor command files are still hand-written.
