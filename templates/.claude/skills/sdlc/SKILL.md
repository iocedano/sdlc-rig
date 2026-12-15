---
name: sdlc
description: Run sdlc-rig SDLC stages in this repo and act on their reports. Use for user stories, a technical plan, code review, tests, a security review, release notes, a pre-PR go/no-go check, or onboarding to the repo.
argument-hint: "<stage> [input]   e.g. review, plan \"CSV export\", security HIPAA"
---

# sdlc-rig

Stages, in the usual order: `stories` → `plan` → (write code) → `review`, `test`, `security` → `pr` → `release`, then `capture` once the change is ready or merged. `inception` onboards you to the repo. Run only the stage the user asked for. If they named none, ask.

If invoked as `/sdlc`, the stage and its input are: $ARGUMENTS

## Running a stage

Call the `sdlc_<stage>` tool from the `sdlc` MCP server. It takes typed inputs and returns the report summary. If the server is not available, run the CLI from the repo root instead: `npx --no sdlc <stage> ...`. Never paste the user's text into a shell command unquoted. Inputs, flags and report paths for each stage are in [stages.md](stages.md).

To review a whole branch rather than uncommitted changes, pass the repo's default branch as `base` (`git symbolic-ref --short refs/remotes/origin/HEAD` names it). Don't assume `main`.

The MCP tools and CLI call the model API themselves, so they need `ANTHROPIC_API_KEY` (or `SDLC_ENGINE=codex` with Codex login) even inside Claude Code. If a stage fails on a missing key, tell the user. Don't go looking for keys.

## Planning, specs and capture: do them yourself

For `plan`, `stories` and `capture`, do the stage yourself when the repo has `.context/`: follow [planning.md](planning.md), [specs.md](specs.md) or [capture.md](capture.md). You read the code directly and need no API key. Call `sdlc_plan`, `sdlc_stories` or `sdlc_capture` only when the user asks for sdlc-rig's run or a second model's view.

## Acting on a report

- Findings are suggestions from another model. For review and security reports with more than a few findings, hand the report to the `sdlc-verifier` subagent and work from what it confirms.
- Lead with the result: blockers and high severity first, with `file:line`.
- Propose fixes as edits. Apply them only after the user agrees.
- Never print secret values. A leaked secret must be rotated, not just deleted.
- `stories` ends with open questions: get answers before `plan`.
- `release` only drafts notes. Add them to `CHANGELOG.md` when the user approves. Don't tag, bump versions or publish unless asked.
- After `inception`, offer the `inception` subagent for a deeper read-only pass.

## When the repo has `.context/`

- Before a stage, read `AGENTS.md` and `.context/progress.md`.
- `plan` reads `.context/` and saves a draft in `.context/plans/active/<slug>/` (`plan.md` and `tasks.json`). Review it with the user. Track task status in `tasks.json`, not in prose.
- Use `stories` with `spec` only for features that need a spec, and settle its open questions before `plan`. Bug fixes and small changes need no spec.
- When a change is ready to merge, offer `capture` so its lessons and decisions outlive the session.
- After editing anything in `.context/`, run `npx --no sdlc check` and fix what it reports.
- Never edit an accepted decision in `.context/decisions/`. Write a new one that supersedes it.
