---
id: 0002
title: Security floors for .env, redaction and npx
status: accepted
date: 2026-12-07
---
# 0002. Security floors for .env, redaction and npx

## Context
The expert panel review found that a repo's `.env` could steer sdlc (binaries, flags, endpoints), unquoted secrets escaped redaction, and plain `npx sdlc` installs an unrelated npm package called `sdlc` when sdlc-rig is missing. Fixed in PR 6.

## Decision
- A repo `.env` can't set `SDLC_DOTENV_ALL` or any key that picks a binary, flags or an endpoint (`*_BIN`, `*_ARGS`, `*_BASE_URL`, `NODE_OPTIONS`, ...).
- Redaction covers unquoted `KEY=value`, key files and test output. The test command runs without sdlc's API keys.
- Templates and docs call `npx --no sdlc`, never `npx sdlc`.
- In CI, secrets are passed to the sdlc step only.

## Consequences
Some legitimate `.env` setups need shell variables instead. Human checkpoints are still prose, not enforced; the CI check must be made required to block a merge.
