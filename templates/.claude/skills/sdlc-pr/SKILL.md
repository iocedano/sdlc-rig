---
name: sdlc-pr
description: Run the full pre-PR check (review, tests, security) with the sdlc CLI and give a go/no-go summary.
argument-hint: "[notes]"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc pr *)
---
# SDLC: full pre-PR check

Extra instructions from me: $ARGUMENTS

1. Run: `npx sdlc pr --base main`.
2. Open `.sdlc/reports/pr.md` and give me a short go / no-go summary across review, tests and security.
3. List what must be fixed before opening the PR, most severe first, and offer to fix each.
