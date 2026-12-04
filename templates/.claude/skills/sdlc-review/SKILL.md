---
name: sdlc-review
description: Review the current changes for blockers and major issues, using the sdlc CLI, then propose fixes for approval.
argument-hint: "[--base main] [notes]"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc review *)
---
# SDLC: code review

Review my current changes. Extra instructions from me: $ARGUMENTS

1. Run: `npx sdlc review` (add `--base main` if I asked to review the whole branch).
2. Open `.sdlc/reports/review.md`.
3. Walk me through blocker and major findings first, opening each referenced file and line.
4. For each finding, propose the concrete fix as an edit I can accept or reject. Do not apply edits without my approval.
