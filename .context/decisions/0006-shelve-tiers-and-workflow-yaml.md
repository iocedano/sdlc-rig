---
id: 0006
title: Shelve model tiers and workflow YAML
status: proposed
date: 2026-12-15
---
# 0006. Shelve model tiers and workflow YAML

## Context
Design docs 1, 2 and 7 (decisions D1 to D32) plan a tier router, a `.sdlc/workflow.yaml` DSL, escalation and token metering. The panel measured cost within about 10% across tier mappings, and Claude Code and Codex already offer a `model` per subagent.

## Decision
Don't build the tier router, workflow YAML or metering until the phase 0 baseline in `plans/active/context-harness/` shows that cost or routing is a real problem.

## Consequences
Less code to maintain. The design docs stay in the project files as background.
