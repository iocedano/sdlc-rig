---
id: 0001
title: Typed Rig agents fed by deterministic context
status: accepted
date: 2026-10-09
---
# 0001. Typed Rig agents fed by deterministic context

## Context
Stages must work on engines with shell access (Cursor, Codex) and on plain API engines (Anthropic) alike, and CI runs must be reproducible.

## Decision
Each stage is a [githubnext/rig](https://github.com/githubnext/rig) agent with input and output schemas. All context (diffs, file tree, test output, scanner output) is gathered in Node by `src/context.ts` and passed as typed input. Engines run read-only.

## Consequences
Every engine sees the same data, and reports derive only from validated output. Agents can't explore the repo on their own, so whatever a stage needs must be gathered up front.
