# sdlc-rig

A CLI and MCP server that runs SDLC stages (stories, plan, review, test, security, release, inception) as typed Rig agents, and installs matching skills and config into Claude Code, Codex and Cursor projects with `sdlc init`.

This file is a map. Read the linked file when your task touches it; don't load them all.

## Start of every session

1. Read `.context/progress.md` (what happened last, what's next).
2. If the task belongs to a plan, read its folder under `.context/plans/active/`.
3. Before calling work done, run `scripts/verify` and make it pass.
4. At the end, add a short entry to `.context/progress.md`. Add a line to `.context/learnings.md` only for a lesson a future session would otherwise relearn.

## Where things are

| You need | Read |
| --- | --- |
| How the code is laid out, and what calls what | `.context/architecture.md` |
| Coding rules for this repo | `.context/conventions.md` |
| Why something is the way it is | `.context/decisions/` (ADRs; accepted ones are never edited, only superseded) |
| Current multi-step work | `.context/plans/active/` |
| Everything in `.context/`, one line each | `.context/README.md` |
| User-facing docs | `README.md`, `docs/sdlc-rig-for-dummies.md` |

## Commands

- `scripts/verify`: typecheck, all tests and `sdlc check`. This is the definition of done.
- `npm run sdlc -- status`: active plan, next task and the last session entry.
- `npm run templates`: regenerate stage tables in `templates/` after changing `TOOLS` in `src/mcp.ts`. A test fails on drift.
- `npm run sdlc -- <stage> --engine mock`: run a stage with no model.

## Hard rules

- Never edit generated files by hand: `src/embedded-templates.ts`, the generated stage tables in `templates/`.
- Templates and docs call `npx --no sdlc`, never plain `npx sdlc` (see `.context/decisions/0002-security-floors.md`).
- Don't read `.env` files or print secrets.
- Ask before pushing, tagging or publishing.
