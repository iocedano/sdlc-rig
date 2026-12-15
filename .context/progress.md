---
name: progress
description: Session log, newest first. Read at the start of a session; add an entry at the end.
---
# Progress

Format: `## YYYY-MM-DD: <one line>`, then Done, Next and Blockers as short bullets. Keep the last 10 entries; move older ones to `progress-archive.md` when that's needed.

## 2026-12-15: Phase 5, capture and stale-doc warnings
- Done: `sdlc capture` (agent + MCP tool + skill `capture.md` generated from `CAPTURE_INSTRUCTIONS`): appends new learnings, writes `proposed` ADRs, lists check ideas. `sdlc check --stale` warns about docs whose described paths changed in 10+ commits; runs weekly here (verify.yml) and in projects via the new `sdlc-context.yml` template.
- Next: P0 baseline and its re-run need io's real tasks; then move the plan to `plans/done/`. Open: ADRs 0004 and 0006 still proposed.
- Blockers: none.

## 2026-12-15: Phase 4, sdlc init scaffolds the harness
- Done: init installs `AGENTS.md` (now shared by every tool), the `.context/` skeleton and `scripts/verify` (detected test command + `sdlc check`); those are created once and never replaced. `check --hook` (Stop, exit 2, lets a repeated stop through) and `status --hook` (SessionStart) are merged into `.claude/settings.json`. Skills gain `planning.md` and `specs.md` so the coding agent plans and writes specs itself; the agents' rules are generated into them from `PLAN_INSTRUCTIONS` / `STORIES_INSTRUCTIONS`.
- Next: try `sdlc init` on another real repo (needs io); P5 `sdlc capture` and a stale-docs workflow; P0 baseline.
- Blockers: none.

## 2026-12-15: Phase 3, stages read and write .context/
- Done: `src/context-docs.ts`. `plan` reads architecture, conventions and accepted ADRs, and writes a draft `plans/active/<slug>/` when `.context/` exists; `stories --spec` (MCP `spec: true`) writes `specs/<slug>.md`. Both update the index and refuse to overwrite without `--force`. `sdlc check` skips path-existence checks inside plans and specs, which name files that don't exist yet. Skill and Cursor templates say how to work with `.context/`.
- Next: P4, `sdlc init` scaffolds `.context/`, `AGENTS.md` map, `scripts/verify` and a Claude Code stop hook. Moving stage prompts fully into host-agent skills (no API key in the IDE) is still open; it fits P4.
- Blockers: P0 baseline needs real tasks from io.

## 2026-12-15: Phase 2, sdlc check and sdlc status
- Done: `src/check.ts` with `sdlc check` (AGENTS.md budget, links and stale paths, ADR headers, tasks.json, index) and `sdlc status`; tests in `test/check.test.ts`; `scripts/verify` runs the check; `.github/workflows/verify.yml` runs `scripts/verify` on PRs with no API key.
- Next: io decides ADRs 0004 and 0006; P0 baseline needs io's real tasks. A Claude Code stop hook for this repo can't be committed while `/.claude` is gitignored; ship hooks through `sdlc init` templates in P4.
- Blockers: none.

## 2026-12-15: Phase 1 of the context harness plan
- Done: replaced the old template copy in `AGENTS.md` with a map; `CLAUDE.md` imports it; added `.context/` (architecture, conventions, ADRs 0001 to 0006, plan `context-harness`, learnings) and `scripts/verify`.
- Next: P0 baseline on real tasks, then P2 (`sdlc check`, `sdlc status`).
- Blockers: the `sdlc` CI check fails on every PR because the repo has no `ANTHROPIC_API_KEY` Actions secret.
