---
name: sdlc-plan
description: Create a technical design (approach, tasks, risks) for a feature, using the sdlc CLI and stories.json when present.
argument-hint: "<feature>"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc plan *)
---
# SDLC: technical plan

Create a technical design for: $ARGUMENTS

1. Run: `npx sdlc plan '<my text>'` (it uses `.sdlc/reports/stories.json` automatically if it exists).
   Pass my text as one single-quoted argument. If it contains a single quote, write it as `'\''`. Never put backticks or `$(...)` from my text in the command.
2. Open `.sdlc/reports/plan.md` and summarize the approach, tasks and risks.
3. Offer to start implementing task T-1. Do not edit code until I confirm.
