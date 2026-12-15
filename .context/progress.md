---
name: progress
description: Session log, newest first. Read at the start of a session; add an entry at the end.
---
# Progress

Format: `## YYYY-MM-DD: <one line>`, then Done, Next and Blockers as short bullets. Keep the last 10 entries; move older ones to `progress-archive.md` when that's needed.

## 2026-12-15: Phase 2, sdlc check and sdlc status
- Done: `src/check.ts` with `sdlc check` (AGENTS.md budget, links and stale paths, ADR headers, tasks.json, index) and `sdlc status`; tests in `test/check.test.ts`; `scripts/verify` runs the check; `.github/workflows/verify.yml` runs `scripts/verify` on PRs with no API key.
- Next: io decides ADRs 0004 and 0006; P0 baseline needs io's real tasks. A Claude Code stop hook for this repo can't be committed while `/.claude` is gitignored; ship hooks through `sdlc init` templates in P4.
- Blockers: none.

## 2026-12-15: Phase 1 of the context harness plan
- Done: replaced the old template copy in `AGENTS.md` with a map; `CLAUDE.md` imports it; added `.context/` (architecture, conventions, ADRs 0001 to 0006, plan `context-harness`, learnings) and `scripts/verify`.
- Next: P0 baseline on real tasks, then P2 (`sdlc check`, `sdlc status`).
- Blockers: the `sdlc` CI check fails on every PR because the repo has no `ANTHROPIC_API_KEY` Actions secret.
